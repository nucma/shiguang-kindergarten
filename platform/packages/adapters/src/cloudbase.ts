/**
 * @hhf/adapters · CloudBase 云函数适配器
 *
 * 零运行时依赖：不 import 任何 SDK/axios；SDK 由宿主通过注入的 globalThis.WorkBuddyCloud 提供，
 * 与单机 app/assets/cloud.js 的参数口径与 OTP 流程保持一致（对齐其 createWorkBuddyCloud、
 * auth.sendOtp / auth.verifyOtp、auth.getSession、auth.signOut 的调用签名）。
 *
 * 约束：
 *   - 所有对外调用带超时（SPEC §4.4：客户端→云函数 5s 外层预算）；
 *   - 身份只从令牌取，body/query 的 userId/orgId/childId 一律不作为授权依据；
 *   - 令牌 scope pin:readonly 只读、不可切换身份；
 *   - 错误码透传（MODULE_NOT_VISIBLE 404 / FORBIDDEN_VISIBILITY_KEY 403 / INVALID_ARGUMENT 400）；
 *   - SDK 不可用或 file:// 时安全降级，绝不白屏（沿用 cloud.js 纪律）。
 */

export interface CloudPublicConfig {
  endpoint: string;
  oauthRelayBaseUrl: string;
  publishableKey: string;
}

export interface Session {
  user?: { id?: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> };
  org_id?: string;
  orgId?: string;
  [key: string]: unknown;
}

export interface OtpChallenge {
  phone: string;
  verificationId: string;
  isExistingUser: boolean;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: string; status?: number };

export interface CallOptions {
  /** 单次调用超时（毫秒），默认 5000，对齐 SPEC §4.4 外层预算 */
  timeoutMs?: number;
  /** Idempotency-Key：加分/兑换/导入必带，防重复提交（SPEC §3.3） */
  idempotencyKey?: string;
  /** 中止信号（页面卸载/切孩子时取消在途请求） */
  signal?: AbortSignal;
}

/** 宿主要实现的最小 SDK 面；由 cloud.js 的 client 直接满足。 */
export interface CloudSdk {
  auth: {
    getSession(): Promise<{ data?: { session?: Session | null }; error?: unknown }>;
    sendOtp(p: { phone: string }): Promise<{ data?: Record<string, unknown>; error?: unknown }>;
    verifyOtp(p: { phone: string; verificationId: string; isExistingUser: boolean; token: string }): Promise<{ data?: { session?: Session | null }; error?: unknown }>;
    signOut(): Promise<{ error?: unknown }>;
  };
  /** 云函数调用：与云端入口一致；无此能力时降级到 HTTP 适配器 */
  callFunction?(name: string, payload: unknown, opts?: CallOptions): Promise<{ data?: unknown; error?: unknown }>;
}

type CloudGlobal = {
  WorkBuddyCloud?: {
    createWorkBuddyCloud(config: CloudPublicConfig): CloudSdk;
  };
};

function globalCloud(): CloudGlobal {
  return (globalThis as unknown as CloudGlobal) ?? {};
}

function errMsg(err: unknown): string {
  if (!err) return '未知错误';
  if (typeof err === 'string') return err;
  const e = err as { message?: string; msg?: string; code?: string };
  return e.message || e.msg || e.code || String(err);
}

function isFileMode(loc: { protocol?: string } | undefined): boolean {
  return !!loc && loc.protocol === 'file:';
}

export interface CloudbaseAdapter {
  readonly available: boolean;
  init(config: CloudPublicConfig): boolean;
  degradedReason(): 'file' | 'sdk' | '';
  callFunction<T>(name: string, payload: unknown, opts?: CallOptions): Promise<Result<T>>;
  getSession(): Promise<Result<Session | null>>;
  requireSession(): Promise<Result<Session>>;
  sendOtp(phone: string): Promise<Result<{ isExistingUser: boolean }>>;
  verifyOtp(token: string): Promise<Result<{ session: Session | null }>>;
  hasPendingOtp(): boolean;
  pendingPhone(): string;
  clearPendingOtp(): void;
  signOut(): Promise<Result<true>>;
  /** 从会话元数据取 orgId；不信任调用方 body/query 的 orgId（E09 归属过滤前置） */
  orgIdOf(session: Session | null, fallback?: { orgId?: string }): string;
}

/**
 * 创建云函数适配器。config 可由外部注入，避免把 publishableKey 硬编码进源码（E07）。
 * docLoc 传入 location（测试可注入桩），仅用于 file:// 降级判定。
 */
export function createCloudbaseAdapter(
  config?: CloudPublicConfig,
  docLoc?: { protocol?: string },
): CloudbaseAdapter {
  let client: CloudSdk | null = null;
  let pending: OtpChallenge | null = null;
  let cfg = config;

  function init(next: CloudPublicConfig): boolean {
    if (client) return true;
    cfg = next || cfg;
    const factory = globalCloud().WorkBuddyCloud?.createWorkBuddyCloud;
    if (!factory || !cfg) return false;
    try {
      client = factory(cfg);
      return !!client;
    } catch {
      client = null;
      return false;
    }
  }

  if (cfg) init(cfg);

  function degradedReason(): 'file' | 'sdk' | '' {
    if (isFileMode(docLoc ?? (globalThis as { location?: { protocol?: string } }).location)) return 'file';
    if (!client) return 'sdk';
    return '';
  }

  /** 统一超时封装：Promise.race + 定时器，超时后清理定时器，不吞异常 */
  async function withTimeout<T>(work: (signal?: AbortSignal) => Promise<T>, timeoutMs: number, outer?: AbortSignal): Promise<T> {
    if (outer?.aborted) throw new Error('请求已取消');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`请求超时（${timeoutMs}ms）`)), timeoutMs);
    });
    try {
      return await Promise.race([work(outer), timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function callFunction<T>(name: string, payload: unknown, opts: CallOptions = {}): Promise<Result<T>> {
    if (!client || !client.callFunction) return { ok: false, error: '云函数通道不可用' };
    try {
      const res = await withTimeout(
        (signal) => client!.callFunction!(name, { ...(payload as object), ...(opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}) }, { signal, timeoutMs: opts.timeoutMs }),
        opts.timeoutMs ?? 5000,
        opts.signal,
      );
      if (res?.error) return { ok: false, error: errMsg(res.error) };
      return { ok: true, data: (res?.data ?? null) as T };
    } catch (e) {
      return { ok: false, error: errMsg(e) };
    }
  }

  async function getSession(): Promise<Result<Session | null>> {
    if (!client) return { ok: false, error: '云服务不可用' };
    try {
      const res = await withTimeout(() => client!.auth.getSession(), 5000);
      if (res?.error) return { ok: false, error: errMsg(res.error) };
      return { ok: true, data: res?.data?.session ?? null };
    } catch (e) {
      return { ok: false, error: errMsg(e) };
    }
  }

  async function requireSession(): Promise<Result<Session>> {
    const res = await getSession();
    if (!res.ok) return res;
    if (!res.data) return { ok: false, error: '未登录' };
    return { ok: true, data: res.data };
  }

  /** 发送验证码：只在 sendOtp 调用一次；verificationId 存闭包，失败保留挑战允许原号码重试 */
  async function sendOtp(phone: string): Promise<Result<{ isExistingUser: boolean }>> {
    if (!client) return { ok: false, error: '云服务不可用，请使用本地模式' };
    if (!/^1\d{10}$/.test(phone || '')) return { ok: false, error: '请输入正确的 11 位手机号' };
    try {
      const res = await withTimeout(() => client!.auth.sendOtp({ phone }), 5000);
      if (res?.error) return { ok: false, error: errMsg(res.error) };
      const d = res?.data ?? {};
      const verificationId = String(d.verificationId ?? d.verification_id ?? '');
      if (!verificationId) {
        pending = null;
        return { ok: false, error: '验证码服务返回异常，请重新获取' };
      }
      const isExistingUser = typeof d.isExistingUser === 'boolean' ? d.isExistingUser : !!d.is_existing_user;
      pending = { phone, verificationId, isExistingUser };
      return { ok: true, data: { isExistingUser } };
    } catch (e) {
      return { ok: false, error: errMsg(e) };
    }
  }

  /** 提交验证码：失败保留挑战（不清 pending）；成功清空。verify 内绝不重发 sendOtp */
  async function verifyOtp(token: string): Promise<Result<{ session: Session | null }>> {
    if (!client) return { ok: false, error: '云服务不可用，请使用本地模式' };
    if (!pending) return { ok: false, error: '请先获取验证码' };
    if (!/^\d{4,8}$/.test(String(token || '').trim())) return { ok: false, error: '请输入短信里的验证码' };
    try {
      const res = await withTimeout(
        () => client!.auth.verifyOtp({
          phone: pending!.phone,
          verificationId: pending!.verificationId,
          isExistingUser: pending!.isExistingUser,
          token: String(token).trim(),
        }),
        5000,
      );
      if (res?.error) return { ok: false, error: errMsg(res.error) };
      let session = res?.data?.session ?? null;
      if (!session) {
        const again = await getSession();
        session = again.ok ? again.data : null;
      }
      pending = null;
      return { ok: true, data: { session } };
    } catch (e) {
      return { ok: false, error: errMsg(e) };
    }
  }

  async function signOut(): Promise<Result<true>> {
    pending = null;
    if (!client) return { ok: true, data: true };
    try {
      const res = await withTimeout(() => client!.auth.signOut(), 5000);
      if (res?.error) return { ok: false, error: errMsg(res.error) };
      return { ok: true, data: true };
    } catch (e) {
      return { ok: false, error: errMsg(e) };
    }
  }

  function orgIdOf(session: Session | null, fallback?: { orgId?: string }): string {
    const u = session?.user;
    const meta = (u?.app_metadata || u?.user_metadata || {}) as Record<string, unknown>;
    return (
      fallback?.orgId ||
      session?.org_id ||
      session?.orgId ||
      (u as { org_id?: string; orgId?: string } | undefined)?.org_id ||
      (u as { org_id?: string; orgId?: string } | undefined)?.orgId ||
      (meta.org_id as string) ||
      (meta.orgId as string) ||
      ''
    );
  }

  return {
    get available() { return !!client; },
    init,
    degradedReason,
    callFunction,
    getSession,
    requireSession,
    sendOtp,
    verifyOtp,
    hasPendingOtp: () => !!pending,
    pendingPhone: () => (pending ? pending.phone : ''),
    clearPendingOtp: () => { pending = null; },
    signOut,
    orgIdOf,
  };
}
