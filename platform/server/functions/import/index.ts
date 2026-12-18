/**
 * import 云函数入口 · 单机备份导入 / 回滚
 * 证据：POST /api/v1/import、按原 id 幂等去重（SPEC 必做项）
 */
import { createHandler } from '../_lib/handler.ts';
import type { CloudEvent } from '../_lib/handler.ts';
import { workbuddyAdapter } from '../_lib/repo.ts';
import * as svc from './service.ts';

const db = workbuddyAdapter();

export const main = createHandler({
  'POST /api/v1/import': async (ctx, e: CloudEvent) => {
    const b = e.body ?? {};
    return svc.importBackup(db, ctx, b.backup, String(b.classId ?? ''));
  },
  'POST /api/v1/import/validate': async (_ctx, e: CloudEvent) => {
    const b = e.body ?? {};
    const backup = svc.validateBackup(b.backup);
    return {
      valid: true,
      children: backup.children.length,
      ledger: backup.ledger.length,
      media: Object.keys(backup.__media ?? {}).length,
    };
  },
});
