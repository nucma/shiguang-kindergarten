/**
 * parent 云函数入口 · 家长读统一入口（入口只装配，业务在 service.ts）
 * GET /api/v1/parent/scope?childId=...            每次重算 ParentScope（逐娃精判）
 * GET /api/v1/parent/summary?childId=...          聚合当前可见模块（关模块跳过，唯一 404 例外）
 * GET /api/v1/parent/:module?childId=...          module∈MODULE_KEYS；关模块 404
 * GET /api/v1/parent/:module/watch?childId=...    watch 闸门：敏感项关时 403，禁止直读集合
 *
 * 安全闸门：attendance 含 temp/throat/hand、care_observations 含 photoKey，
 * 云数据库 watch 安全规则做不了字段级脱敏。敏感项关时一律拒绝订阅走 watch，
 * 家长端只能走本云函数的按需读 + 脱敏结果；绝不放行集合直读。
 */
import { parseContext } from '../_lib/context.ts';
import { AppError, Code, fail, ok } from '../_lib/errors.ts';
import type { ApiResponse } from '../_lib/errors.ts';
import { workbuddyAdapter } from '../_lib/repo.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import type { CloudEvent } from '../_lib/handler.ts';
import { assertWatchAllowed, readModule, readSummary, resolveParentScope } from './service.ts';

type Response = { statusCode: number; headers: Record<string, string>; body: ApiResponse<unknown> };

let cachedDb: DbAdapter | undefined;
function defaultDb(): DbAdapter {
  cachedDb ??= workbuddyAdapter();
  return cachedDb;
}

/** 可注入 DB 的入口工厂，供零依赖测试直接调用。 */
export function createMain(db: DbAdapter) {
  return async (event: CloudEvent): Promise<Response> => {
    try {
      const ctx = parseContext(event); // 身份只从令牌取
      if ((event.method ?? 'GET').toUpperCase() !== 'GET') {
        throw new AppError(Code.NOT_FOUND, 'no such method');
      }
      const parts = (event.path ?? '').split('/').filter(Boolean);
      const idx = parts.indexOf('parent');
      const segment = idx >= 0 ? parts[idx + 1] : '';
      const sub = idx >= 0 ? parts[idx + 2] : '';
      const query = { ...(event.queryString ?? {}) };
      const wantsWatch = sub === 'watch' || (event as CloudEvent & { watch?: boolean }).watch === true;
      let data: unknown;
      if (segment === 'scope' && !wantsWatch) {
        data = await resolveParentScope(db, ctx);
      } else if (!segment || segment === 'summary' || segment === 'overview') {
        data = wantsWatch
          ? await assertWatchAllowed(db, ctx, 'summary', query)
          : await readSummary(db, ctx, query);
      } else if (wantsWatch) {
        data = await assertWatchAllowed(db, ctx, segment, query);
      } else {
        data = await readModule(db, ctx, segment, query);
      }
      return { statusCode: 200, headers: {}, body: ok(data) };
    } catch (e) {
      const { status, body } = fail(e);
      return { statusCode: status, headers: {}, body };
    }
  };
}

export async function main(event: CloudEvent): Promise<Response> {
  return createMain(defaultDb())(event);
}
