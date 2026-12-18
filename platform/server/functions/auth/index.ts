/**
 * auth 云函数入口 · 登录发码 / 登录 / 口令只读 / 身份切换 / 孩子切换 / 身份清单
 * 证据：POST /api/v1/me/switch-identity、pin:readonly、parentChild
 * 登录类端点无需令牌；其余端点统一经 createHandler 解析令牌。
 */
import { createHandler } from '../_lib/handler.ts';
import type { CloudEvent } from '../_lib/handler.ts';
import { workbuddyAdapter } from '../_lib/repo.ts';
import { AppError, Code } from '../_lib/errors.ts';
import { installTencentOtpAdapters } from '../_lib/tencent-otp.ts';
import * as loginSvc from './login.ts';
import * as switchSvc from './switch.ts';
import * as bindingSvc from './binding.ts';
import * as otpCodeSvc from './otp-code.ts';

// 冷启动时补齐腾讯云适配器；若测试/运维已注入则不覆盖。
installTencentOtpAdapters();

const db = workbuddyAdapter();

/** 登录类端点：不需要令牌，单独分发（createHandler 只处理需鉴权的路由）。 */
const publicRoutes: Record<string, (e: CloudEvent) => Promise<unknown>> = {
  'POST /api/v1/auth/login': async (e) => loginSvc.login(db, (e.body ?? {}) as never),
  'POST /api/v1/auth/send-login-code': async (e) =>
    otpCodeSvc.sendLoginCode(db, (e.body ?? {}).phone),
  'POST /api/v1/auth/pin': async (e) => loginSvc.pinLogin(db, null, (e.body ?? {}) as never),
};

/** 需鉴权端点。 */
const authed = createHandler({
  'POST /api/v1/me/switch-identity': async (ctx, e) =>
    switchSvc.switchIdentity(db, ctx, (e.body ?? {}) as never),
  'POST /api/v1/me/switch-child': async (ctx, e) =>
    switchSvc.switchChild(db, ctx, (e.body ?? {}) as never),
  'GET /api/v1/me/identities': async (ctx) => loginSvc.myIdentities(db, ctx),
  'GET /api/v1/me/identity-policy': async () => loginSvc.POLICY,
  'POST /api/v1/auth/bind/phone': async (ctx, e) =>
    bindingSvc.bindPhone(db, ctx, (e.body ?? {}) as never),
  'POST /api/v1/auth/bind/email': async (ctx, e) =>
    bindingSvc.bindEmail(db, ctx, (e.body ?? {}) as never),
  'GET /api/v1/me/binding-status': async (ctx) => bindingSvc.bindingStatus(db, ctx),
  'POST /api/v1/auth/send-binding-code': async (ctx, e) =>
    otpCodeSvc.sendCode(db, ctx, (e.body?.channel as 'phone' | 'email'), e.body?.target),
});

export async function main(event: CloudEvent) {
  const key = event.path ? `${event.method ?? 'GET'} ${event.path}` : (event.action ?? '');
  if (key in publicRoutes) {
    try {
      const data = await publicRoutes[key](event);
      return { statusCode: 200, headers: {}, body: { code: 0, data, message: '' } };
    } catch (e) {
      const err = e as AppError;
      const status = err instanceof AppError ? err.status : 500;
      const code = err instanceof AppError ? err.code : Code.INTERNAL;
      const message = err instanceof AppError ? err.message : 'internal error';
      return { statusCode: status, headers: {}, body: { code, data: null, message } };
    }
  }
  return authed(event);
}
