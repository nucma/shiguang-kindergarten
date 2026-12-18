/**
 * ledger/service.ts · 加分业务：普通加分(teacher 本班) / 代加(仅 principal) / 软撤
 * 契约来源：SPEC §3.3/§4.1、D1、INVARIANTS #1/#2/#10
 * 事务边界：写 ledger + 幂等键(+审计/通知outbox) 同一事务；通知投递在事务外。
 */
import type { Context } from '../_lib/context.ts';
import { Action, assertCan, requireClassInScope, requireChildInScope } from '../_lib/authz.ts';
import { AppError, Code } from '../_lib/errors.ts';
import { stampOrg, scoped, MAX_LIMIT, clampLimit } from '../_lib/repo.ts';
import { balance, bigOf, progressToNext } from '../_lib/projection.ts';
import type { DbAdapter, WhereClause } from '../_lib/repo.ts';
import { auditInTx, AuditAction } from '../_lib/audit.ts';
import * as idem from '../_lib/idempotency.ts';
import { uid } from '../_lib/id.ts';
import type { AddPointsInput, OnBehalfInput, LedgerEntry, LedgerQueryInput } from './types.ts';
interface AddResult { entry: LedgerEntry; replayed: boolean }

/** 通用写流水：在给定 db（可为事务 tx）内落一条 ledger。 */
function buildEntry(ctx: Context, input: AddPointsInput, isOnBehalf: boolean): LedgerEntry {
  if (!Number.isInteger(input.delta) || input.delta === 0) {
    throw new AppError(Code.INVALID_ARGUMENT, 'delta must be a non-zero integer');
  }
  const classId = input.classId;
  const entry: LedgerEntry = {
    id: uid('l'),
    orgId: ctx.orgId,
    classId,
    childId: input.childId,
    delta: input.delta,
    reason: input.reason,
    tags: input.tags ?? [],
    batchId: input.batchId,
    operatorId: ctx.userId,
    void: false,
    at: new Date().toISOString(),
    idempotencyKey: input.idempotencyKey,
  };
  if (isOnBehalf) {
    const ob = input as OnBehalfInput;
    entry.onBehalfOfClassId = ob.onBehalfOfClassId;
    entry.notifyStatus = 'pending';
  }
  return entry;
}

/** 断言孩子归属其班级（以 children 表为准，服务端查，不信前端）。 */
async function assertChildInClass(
  db: DbAdapter, ctx: Context, childId: string, classId: string,
): Promise<void> {
  const r = await scoped(db, ctx, 'children', { id: childId }).limit(1).get();
  const child = r.data[0] as { classId?: string } | undefined;
  if (!child || child.classId !== classId) throw new AppError(Code.NOT_FOUND, 'child not found in class');
}

/** 普通加分：principal 走此端点一律 403（D1）。 */
export async function addPoints(
  db: DbAdapter, ctx: Context, input: AddPointsInput,
): Promise<AddResult> {
  assertCan(ctx, Action.LEDGER_ADD); // teacher only
  requireChildInScope(ctx, input.childId);
  requireClassInScope(ctx, input.classId);
  await assertChildInClass(db, ctx, input.childId, input.classId);

  const key = input.idempotencyKey ?? uid('idem');
  const claim = await idem.claim(db, ctx, key, 'add');
  if (!claim.first) return { entry: claim.result as unknown as LedgerEntry, replayed: true };

  try {
    const result = await db.runTransaction(async (tx) => {
      const entry = buildEntry(ctx, input, false);
      await tx.collection('ledger').add(stampOrg(ctx, entry as unknown as Record<string, unknown>));
      return entry;
    });
    await idem.complete(db, ctx, key, 'add', result as unknown as Record<string, unknown>);
    return { entry: result, replayed: false };
  } catch (e) {
    await idem.release(db, ctx, key, 'add');
    throw e;
  }
}

/**
 * 代加：仅 principal；onBehalfOfClassId 必填；teacher 带别班字段一律 403。
 * 通知对象 = classes.headTeacherId 指向的 teacher user（岗位标记，非身份）。
 */
export async function addOnBehalf(
  db: DbAdapter, ctx: Context, input: OnBehalfInput,
): Promise<{ entry: LedgerEntry; notifiedTo?: string }> {
  if (ctx.role !== 'principal' || ctx.scope === 'pin:readonly') {
    throw new AppError(Code.FORBIDDEN_ON_BEHALF, 'only principal may add on behalf');
  }
  if (!input.onBehalfOfClassId) throw new AppError(Code.INVALID_ARGUMENT, 'onBehalfOfClassId required');
  requireChildInScope(ctx, input.childId);
  await assertChildInClass(db, ctx, input.childId, input.onBehalfOfClassId);

  // 定位该班主班教师 user（headTeacherId 是岗位标记，用它在 users/memberships 找到 teacher）
  const clsRes = await db.collection('classes')
    .where({ orgId: ctx.orgId, id: input.onBehalfOfClassId }).limit(1).get();
  const cls = clsRes.data[0] as { headTeacherId?: string } | undefined;
  if (!cls?.headTeacherId) throw new AppError(Code.NOT_FOUND, 'head teacher not set for class');

  const key = input.idempotencyKey ?? uid('idem');
  const claim = await idem.claim(db, ctx, key, 'onBehalf');
  if (!claim.first) return { entry: claim.result as unknown as LedgerEntry };

  try {
    const { entry, jobId } = await db.runTransaction(async (tx) => {
      const e = buildEntry(ctx, { ...input, classId: input.onBehalfOfClassId }, true);
      await tx.collection('ledger').add(stampOrg(ctx, e as unknown as Record<string, unknown>));
      await auditInTx(tx, ctx, {
        action: AuditAction.LEDGER_ON_BEHALF, result: 'ok',
        target: { ledgerId: e.id, childId: e.childId, onBehalfOfClassId: e.onBehalfOfClassId },
        notifyStatus: 'pending',
      });
      const jobId = uid('out');
      await tx.collection('notificationOutbox').add(stampOrg(ctx, {
        _id: jobId,
        toRole: 'teacher', toUserId: cls.headTeacherId as string,
        classId: input.onBehalfOfClassId, ledgerId: e.id,
        attempts: 0, status: 'pending',
        nextRetryAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      }));
      return { entry: e, jobId };
    });
    await idem.complete(db, ctx, key, 'onBehalf', entry as unknown as Record<string, unknown>);
    // 事务提交后再投递（不进事务），失败由 notify 内部重试/告警
    const { deliver } = await import('./notify.ts');
    await deliver(db, ctx, jobId);
    return { entry, notifiedTo: cls.headTeacherId };
  } catch (e) {
    await idem.release(db, ctx, key, 'onBehalf');
    throw e;
  }
}

/**
 * 余额投影：余额永不落库，必须汇总该孩子的全部未撤流水。
 * 查询仍走 scoped()：orgId 恒注入，teacher 再注入 classIdScope，
 * 杜绝「按 childId 直取」造成跨班读（E09）；分页拉取但有硬上限，超限大声失败，
 * 绝不截断后返回错误余额（沉默逻辑错误）。
 */
export async function projectBalance(
  db: DbAdapter, ctx: Context, childId: string, ratio: number,
): Promise<{ childId: string; small: number; big: number; progress: ReturnType<typeof progressToNext> }> {
  assertCan(ctx, Action.LEDGER_READ);
  requireChildInScope(ctx, childId);
  const MAX_PAGES = 50; // 5000 条；超出需改服务端聚合，不静默截断
  const entries: LedgerEntry[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const rows = (await scoped(db, ctx, 'ledger', { childId, void: false })
      .skip(page * MAX_LIMIT).limit(MAX_LIMIT).get()).data as unknown as LedgerEntry[];
    entries.push(...rows);
    if (rows.length < MAX_LIMIT) {
      return {
        childId,
        small: balance(entries, childId),
        big: bigOf(entries, childId, ratio),
        progress: progressToNext(entries, childId, ratio),
      };
    }
  }
  throw new AppError(Code.INTERNAL, 'ledger projection exceeds 5000 entries');
}

/** 账本流水查询：供 JWT 登录态列出流水、本地汇总余额（余额永不落库）。
 * 归属只走 scoped 注入；childId/classId 先显式 scope 断言，越界大声拒绝而非返回空数组。
 * void 行照常返回，由前端自行汇总；按 at 倒序，limit 默认 20 / 上限 100。
 */
export async function queryEntries(
  db: DbAdapter, ctx: Context, q: LedgerQueryInput,
): Promise<{ rows: LedgerEntry[] }> {
  assertCan(ctx, Action.LEDGER_READ);
  const extra: WhereClause = {};
  if (q.childId !== undefined) {
    requireChildInScope(ctx, q.childId);
    extra.childId = q.childId;
  }
  if (q.classId !== undefined) {
    requireClassInScope(ctx, q.classId);
    extra.classId = q.classId;
  }
  if (q.since !== undefined) extra.at = { $gte: q.since };
  const rows = (await scoped(db, ctx, 'ledger', extra)
    .orderBy('at', 'desc')
    .limit(clampLimit(q.limit))
    .get()).data as unknown as LedgerEntry[];
  return { rows };
}

/** 撤销：软撤留痕，永不物理删除（INVARIANTS #2）。teacher 本班 / principal 本园。 */
export async function voidEntry(
  db: DbAdapter, ctx: Context, ledgerId: string, reason: string,
): Promise<{ ledgerId: string }> {
  assertCan(ctx, Action.LEDGER_VOID);
  const target = await scoped(db, ctx, 'ledger', { id: ledgerId }).limit(1).get();
  const entry = target.data[0] as LedgerEntry | undefined;
  if (!entry) throw new AppError(Code.NOT_FOUND, 'ledger not found');
  if (entry.void) throw new AppError(Code.ALREADY_VOIDED, 'already voided');
  requireClassInScope(ctx, entry.classId);

  await db.runTransaction(async (tx) => {
    await tx.collection('ledger').where({ orgId: ctx.orgId, id: ledgerId }).update({
      void: true, voidAt: new Date().toISOString(), voidBy: ctx.userId, voidReason: reason,
    });
    await auditInTx(tx, ctx, {
      action: AuditAction.LEDGER_VOID, result: 'ok',
      target: { ledgerId, childId: entry.childId, classId: entry.classId, reason },
    });
  });
  return { ledgerId };
}
