/**
 * care 云函数入口 · 七集合 CRUD + 归属 + 敏感读
 * 路由：/api/v1/care/:collection            GET 列表 / POST 新增
 *      /api/v1/care/:collection/:id        GET / PATCH / DELETE
 * 动态集合段用显式分发（createHandler 的路径归一不适用于集合名），鉴权/归一化仍复用。
 */
import { parseContext } from '../_lib/context.ts';
import { fail, ok, AppError, Code } from '../_lib/errors.ts';
import { workbuddyAdapter } from '../_lib/repo.ts';
import * as svc from './service.ts';
import { isCareKey } from './types.ts';
import type { CareKey } from './types.ts';
const db = workbuddyAdapter();

function parseRoute(event: { path?: string }): { key: CareKey; id?: string } {
  const parts = (event.path ?? '').split('/').filter(Boolean);
  const idx = parts.indexOf('care');
  const raw = idx >= 0 ? parts[idx + 1] : '';
  if (!raw || !isCareKey(raw)) throw new AppError(Code.INVALID_ARGUMENT, 'unknown care collection');
  return { key: raw as CareKey, id: parts[idx + 2] };
}

const DISPATCH: Record<string, (ctx: ReturnType<typeof parseContext>, e: {
  body?: Record<string, unknown>; queryString?: Record<string, string>; path?: string
}) => Promise<unknown>> = {
  GET: (ctx, e) => {
    const { key, id } = parseRoute(e);
    return id ? svc.getCare(db, ctx, key, id) : svc.listCare(db, ctx, key, e.queryString ?? {});
  },
  POST: (ctx, e) => {
    const { key } = parseRoute(e);
    return svc.createCare(db, ctx, key, e.body ?? {});
  },
  PATCH: (ctx, e) => {
    const { key, id } = parseRoute(e);
    return svc.updateCare(db, ctx, key, id ?? '', e.body ?? {});
  },
  DELETE: (ctx, e) => {
    const { key, id } = parseRoute(e);
    return svc.removeCare(db, ctx, key, id ?? '');
  },
};

export async function main(event: {
  method?: string; path?: string; body?: Record<string, unknown>;
  queryString?: Record<string, string>; headers?: Record<string, string>;
  token?: string; ip?: string; requestId?: string;
}) {
  try {
    const ctx = parseContext(event);
    const handler = DISPATCH[event.method ?? 'GET'];
    if (!handler) throw new AppError(Code.NOT_FOUND, 'no such method');
    const data = await handler(ctx, event);
    return { statusCode: 200, headers: {}, body: ok(data) };
  } catch (e) {
    const { status, body } = fail(e);
    return { statusCode: status, headers: {}, body };
  }
}
