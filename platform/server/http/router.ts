/**
 * http/router.ts · 路径前缀 → 业务模块 main() 分发（WORKBUDDY-IMPL-SPEC §4.1）
 * 不重复做 JWT 校验：鉴权仍由各模块 createHandler/parseContext 负责。
 * 只补内建 /healthz 与模块未命中的 404。
 */
import type { CloudEvent, CloudResponse } from '../functions/_lib/handler.ts';
import { fail } from '../functions/_lib/errors.ts';
import { main as authMain } from '../functions/auth/index.ts';
import { main as ledgerMain } from '../functions/ledger/index.ts';
import { main as redeemMain } from '../functions/redeem/index.ts';
import { main as careMain } from '../functions/care/index.ts';
import { main as parentMain } from '../functions/parent/index.ts';
import { main as visibilityMain } from '../functions/visibility/index.ts';
import { main as syncMain } from '../functions/sync/index.ts';
import { main as importMain } from '../functions/import/index.ts';

type Main = (event: CloudEvent) => Promise<CloudResponse>;

interface Route {
  prefix: string;
  main: Main;
}

/** 顺序即优先级；/api/v1/me/* 归 auth 模块，不单建模块。 */
const ROUTES: Route[] = [
  { prefix: '/api/v1/auth', main: authMain as Main },
  { prefix: '/api/v1/me', main: authMain as Main },
  { prefix: '/api/v1/ledger', main: ledgerMain as Main },
  { prefix: '/api/v1/redeem', main: redeemMain as Main },
  { prefix: '/api/v1/care', main: careMain as Main },
  { prefix: '/api/v1/parent', main: parentMain as Main },
  { prefix: '/api/v1/visibility', main: visibilityMain as Main },
  { prefix: '/api/v1/sync', main: syncMain as Main },
  { prefix: '/api/v1/import', main: importMain as Main },
];

function matches(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

export async function dispatch(event: CloudEvent): Promise<CloudResponse> {
  try {
    const path = event.path ?? '';
    if (path === '/healthz') {
      return {
        statusCode: 200,
        headers: {},
        body: { code: 0, data: { ok: true }, message: '' },
      };
    }
    const route = ROUTES.find((r) => matches(path, r.prefix));
    if (!route) {
      return {
        statusCode: 404,
        headers: {},
        body: { code: 'NOT_FOUND', data: null, message: 'no such endpoint' },
      };
    }
    return await route.main(event);
  } catch (e) {
    const { status, body } = fail(e);
    return { statusCode: status, headers: {}, body };
  }
}
