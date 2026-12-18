/**
 * notify.ts · 代加通知：DB 事务提交后才投递，不进事务（SPEC §2.4 D1）
 * 失败指数退避重试 3 次，仍失败告警 sysAdmin + auditLogs.notifyStatus=failed。
 * 绝不出现「记了账但没通知主班教师」的静默成功。
 */
import type { Context } from '../_lib/context.ts';
import { stampOrg } from '../_lib/repo.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import { AuditAction, audit } from '../_lib/audit.ts';
import { uid } from '../_lib/id.ts';

const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [1000, 4000, 16000];

export interface NotifyJob {
  orgId: string;
  classId: string;
  ledgerId: string;
  toUserId: string;              // classes.headTeacherId 指向的 teacher user
  attempts: number;
  status: 'pending' | 'sent' | 'failed';
  nextRetryAt: string;
  createdAt: string;
}

/** 事务提交后入队：写 notificationOutbox（这一步本身已在 ledger service 的事务内落库）。 */
export async function deliver(
  db: DbAdapter, ctx: Context, jobId: string,
): Promise<{ status: 'sent' | 'failed'; attempts: number }> {
  const rec = await db.collection('notificationOutbox').doc(jobId).get();
  const job = rec.data as unknown as NotifyJob | null;
  if (!job) return { status: 'failed', attempts: 0 };

  for (let attempt = job.attempts; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      await sendTeacherNotification(job); // 外部动作，无 DB 事务
      await db.collection('notificationOutbox').doc(jobId).update({
        status: 'sent', attempts: attempt + 1, notifiedAt: new Date().toISOString(),
      });
      await db.collection('ledger').doc(job.ledgerId).update({
        notifyStatus: 'sent', notifiedAt: new Date().toISOString(),
      });
      return { status: 'sent', attempts: attempt + 1 };
    } catch {
      // 退避后重试；末次仍失败不抛，落到下方 failed 分支
      if (attempt < MAX_ATTEMPTS - 1) await sleep(BACKOFF_MS[attempt]);
    }
  }

  await db.collection('notificationOutbox').doc(jobId).update({
    status: 'failed', attempts: MAX_ATTEMPTS, failedAt: new Date().toISOString(),
  });
  await db.collection('ledger').doc(job.ledgerId).update({ notifyStatus: 'failed' });
  await alertSysAdmin(db, ctx, job);
  await audit(db, ctx, {
    action: AuditAction.LEDGER_ON_BEHALF, result: 'failed',
    target: { ledgerId: job.ledgerId, toUserId: job.toUserId },
    retryCount: MAX_ATTEMPTS, notifyStatus: 'failed',
  });
  return { status: 'failed', attempts: MAX_ATTEMPTS };
}

/** 真实环境替换为站内信/微信服务通知适配器；这里是可注入的投递点。 */
async function sendTeacherNotification(job: NotifyJob): Promise<void> {
  const impl = (globalThis as unknown as { __notifyImpl?: (j: NotifyJob) => Promise<void> }).__notifyImpl;
  if (impl) return impl(job);
  // 骨架默认：无适配器时视为投递失败，触发重试与告警，绝不静默成功
  throw new Error('notification adapter not configured');
}

async function alertSysAdmin(db: DbAdapter, ctx: Context, job: NotifyJob): Promise<void> {
  // 告警进 outbox 的 sysAdmin 分支；保留原始 job 摘要，不含 PIN/令牌
  await db.collection('notificationOutbox').add(stampOrg(ctx, {
    type: 'sysadmin_alert',
    reason: 'on_behalf_notify_failed',
    refLedgerId: job.ledgerId,
    toUserId: job.toUserId,
    attempts: MAX_ATTEMPTS,
    status: 'failed',
    createdAt: new Date().toISOString(),
  } as unknown as Record<string, unknown>));
  void uid('alert');
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
