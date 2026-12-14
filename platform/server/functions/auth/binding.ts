/**
 * auth/binding.ts · 联系方式绑定（微信登录后补绑手机号 / 邮箱）
 * 冻结契约：POST /api/v1/auth/bind/phone、POST /api/v1/auth/bind/email、
 *           GET /api/v1/me/binding-status（见 API.md；本文件只实现，不改契约字段）
 * 铁律：验证码只经服务端适配器校验；摘要列用 JWT_SECRET 做 HMAC，明文不进日志/审计；
 *       归属只取 ctx.userId，body 不接受 userId，pin:readonly 一律拒绝。
 */
import type { Context } from '../_lib/context.ts';
import { AppError, Code } from '../_lib/errors.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import { consumeCode, contactDigest } from './otp-code.ts';
import { audit, auditInTx, AuditAction } from '../_lib/audit.ts';

export type BindingMethod = 'phone' | 'email';
export const BINDING_METHODS: BindingMethod[] = ['phone', 'email'];

interface UserContactDoc {
  id?: string;
  _id?: string;
  userId?: string;
  phone?: string;
  phone_hash?: string;
  phoneHash?: string;
  phone_verified_at?: string | null;
  phoneVerifiedAt?: string | null;
  email?: string;
  email_hash?: string;
  emailHash?: string;
  email_verified_at?: string | null;
  emailVerifiedAt?: string | null;
}

export interface BindingStatus {
  needBinding: boolean;
  phoneBound: boolean;
  emailBound: boolean;
  methods: BindingMethod[];
}

function identityOf(row: UserContactDoc): string | undefined {
  return row.id ?? row.userId ?? row._id;
}

function verified(value: unknown): boolean {
  return typeof value === 'string' && value.length > 0;
}

/** pin 令牌不能改统一账号资料；与身份切换同一错误码，服务端收口。 */
async function requireIdentity(db: DbAdapter, ctx: Context): Promise<void> {
  if (ctx.scope === 'pin:readonly') {
    await audit(db, ctx, {
      action: AuditAction.SWITCH_DENIED,
      result: '403',
      target: { attempted: 'contact_binding' },
    });
    throw new AppError(Code.PIN_TOKEN_CANNOT_SWITCH, 'pin token cannot bind contacts');
  }
}

async function ownUser(db: DbAdapter, ctx: Context): Promise<UserContactDoc | null> {
  const res = await db.collection('users').doc(ctx.userId).get();
  return (res.data as UserContactDoc | null) ?? null;
}

/** 摘要口径统一在 otp-code.ts：JWT_SECRET 缺失即失败，绝不生成默认密钥。 */
const contactHash = contactDigest;

async function assertUnbound(
  db: DbAdapter, ctx: Context, field: 'phone_hash' | 'email_hash', hash: string,
): Promise<void> {
  const rows = (await db.collection('users').where({ [field]: hash }).limit(2).get())
    .data as UserContactDoc[];
  if (rows.some(row => identityOf(row) !== undefined && identityOf(row) !== ctx.userId)) {
    throw new AppError(Code.CONTACT_ALREADY_BOUND, 'contact already bound');
  }
}

/** 唯一索引竞态兜底：并发绑定时 DB 抛重复键，对外仍归一化为 409。 */
function isUniqueViolation(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /duplicate key|E11000|uq_users_(phone|email)_hash/i.test(msg);
}

/** 当前绑定状态：只看本人 users 文档，pin 令牌拒绝。 */
export async function bindingStatus(db: DbAdapter, ctx: Context): Promise<BindingStatus> {
  await requireIdentity(db, ctx);
  const user = await ownUser(db, ctx);
  const phoneBound = verified(user?.phone_verified_at ?? user?.phoneVerifiedAt);
  const emailBound = verified(user?.email_verified_at ?? user?.emailVerifiedAt);
  return {
    needBinding: !phoneBound && !emailBound,
    phoneBound,
    emailBound,
    methods: [...BINDING_METHODS],
  };
}

/** 绑定手机号：先校验 → 再查重 → 同事务写本人 users 与审计。 */
export async function bindPhone(
  db: DbAdapter, ctx: Context, input: { phone: string; otp: string },
): Promise<{ needBinding: false; bound: 'phone' }> {
  await requireIdentity(db, ctx);
  if (typeof input?.phone !== 'string' || !/^1\d{10}$/.test(input.phone)) {
    throw new AppError(Code.INVALID_ARGUMENT, 'invalid phone');
  }
  if (typeof input?.otp !== 'string' || !/^\d{6}$/.test(input.otp)) {
    throw new AppError(Code.INVALID_ARGUMENT, 'invalid otp');
  }
  const normalized = input.phone.replace(/\D/g, '');
  await consumeCode(db, ctx, 'phone', normalized, input.otp);
  const hash = contactHash(normalized);
  await assertUnbound(db, ctx, 'phone_hash', hash);
  const verifiedAt = new Date().toISOString();
  await db.runTransaction(async (tx) => {
    try {
      await tx.collection('users').doc(ctx.userId).update({
        phone: normalized,
        phone_hash: hash,
        phone_verified_at: verifiedAt,
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError(Code.CONTACT_ALREADY_BOUND, 'contact already bound');
      throw e;
    }
    await auditInTx(tx, ctx, {
      action: AuditAction.BIND_PHONE,
      result: 'ok',
      target: { bound: 'phone' }, // 不记明文手机号，也不记摘要
    });
  });
  return { needBinding: false, bound: 'phone' };
}

/** 绑定邮箱：宽松 RFC 校验 + 小写归一化；验证码/查重/审计口径与手机号一致。 */
export async function bindEmail(
  db: DbAdapter, ctx: Context, input: { email: string; code: string },
): Promise<{ needBinding: false; bound: 'email' }> {
  await requireIdentity(db, ctx);
  if (typeof input?.email !== 'string') throw new AppError(Code.INVALID_ARGUMENT, 'invalid email');
  const trimmed = input.email.trim();
  if (trimmed.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw new AppError(Code.INVALID_ARGUMENT, 'invalid email');
  }
  if (typeof input?.code !== 'string' || !/^\d{6}$/.test(input.code)) {
    throw new AppError(Code.INVALID_ARGUMENT, 'invalid code');
  }
  const normalized = trimmed.toLowerCase();
  await consumeCode(db, ctx, 'email', normalized, input.code);
  const hash = contactHash(normalized);
  await assertUnbound(db, ctx, 'email_hash', hash);
  const verifiedAt = new Date().toISOString();
  await db.runTransaction(async (tx) => {
    try {
      await tx.collection('users').doc(ctx.userId).update({
        email: normalized,
        email_hash: hash,
        email_verified_at: verifiedAt,
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError(Code.CONTACT_ALREADY_BOUND, 'contact already bound');
      throw e;
    }
    await auditInTx(tx, ctx, {
      action: AuditAction.BIND_EMAIL,
      result: 'ok',
      target: { bound: 'email' }, // 不记明文邮箱，也不记摘要
    });
  });
  return { needBinding: false, bound: 'email' };
}
