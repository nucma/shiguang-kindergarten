/**
 * sync/service.ts · 离线写队列（local-outbox）重放 + 幂等去重
 * 契约来源：SPEC §3.3/§4.3、INVARIANTS #10、运行纪律#4
 * 铁律：最多缓存 200 条、按幂等键去重、服务端重算归属与成本、不信任客户端传值。
 *       只读查询可重试；写必须带幂等键；删除/覆盖零自动重试。
 */
import type { Context } from '../_lib/context.ts';
import { AppError, Code } from '../_lib/errors.ts';
import { stampOrg } from '../_lib/repo.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import * as idem from '../_lib/idempotency.ts';
import { uid } from '../_lib/id.ts';

export type OfflineAction = 'addPoints' | 'redeem';
export const MAX_OUTBOX = 200;

export interface OfflineCommand {
  idempotencyKey: string;       // 客户端生成的 UUID（幂等键）
  action: OfflineAction;
  payload: Record<string, unknown>;
  queuedAt: string;
}

export interface ReplayResult {
  idempotencyKey: string;
  status: 'applied' | 'deduped' | 'rejected';
  reason?: string;
}

/** 受支持动作白名单；未知动作一律 rejected，绝不执行。 */
const SUPPORTED: OfflineAction[] = ['addPoints', 'redeem'];

/**
 * 重放一批离线命令。每条先按幂等键占用；命中已处理 → deduped；
 * 新命令调用注入的权威 apply（服务端重算），失败释放占用并记 rejected。
 */
export async function replayBatch(
  db: DbAdapter, ctx: Context, commands: OfflineCommand[],
): Promise<ReplayResult[]> {
  if (!Array.isArray(commands)) throw new AppError(Code.INVALID_ARGUMENT, 'commands must be array');
  if (commands.length > MAX_OUTBOX) throw new AppError(Code.INVALID_ARGUMENT, 'outbox overflow');

  const results: ReplayResult[] = [];
  for (const cmd of commands) {
    results.push(await replayOne(db, ctx, cmd));
  }
  // 批量重放结果留痕（可观测），不含 payload（防敏感信息入日志）
  await db.collection('auditLogs').add(stampOrg(ctx, {
    operatorId: ctx.userId, action: 'outbox_replay', result: 'ok',
    target: {
      total: commands.length,
      applied: results.filter(r => r.status === 'applied').length,
      deduped: results.filter(r => r.status === 'deduped').length,
      rejected: results.filter(r => r.status === 'rejected').length,
    },
    at: new Date().toISOString(),
  }));
  return results;
}

async function replayOne(db: DbAdapter, ctx: Context, cmd: OfflineCommand): Promise<ReplayResult> {
  const key = cmd?.idempotencyKey;
  if (!key) return { idempotencyKey: key ?? '', status: 'rejected', reason: Code.INVALID_ARGUMENT };
  if (!SUPPORTED.includes(cmd.action)) {
    return { idempotencyKey: key, status: 'rejected', reason: 'unsupported_action' };
  }

  const scope = `sync:${cmd.action}`;
  const claim = await idem.claim(db, ctx, key, scope);
  if (!claim.first) return { idempotencyKey: key, status: 'deduped' };

  try {
    // 权威 apply 由 ledger/redeem 服务在 server 启动时注入，避免循环依赖；
    // 未注入时明确失败，绝不「乐观落库」。
    const bridge = (globalThis as unknown as {
      __outboxApply?: (db: DbAdapter, ctx: Context, action: OfflineAction, payload: Record<string, unknown>) => Promise<Record<string, unknown>>;
    }).__outboxApply;
    if (!bridge) throw new AppError(Code.DEPENDENCY_UNAVAILABLE, 'outbox apply not configured');
    const result = await bridge(db, ctx, cmd.action, cmd.payload);
    await idem.complete(db, ctx, key, scope, result);
    return { idempotencyKey: key, status: 'applied' };
  } catch (e) {
    await idem.release(db, ctx, key, scope);
    const err = e as AppError;
    return {
      idempotencyKey: key, status: 'rejected',
      reason: err instanceof AppError ? err.code : Code.INTERNAL,
    };
  }
}

/** 供 ledger/redeem 启动时注册权威 apply，形成单向依赖（上层注入，不循环 import）。 */
export function registerOutboxApply(
  fn: (db: DbAdapter, ctx: Context, action: OfflineAction, payload: Record<string, unknown>) => Promise<Record<string, unknown>>,
): void {
  (globalThis as unknown as { __outboxApply: typeof fn }).__outboxApply = fn;
}

export const newBatchId = () => uid('sync');
