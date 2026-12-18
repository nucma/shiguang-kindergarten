/** auth 模块类型定义。 */
import type { Client, Role } from '../_lib/context.ts';
export interface IdentityItem {
  role: Role;
  level: number;
  label: string;
  scope: 'org' | 'class' | 'child';
  scopeId: string;
}

export interface IdentityPolicy {
  levels: { role: Role; level: number; label: string }[];
  escalateRule: 'delta>=1';
  retryLimit: number;
  lockSeconds: number;
}

export interface LoginInput {
  channel: 'wechat' | 'phone';
  code?: string;          // 微信登录 code
  phone?: string;         // 手机号
  otp?: string;           // 短信验证码（登录码，由 send-login-code 签发）
  orgId?: string;         // 可选意图；服务端按 memberships 解析，不直接进令牌
  client?: Client;
}

export interface PinLoginInput {
  orgId: string;
  parentCode: string;     // 6 位孩子口令（明文只在此处比对，绝不入日志/令牌）
  client?: Client;
}

export interface SwitchIdentityInput {
  toRole: Role;
  toScopeId?: string;
  verifyToken?: string;   // 升权时的二次验证凭据（密码/生物票据），绝不由前端自报成功
  client?: Client;
}

export interface SwitchChildInput {
  childId: string;
}
