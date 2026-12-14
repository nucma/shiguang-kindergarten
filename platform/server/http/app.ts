/**
 * http/app.ts · 单端口 HTTP 装配（WORKBUDDY-IMPL-SPEC §4.3/§4.4）
 * 只做三件事：装配 CloudEvent → 校验 WorkBuddy token → 写回 CloudResponse。
 * 不重复校验 JWT；X-Request-Id 每次请求新生成并回写响应头。
 * CORS 在统一出口 writeResponse 加，所有响应（含 401/404/413）都带；OPTIONS 预检在此短路。
 */
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { fail } from '../functions/_lib/errors.ts';
import type { ErrorCode } from '../functions/_lib/errors.ts';
import type { DbAdapter } from '../functions/_lib/repo.ts';
import { setDefaultAdapter } from '../functions/_lib/workbuddyAdapter.ts';
import { dispatch } from './router.ts';
import { workbuddyTokenStorage } from './context.ts';
import {
  readWorkbuddyToken, toCloudEvent, PayloadTooLargeError,
} from './request.ts';

/** file:// 前端 Origin 为 'null' 且跨域；publicConfig 场景用通配，不携带凭据。 */
const CORS_HEADERS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization, X-WorkBuddy-Token, X-Request-Id',
  'access-control-expose-headers': 'X-Request-Id',
};

function normalizeError(e: unknown): { status: number; code: ErrorCode; message: string } {
  if (e instanceof PayloadTooLargeError) {
    return { status: e.status, code: e.code, message: e.message };
  }
  const { status, body } = fail(e);
  return { status, code: body.code as ErrorCode, message: body.message };
}

function writeResponse(
  res: ServerResponse,
  requestId: string,
  response: { statusCode: number; headers: Record<string, string>; body: unknown },
): void {
  if (res.headersSent || res.writableEnded) return;
  res.statusCode = response.statusCode;
  for (const [k, v] of Object.entries(CORS_HEADERS)) res.setHeader(k, v);
  if (response.statusCode !== 204) res.setHeader('content-type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(response.headers ?? {})) {
    if (k.toLowerCase() !== 'x-request-id') res.setHeader(k, v);
  }
  res.setHeader('X-Request-Id', requestId);
  if (response.statusCode === 204) res.end();
  else res.end(JSON.stringify(response.body));
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // 预检短路：不读 body、不进业务路由、不触发 token 门禁（file:// 的 null Origin 也要放行）
  if ((req.method ?? '').toUpperCase() === 'OPTIONS') {
    writeResponse(res, randomUUID(), { statusCode: 204, headers: {}, body: null });
    return;
  }
  let requestId = '';
  try {
    const event = await toCloudEvent(req);
    requestId = event.requestId ?? randomUUID();
    // §1.2：格式校验通过后才进 ALS；受保护端点缺失 → WB_TOKEN_REQUIRED（fail-closed）
    const token = readWorkbuddyToken(req, event.path ?? '');
    const response = await workbuddyTokenStorage.run(token, () => dispatch(event));
    writeResponse(res, requestId, response);
  } catch (e) {
    const err = normalizeError(e);
    writeResponse(res, requestId || randomUUID(), {
      statusCode: err.status,
      headers: {},
      body: { code: err.code, data: null, message: err.message },
    });
  }
}

/**
 * deps.db 仅用于测试/进程级注入：设置后所有业务模块的 cloudbaseAdapter() 均拿到它。
 * 生产不传（index.ts 只初始化一次 WorkBuddy 适配器单例）。
 */
export function createApp(deps?: { db?: DbAdapter }): RequestListener {
  if (deps?.db) setDefaultAdapter(deps.db);
  return (req, res) => { void handle(req, res); };
}
