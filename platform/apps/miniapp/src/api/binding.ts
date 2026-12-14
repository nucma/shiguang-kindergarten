/**
 * 联系方式绑定 API（轻量 Taro.request 封装）。
 * 冻结契约——不得自创字段或路由：
 *   POST /api/v1/auth/send-binding-code body { channel, target }
 *   POST /api/v1/auth/bind/phone      body { phone, otp }
 *   POST /api/v1/auth/bind/email      body { email, code }
 *   GET  /api/v1/me/binding-status
 * token 来自 hhf_token；base 来自 TARO_APP_API_BASE（缺省为空串，走同域相对路径）。
 * 只有真实 2xx 且响应 code 非失败码才算成功；网络失败/非 2xx/未知 code 一律按失败处理。
 */
import Taro from '@tarojs/taro';

export const TOKEN_KEY = 'hhf_token';
export const NEED_BINDING_KEY = 'hhf_need_binding';

const ERROR_TEXT: Record<string, string> = {
  VERIFY_FAILED: '验证码不对，请重新输入',
  CONTACT_ALREADY_BOUND: '该联系方式已绑定其他账号',
  DEPENDENCY_UNAVAILABLE: '验证码服务暂不可用，请稍后再试',
  PIN_TOKEN_CANNOT_SWITCH: '只读账号不能绑定联系方式',
  RATE_LIMITED: '发送太频繁，请 1 分钟后再试',
  VERIFY_LOCKED: '验证码尝试次数过多，请重新获取',
};
const FALLBACK_TEXT = '绑定失败，请稍后再试';
const SUCCESS_CODES = new Set(['', 'OK', 'SUCCESS', '0']);

export type BindingStatus = Record<string, unknown>;

/** 失败码 → 中文提示。页面只消费 message，不自行解释 code。 */
export class BindingError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(ERROR_TEXT[code] ?? FALLBACK_TEXT);
    this.name = 'BindingError';
    this.code = code;
  }
}

function apiBase(): string {
  return process.env.TARO_APP_API_BASE || '';
}

function codeOf(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const raw = (data as Record<string, unknown>).code;
  return raw === undefined || raw === null ? '' : String(raw);
}

function request<T>(path: string, method: 'GET' | 'POST', payload?: Record<string, string>): Promise<T> {
  const token = Taro.getStorageSync(TOKEN_KEY);
  return new Promise<T>((resolve, reject) => {
    Taro.request({
      url: `${apiBase()}${path}`,
      method,
      data: payload ?? {},
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      timeout: 10000,
      success: (res) => {
        const code = codeOf(res.data);
        const okStatus = res.statusCode >= 200 && res.statusCode < 300;
        if (okStatus && SUCCESS_CODES.has(code)) {
          // 成功响应恒为 {code, data, message}；兼容平铺响应。code 仍只看外层信封。
          const body = res.data as { data?: T } | T;
          const inner = body !== null && typeof body === 'object' ? (body as { data?: T }).data : undefined;
          resolve(inner !== undefined && inner !== null ? inner : body as T);
        } else {
          reject(new BindingError(code));
        }
      },
      fail: () => reject(new BindingError('')),
    });
  });
}

export interface SendBindingCodeResult {
  sent: true;
  channel: string;
  maskedTarget: string;
}

/** 发送绑定验证码；成功与否只由 request<T> 的响应判定，失败统一归一化成 BindingError。 */
export function sendBindingCode(channel: 'phone' | 'email', target: string): Promise<SendBindingCodeResult> {
  return request<SendBindingCodeResult>('/api/v1/auth/send-binding-code', 'POST', { channel, target })
    .then((result) => {
      // 只校验已解包的结果，不再二次解包；缺 sent 时按已有错误码归一化。
      if (result?.sent !== true) throw new BindingError('DEPENDENCY_UNAVAILABLE');
      return result;
    });
}

export function bindPhone(phone: string, otp: string): Promise<void> {
  return request<void>('/api/v1/auth/bind/phone', 'POST', { phone, otp });
}

export function bindEmail(email: string, code: string): Promise<void> {
  return request<void>('/api/v1/auth/bind/email', 'POST', { email, code });
}

export function getBindingStatus(): Promise<BindingStatus> {
  return request<BindingStatus>('/api/v1/me/binding-status', 'GET');
}

/** 登录返回 needBinding===true 时由入口页置位；读过即清，保证只提示一次。 */
export function needBindingFlag(): boolean {
  return Taro.getStorageSync(NEED_BINDING_KEY) === true;
}

export function markNeedBinding(): void {
  Taro.setStorageSync(NEED_BINDING_KEY, true);
}

/** 绑定成功后清标记；「暂不绑定」不清，常驻入口保留。 */
export function clearNeedBinding(): void {
  Taro.removeStorageSync(NEED_BINDING_KEY);
}
