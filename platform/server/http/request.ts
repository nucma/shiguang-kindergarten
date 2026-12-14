/**
 * http/request.ts · HTTP → CloudEvent 装配（WORKBUDDY-IMPL-SPEC §4.2）
 * 逐字段装配，不归一化路径；WorkBuddy token 只在此读取并校验格式，
 * 校验通过后从 event.headers 删除，业务模块永远看不到该头。
 */
import type { IncomingMessage } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { CloudEvent } from '../functions/_lib/handler.ts';
import { AppError, Code } from '../functions/_lib/errors.ts';

export const WB_TOKEN_HEADER = 'x-workbuddy-token';
export const MAX_BODY_BYTES = 1024 * 1024;

/** 公开端点：允许无 X-WorkBuddy-Token，数据面按 anon（契约 §1.4）。 */
export const PUBLIC_PATHS = new Set<string>([
  '/api/v1/auth/login',
  '/api/v1/auth/send-login-code',
  '/api/v1/auth/pin',
  '/api/v1/import/validate',
  '/api/v1/sync/status',
  '/healthz',
]);

/** 413 不在 CODE_STATUS 里（契约状态码只有 400/401/...），单独携带 httpStatus。 */
export class PayloadTooLargeError extends Error {
  readonly code = Code.INVALID_ARGUMENT;
  readonly status = 413;
  constructor() {
    super('request body exceeds 1MB');
    this.name = 'PayloadTooLargeError';
  }
}

type HeaderBag = Record<string, string | string[] | undefined>;

/**
 * §1.2 格式校验：存在且 8–4096、无 CRLF、禁止 Bearer 前缀。
 * 不做真伪校验 —— server 无 WorkBuddy 签名密钥，解析即越权。
 */
export function validateWorkbuddyToken(raw: string): string {
  if (typeof raw !== 'string' || raw.length < 8 || raw.length > 4096) {
    throw new AppError(Code.WB_TOKEN_INVALID, 'X-WorkBuddy-Token length out of range');
  }
  if (/[\r\n]/.test(raw)) {
    throw new AppError(Code.WB_TOKEN_INVALID, 'X-WorkBuddy-Token contains line break');
  }
  if (/^Bearer\s/i.test(raw)) {
    throw new AppError(Code.WB_TOKEN_INVALID, 'X-WorkBuddy-Token must be a bare token');
  }
  return raw;
}

/**
 * 从原始请求读取双头之一。公开端点可缺省；受保护端点 fail-closed。
 * 返回 undefined 表示该请求不向数据面注入身份（公开端点 anon）。
 */
export function readWorkbuddyToken(
  req: { headers?: HeaderBag },
  path: string,
): string | undefined {
  const raw = req.headers?.[WB_TOKEN_HEADER];
  if (raw === undefined) {
    if (PUBLIC_PATHS.has(path)) return undefined;
    throw new AppError(Code.WB_TOKEN_REQUIRED, 'X-WorkBuddy-Token required');
  }
  if (Array.isArray(raw)) {
    throw new AppError(Code.WB_TOKEN_INVALID, 'X-WorkBuddy-Token must be single value');
  }
  return validateWorkbuddyToken(raw);
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw new PayloadTooLargeError();
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** 把 Node 请求装配成现有 CloudEvent；字段逐项按 §4.2 表。 */
export async function toCloudEvent(req: IncomingMessage): Promise<CloudEvent> {
  const raw = await readBody(req);
  let body: Record<string, unknown> = {};
  if (raw.trim() !== '') {
    let parsed: unknown;
    try { parsed = JSON.parse(raw); }
    catch { throw new AppError(Code.INVALID_ARGUMENT, 'invalid JSON body'); }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new AppError(Code.INVALID_ARGUMENT, 'body must be a JSON object');
    }
    body = parsed as Record<string, unknown>;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  const queryString: Record<string, string> = {};
  for (const [k, v] of url.searchParams) queryString[k] = v; // 重复键取最后一个

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers ?? {})) {
    if (v === undefined) continue;
    headers[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : v;
  }
  delete headers[WB_TOKEN_HEADER]; // 不向业务层透传

  const forwarded = headers['x-forwarded-for'];
  const ip = forwarded
    ? forwarded.split(',')[0]!.trim()
    : (req.socket?.remoteAddress ?? 'unknown');

  // token 字段刻意不设置：只走 Authorization 头，避免双来源分叉（§4.2）
  return {
    path: url.pathname,
    method: (req.method ?? 'GET').toUpperCase(),
    body,
    queryString,
    headers,
    ip,
    requestId: randomUUID(),
  };
}
