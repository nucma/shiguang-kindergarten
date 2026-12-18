/**
 * sync 云函数入口 · 离线重放 / 幂等去重
 * 证据：local-outbox 恢复后重放不重复（SPEC 必做项）
 */
import { createHandler } from '../_lib/handler.ts';
import type { CloudEvent } from '../_lib/handler.ts';
import { workbuddyAdapter } from '../_lib/repo.ts';
import * as svc from './service.ts';

const db = workbuddyAdapter();

export const main = createHandler({
  'POST /api/v1/sync/replay': async (ctx, e: CloudEvent) => {
    const b = e.body ?? {};
    return svc.replayBatch(db, ctx, (b.commands ?? []) as svc.OfflineCommand[]);
  },
  'GET /api/v1/sync/status': async () => ({
    maxOutbox: svc.MAX_OUTBOX,
    strategies: { read: 'retry<=3', idempotentWrite: 'retry-ok', destructive: 'no-retry' },
  }),
});

// 注册权威 apply：离线 addPoints/redeem 必须复用服务端 service（服务端重算，不信客户端）
import { addPoints } from '../ledger/service.ts';
import { redeem } from '../redeem/service.ts';
svc.registerOutboxApply(async (d, ctx, action, payload) => {
  if (action === 'addPoints') {
    const r = await addPoints(d, ctx, payload as never);
    return r as unknown as Record<string, unknown>;
  }
  const r = await redeem(d, ctx, payload as never);
  return r as unknown as Record<string, unknown>;
});
