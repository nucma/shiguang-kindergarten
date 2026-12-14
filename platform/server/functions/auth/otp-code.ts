/**
 * otp-code.ts · 验证码生命周期（绑定 / 登录，scene 隔离）
 * 契约来源：team-lead 任务 #1、API.md §8A/§8A.1-12、SECURITY §三/§六
 * 铁律：验证码与 target 明文不落库、不进日志；摘要带 scene+身份+target 防串号；
 *       「先发后写」保证适配器失败时库里绝不残留可校验通过的码。
 * 登录码无 userId：以 phoneHash(HMAC JWT_SECRET，同 binding.ts 口径) 锚定，scene='login'；
 * 绑定码 scene='binding'，旧记录无 scene 时按 binding 兼容读取。两条链路共用 TTL/冷却/锁定口径。
 */
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Context } from '../_lib/context.ts';
import { AppError, Code } from '../_lib/errors.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import { audit, auditPublic, AuditAction } from '../_lib/audit.ts';

export type OtpChannel = 'phone' | 'email';
/** 场景隔离：登录码绝不许走绑定消费链路，反之亦然。 */
export type OtpScene = 'login' | 'binding';

const CODE_TTL_MS = 300_000;      // 验证码 5 分钟有效
const RESEND_WINDOW_MS = 60_000;  // 同目标 60s 内不得重发
const MAX_ATTEMPTS = 5;           // 连续错码 5 次锁定

interface CodeRecord {
  _id?: string;
  userId: string;          // 登录码为 ''（发码时无身份），绑定码为令牌 sub
  scene?: OtpScene;        // 缺省按 binding 读，兼容发码前已有的旧记录
  channel: OtpChannel;
  targetHash: string;
  codeHash: string;
  attempts: number;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
}

/** 与 binding.ts/context.ts 同口径：JWT_SECRET 缺失即失败，绝不生成默认密钥。 */
function hmac(value: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new AppError(Code.INTERNAL, 'JWT_SECRET not configured');
  return createHmac('sha256', secret).update(value).digest('hex');
}

/** 摘要输入绑死 userId|channel|targetHash，同一验证码无法挪到别的账号/通道/目标上用。 */
function targetDigest(channel: OtpChannel, target: string): string {
  return hmac(`${channel}:${target}`);
}
function codeDigest(userId: string, channel: OtpChannel, targetHash: string, code: string): string {
  return hmac(`${userId}|${channel}|${targetHash}|${code}`);
}
/** 登录码摘要：scene+channel+phoneHash 入参，与绑定码的摘要空间完全不相交。 */
function loginCodeDigest(phoneHash: string, code: string): string {
  return hmac(`login|phone|${phoneHash}|${code}`);
}
/** 与 binding.ts 同口径的联系方式摘要，供登录按 users.phone_hash 反查 userId。 */
export function contactDigest(value: string): string {
  return hmac(value);
}

function normalize(channel: OtpChannel, target: unknown): string {
  if (typeof target !== 'string') throw new AppError(Code.INVALID_ARGUMENT, 'invalid target');
  if (channel === 'phone') {
    if (!/^1\d{10}$/.test(target)) throw new AppError(Code.INVALID_ARGUMENT, 'invalid phone');
    return target.replace(/\D/g, '');
  }
  if (channel === 'email') {
    const trimmed = target.trim();
    if (trimmed.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      throw new AppError(Code.INVALID_ARGUMENT, 'invalid email');
    }
    return trimmed.toLowerCase();
  }
  throw new AppError(Code.INVALID_ARGUMENT, 'invalid channel');
}

function mask(channel: OtpChannel, target: string): string {
  if (channel === 'phone') return `${target.slice(0, 3)}****${target.slice(-4)}`;
  const at = target.indexOf('@');
  return `${target.slice(0, 1)}***@${target.slice(at + 1)}`;
}

function assertIdentity(ctx: Context): void {
  if (ctx.scope === 'pin:readonly') {
    // 与 binding.ts 的 requireIdentity 同码同状态，pin 会话不得发码/绑定。
    throw new AppError(Code.PIN_TOKEN_CANNOT_SWITCH, 'pin token cannot send binding code');
  }
}

function hexEqual(a: string, b: unknown): boolean {
  // DB 读取是信任边界：旧版本/被篡改的摘要列不能让比对抛未归一化异常。
  if (typeof b !== 'string') return false;
  const ba = Buffer.from(a, 'utf8'), bb = Buffer.from(b, 'utf8');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** 出站短信/邮件适配器：缺失或抛错都归一化成 DEPENDENCY_UNAVAILABLE，异常不穿透。 */
async function dispatch(channel: OtpChannel, target: string, code: string): Promise<void> {
  const name = channel === 'phone' ? '__sendSmsCode' : '__sendEmailCode';
  const impl = (globalThis as unknown as Record<string, unknown>)[name];
  if (typeof impl !== 'function') throw new AppError(Code.DEPENDENCY_UNAVAILABLE, `${name} unavailable`);
  try {
    await (impl as (t: string, c: string) => Promise<void> | void)(target, code);
  } catch {
    // 不记录适配器异常：其内部可能带请求体/验证码/密钥。
    throw new AppError(Code.DEPENDENCY_UNAVAILABLE, `${name} failed`);
  }
}

/** 查询该身份+通道+目标+场景的最新未消费记录；无 scene 的旧记录按 binding 读。 */
async function latestActive(
  db: DbAdapter, userId: string, channel: OtpChannel, targetHash: string, scene: OtpScene,
): Promise<CodeRecord | null> {
  // 有界查询 + 场景在内存过滤：scene 是后加字段，旧绑定记录没有该字段。
  const rows = (await db.collection('verificationCodes')
    .where({ userId, channel, targetHash, consumedAt: null })
    .orderBy('createdAt', 'desc').limit(10).get()).data as CodeRecord[];
  return rows.find(r => (r.scene ?? 'binding') === scene) ?? null;
}

interface SendSpec<C extends OtpChannel = OtpChannel> {
  channel: C;
  normalized: string;
  userId: string;          // 登录码为 ''，绑定码为令牌 sub
  targetHash: string;
  scene: OtpScene;
  codeHash: (code: string) => string;
}

/** 发送共性：60s 重发闸门 → 6 位码 → 先发后写 → 作废旧码 → 落新码。 */
async function sendInternal<C extends OtpChannel>(
  db: DbAdapter, spec: SendSpec<C>,
): Promise<{ sent: true; channel: C; maskedTarget: string }> {
  const previous = await latestActive(db, spec.userId, spec.channel, spec.targetHash, spec.scene);
  if (previous && Date.now() - Date.parse(previous.createdAt) < RESEND_WINDOW_MS) {
    // §8A.1-3：窗口内重复发码直接 429，一条记录都不动——旧码保持可用且不延长寿命。
    throw new AppError(Code.RATE_LIMITED, 'code sent too recently');
  }

  const now = Date.now();
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await dispatch(spec.channel, spec.normalized, code); // 失败即抛出，此时尚未写库

  const nowIso = new Date(now).toISOString();
  // 绑定场景清同目标全部旧码（含无 scene 的旧记录）；登录场景只清 login，绝不碰绑定码。
  const wipe: Record<string, unknown> = {
    userId: spec.userId, channel: spec.channel, targetHash: spec.targetHash, consumedAt: null,
  };
  if (spec.scene === 'login') wipe.scene = 'login';
  await db.collection('verificationCodes').where(wipe).update({ consumedAt: nowIso });
  await db.collection('verificationCodes').add({
    userId: spec.userId,
    scene: spec.scene,
    channel: spec.channel,
    targetHash: spec.targetHash,
    codeHash: spec.codeHash(code),
    attempts: 0,
    expiresAt: new Date(now + CODE_TTL_MS).toISOString(),
    consumedAt: null,
    createdAt: nowIso,
  });
  return { sent: true, channel: spec.channel, maskedTarget: mask(spec.channel, spec.normalized) };
}

interface ConsumeSpec {
  userId: string;
  channel: OtpChannel;
  targetHash: string;
  scene: OtpScene;
  codeHash: (proof: string) => string;
}

/** 消费共性：过期/锁定/错码计数 → 命中后事务内置 consumedAt，一次性。 */
async function consumeInternal(db: DbAdapter, spec: ConsumeSpec, proof: unknown): Promise<void> {
  if (typeof proof !== 'string' || !/^\d{6}$/.test(proof)) {
    throw new AppError(Code.INVALID_ARGUMENT, 'invalid code');
  }
  const record = await latestActive(db, spec.userId, spec.channel, spec.targetHash, spec.scene);
  if (!record || Date.parse(record.expiresAt) <= Date.now()) {
    throw new AppError(Code.VERIFY_FAILED, 'verification failed');
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    throw new AppError(Code.VERIFY_LOCKED, 'verification locked');
  }
  if (!hexEqual(spec.codeHash(proof), record.codeHash)) {
    // §8A.1-4：第 1–4 次错 VERIFY_FAILED；第 5 次失败即写 attempts=5 并锁 VERIFY_LOCKED。
    const next = record.attempts + 1;
    await db.collection('verificationCodes').doc(record._id ?? '').update({ attempts: next });
    if (next >= MAX_ATTEMPTS) throw new AppError(Code.VERIFY_LOCKED, 'verification locked');
    throw new AppError(Code.VERIFY_FAILED, 'verification failed');
  }

  await db.runTransaction(async (tx) => {
    const rows = (await tx.collection('verificationCodes')
      .where({ _id: record._id, consumedAt: null }).limit(1).get()).data as CodeRecord[];
    if (!rows.length) throw new AppError(Code.VERIFY_FAILED, 'verification failed');
    await tx.collection('verificationCodes').doc(record._id ?? '').update({
      consumedAt: new Date().toISOString(),
    });
  });
}

/** 绑定发码：身份取令牌 sub，scene=binding；签名与既有绑定测试不变。 */
export async function sendCode(
  db: DbAdapter, ctx: Context, channel: OtpChannel, target: unknown,
): Promise<{ sent: true; channel: OtpChannel; maskedTarget: string }> {
  assertIdentity(ctx);
  const normalized = normalize(channel, target);
  const targetHash = targetDigest(channel, normalized);
  const out = await sendInternal(db, {
    channel, normalized, userId: ctx.userId, targetHash, scene: 'binding',
    codeHash: code => codeDigest(ctx.userId, channel, targetHash, code),
  });
  await audit(db, ctx, {
    action: AuditAction.SEND_BINDING_CODE,
    result: 'ok',
    target: { channel }, // 只记通道，不记 target 明文/摘要/验证码
  });
  return out;
}

/** 登录发码（公开端点）：无 userId，按 phoneHash 锚定，scene=login。 */
export async function sendLoginCode(
  db: DbAdapter, phone: unknown,
): Promise<{ sent: true; channel: 'phone'; maskedTarget: string }> {
  const normalized = normalize('phone', phone);
  const phoneHash = contactDigest(normalized);
  const out = await sendInternal(db, {
    channel: 'phone', normalized, userId: '', targetHash: phoneHash, scene: 'login',
    codeHash: code => loginCodeDigest(phoneHash, code),
  });
  // 登录前没有 ctx：走公开审计专用写入，只记 scene + 已脱敏的 maskedTarget。
  await auditPublic(db, {
    action: AuditAction.SEND_LOGIN_CODE, result: 'ok', scene: 'login', maskedTarget: out.maskedTarget,
  });
  return out;
}

/** 绑定消费：签名不变，仅透传 scene=binding。 */
export async function consumeCode(
  db: DbAdapter, ctx: Context, channel: OtpChannel, target: unknown, proof: unknown,
): Promise<void> {
  assertIdentity(ctx);
  const normalized = normalize(channel, target);
  const targetHash = targetDigest(channel, normalized);
  await consumeInternal(db, {
    userId: ctx.userId, channel, targetHash, scene: 'binding',
    codeHash: proof => codeDigest(ctx.userId, channel, targetHash, proof),
  }, proof);
}

/** 登录消费：按 phoneHash 找 scene=login 记录；scene 不同即 VERIFY_FAILED。 */
export async function consumeLoginCode(db: DbAdapter, phone: unknown, proof: unknown): Promise<void> {
  const normalized = normalize('phone', phone);
  const phoneHash = contactDigest(normalized);
  await consumeInternal(db, {
    userId: '', channel: 'phone', targetHash: phoneHash, scene: 'login',
    codeHash: proof => loginCodeDigest(phoneHash, proof),
  }, proof);
}
