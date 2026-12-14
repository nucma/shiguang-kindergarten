/**
 * visibility 云函数入口 · 配置读 / 写（入口只装配，业务在 service.ts）
 * GET  /api/v1/visibility?classId=...   teacher 本班 / principal 本园
 * POST /api/v1/visibility              {classId?, config, locks?}
 */
import { parseContext } from '../_lib/context.ts';
import type { Context } from '../_lib/context.ts';
import { AppError, Code, fail, ok } from '../_lib/errors.ts';
import type { ApiResponse } from '../_lib/errors.ts';
import { workbuddyAdapter } from '../_lib/repo.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import type { CloudEvent } from '../_lib/handler.ts';
import { readVisibility, writeVisibility } from './service.ts';
import type { WriteVisibilityInput } from './service.ts';

type Response = { statusCode: number; headers: Record<string, string>; body: ApiResponse<unknown> };

let cachedDb: DbAdapter | undefined;
function defaultDb(): DbAdapter {
  // 延迟初始化：测试可注入内存 DB，import 本模块不触碰云 SDK。
  cachedDb ??= workbuddyAdapter();
  return cachedDb;
}

/** 可注入 DB 的入口工厂，供零依赖测试直接调用。 */
export function createMain(db: DbAdapter) {
  return async (event: CloudEvent): Promise<Response> => {
    try {
      const ctx: Context = parseContext(event);
      const method = (event.method ?? 'GET').toUpperCase();
      let data: unknown;
      if (method === 'GET') {
        data = await readVisibility(db, ctx, event.queryString?.classId);
      } else if (method === 'POST') {
        data = await writeVisibility(db, ctx, (event.body ?? {}) as WriteVisibilityInput);
      } else {
        throw new AppError(Code.NOT_FOUND, 'no such method');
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
