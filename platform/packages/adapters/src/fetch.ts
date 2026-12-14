/**
 * @hhf/adapters · 标准 HTTP 适配器
 *
 * 零运行时依赖：只用全局 fetch / AbortController / URL。
 * 对齐 SPEC §4A.4 端点契约（/api/v1/*）与错误码：
 *   - MODULE_NOT_VISIBLE → 404（家长读被关模块）
 *   - FORBIDDEN_VISIBILITY_KEY / FORBIDDEN_CROSS_CLASS → 403
 *   - INVALID_ARGUMENT → 400
 * 约束：
 *   - 所有调用带超时（默认 5s，对齐 §4.4 外层预算），可被外部 signal 取消；
 *   - 令牌从注入的 tokenProvider 取，body/query 的 userId/orgId/childId 不参与授权；
 *   - Idempotency-Key 透传，写操作幂等；
 *   - 401 表示令牌失效，不静默续期；
 *   - 身份/范围由后端下发，前端只读消费。
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  timeoutMs?: number;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface HttpErrorShape {
  code?: string;
  message?: string;
}

export interface FetchResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  code?: string;
}

export interface FetchAdapter {
  request<T>(path: string, opts?: RequestOptions): Promise<FetchResult<T>>;
  get<T>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>): Promise<FetchResult<T>>;
  post<T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>): Promise<FetchResult<T>>;
}

export interface FetchConfig {
  /** API 根，例如 https://api.example.com ；不要带尾部斜杠 */
  baseUrl: string;
  /** 默认超时，毫秒 */
  timeoutMs?: number;
  /** 令牌提供者；返回 '' / null 表示未登录 */
  tokenProvider?: () => string | null | Promise<string | null>;
}

function errMsg(err: unknown): string {
  if (!err) return '未知错误';
  if (typeof err === 'string') return err;
  const e = err as { message?: string; msg?: string };
  return e.message || e.msg || String(err);
}

export function createFetchAdapter(cfg: FetchConfig): FetchAdapter {
  const base = cfg.baseUrl.replace(/\/+$/, '');
  const defaultTimeout = cfg.timeoutMs ?? 5000;

  async function request<T>(path: string, opts: RequestOptions = {}): Promise<FetchResult<T>> {
    const url = new URL(base + (path.startsWith('/') ? path : `/${path}`));
    if (opts.query) {
      for (const [k, v] of Object.entries(opts.query)) {
        if (v !== undefined) url.searchParams.set(k, String(v));
      }
    }
    const headers: Record<string, string> = { Accept: 'application/json', ...(opts.headers || {}) };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;
    const token = cfg.tokenProvider ? await cfg.tokenProvider() : null;
    if (token) headers.Authorization = `Bearer ${token}`;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    const onOuterAbort = () => controller.abort();
    opts.signal?.addEventListener('abort', onOuterAbort, { once: true });
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? defaultTimeout);
    });

    try {
      const res = await Promise.race([
        fetch(url.toString(), {
          method: opts.method ?? 'GET',
          headers,
          body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
          signal: controller.signal,
          credentials: 'same-origin',
        }),
        timeout,
      ]);
      const text = await res.text();
      let data: unknown = null;
      if (text) {
        try { data = JSON.parse(text); } catch { data = text; }
      }
      if (!res.ok) {
        const e = (data && typeof data === 'object' ? data : {}) as HttpErrorShape;
        return {
          ok: false,
          status: res.status,
          data: data as T,
          error: e.message || `请求失败（${res.status}）`,
          code: e.code,
        };
      }
      return { ok: true, status: res.status, data: data as T };
    } catch (e) {
      const aborted = (e as { name?: string }).name === 'AbortError';
      return {
        ok: false,
        status: 0,
        data: null,
        error: aborted ? '请求已取消或超时' : errMsg(e),
        code: aborted ? 'TIMEOUT' : undefined,
      };
    } finally {
      if (timer) clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onOuterAbort);
    }
  }

  return {
    request,
    get: (path, opts) => request(path, { ...opts, method: 'GET' }),
    post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  };
}
