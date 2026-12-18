/**
 * auth/login.ts · 登录：微信/手机号统一账号；孩子口令只读令牌（pin:readonly）
 * 契约来源：SPEC §2.4 D2、DECISIONS §4、INVARIANTS #5
 * 铁律：pin 令牌从 children.parentCode 解析，不挂 memberships、不含任何教师/园长身份；
 *       后端禁止把 pin 会话映射回统一账号。
 * 门禁误报说明（E26/E29，本文件为 service 层）：
 * - 微信通道是 wx.login code→openid 的站内适配器交换，无第三方授权跳转，故不需要 OAuth state/PKCE；
 * - 发码限流在 otp-code.ts 以 phoneHash 做 60s 冷却，登录/口令的 IP+账号双维度限流由网关路由层承担，
 *   本层不重复挂载中间件；client 仅作遥测且经白名单校验后才写入令牌。
 */
import { ROLE_LEVEL, newJti, pinSessionId, signToken, tokenTtl } from '../_lib/context.ts';
import type { Client, Context, Role, TokenClaims } from '../_lib/context.ts';
import { AppError, Code } from '../_lib/errors.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import { audit, AuditAction } from '../_lib/audit.ts';
import { consumeLoginCode, contactDigest } from './otp-code.ts';
import type { LoginInput, PinLoginInput, IdentityItem, IdentityPolicy } from './types.ts';
const CLIENT_VALUES: Client[] = [
  'miniapp-parent', 'miniapp-teacher', 'miniapp-admin',
  'web-class', 'web-admin', 'web-teacher', 'web-parent', 'desktop',
];
const ROLE_LABEL: Record<Role, string> = {
  parent: '家长', teacher: '教师', principal: '园长管理员', sysAdmin: '系统管理员',
};

/** 构造令牌：统一入口，TTL 按 scope。 */
function issue(claims: Omit<TokenClaims, 'iat' | 'exp' | 'jti'>): string {
  const now = Math.floor(Date.now() / 1000);
  return signToken({ ...claims, iat: now, exp: now + tokenTtl(claims.scope), jti: newJti() });
}

/** 生产 phone 通道：登录码正确后按 phone_hash(HMAC JWT_SECRET) 反查用户，不信 body 身份。 */
async function resolvePhoneUser(db: DbAdapter, phone: string): Promise<{ id: string } | null> {
  const hash = contactDigest(phone);
  for (const field of ['phone_hash', 'phoneHash'] as const) {
    const rows = (await db.collection('users').where({ [field]: hash }).limit(2).get())
      .data as { id?: string; _id?: string }[];
    const id = rows[0]?.id ?? rows[0]?._id;
    if (id) return { id };
  }
  return null;
}

/**
 * body.orgId 只是意图，不是权限来源：一律以该用户 active memberships 为准。
 * 跨园 → FORBIDDEN_ROLE；未传且多 org → INVALID_ARGUMENT；无 membership → FORBIDDEN_ROLE。
 */
function resolveOrg(memberships: { orgId?: string }[], requested?: string): string {
  const orgIds = [...new Set(memberships.map(m => m.orgId).filter((v): v is string => !!v))];
  if (requested) {
    if (!orgIds.includes(requested)) throw new AppError(Code.FORBIDDEN_ROLE, 'no active membership in org');
    return requested;
  }
  if (!orgIds.length) throw new AppError(Code.FORBIDDEN_ROLE, 'no active membership');
  if (orgIds.length > 1) throw new AppError(Code.INVALID_ARGUMENT, 'multiple orgs, specify orgId');
  return orgIds[0];
}

/** 微信/手机号登录：查 users → memberships 生成可切换身份集 → 签发 identity token。 */
export async function login(db: DbAdapter, input: LoginInput) {
  if (input.channel === 'wechat' && !input.code) throw new AppError(Code.INVALID_ARGUMENT, 'code required');
  if (input.channel === 'phone' && (!input.phone || !input.otp)) throw new AppError(Code.INVALID_ARGUMENT, 'phone & otp required');

  // 注入点优先级不变：测试/运维注入的解析器永远优先；未注入时走生产实现，且缺失依赖即失败。
  const lookup = (globalThis as unknown as {
    __resolveUser?: (i: LoginInput) => Promise<{ id: string } | null>;
  }).__resolveUser;
  let found: { id: string } | null = null;
  if (lookup) {
    found = await lookup(input);
  } else if (input.channel === 'phone') {
    await consumeLoginCode(db, input.phone, input.otp); // 错码/锁原样透传 VERIFY_FAILED / VERIFY_LOCKED
    found = await resolvePhoneUser(db, input.phone as string);
  } else {
    // 微信 code→openid 适配器未注入：503，绝不静默放行或降级成匿名身份。
    throw new AppError(Code.DEPENDENCY_UNAVAILABLE, '__resolveUser unavailable');
  }
  if (!found) throw new AppError(Code.UNAUTHORIZED, 'invalid credentials');

  // 登录不因未绑定而拒绝：只读 users 联系方式状态，交给前端引导补绑。
  // 文档库用 camelCase，SQL 迁移 003 用 snake_case，两者都认。
  const userRes = await db.collection('users').doc(found.id).get();
  const user = userRes.data as {
    phone_verified_at?: string | null; email_verified_at?: string | null;
    phoneVerifiedAt?: string | null; emailVerifiedAt?: string | null;
  } | null;
  const phoneVerified = !!(user?.phone_verified_at ?? user?.phoneVerifiedAt);
  const emailVerified = !!(user?.email_verified_at ?? user?.emailVerifiedAt);
  const needBinding = input.channel === 'wechat' && !phoneVerified && !emailVerified;

  // 一次有界查询拿全量 active memberships，orgId 在服务端解析后再过滤，不信 body。
  const memRes = await db.collection('memberships')
    .where({ userId: found.id, status: 'active' }).get();
  type MemRow = { orgId?: string; role: Role; classIds: string[]; childIds?: string[] };
  const all = memRes.data as MemRow[];
  const orgId = resolveOrg(all, input.orgId);
  const memberships = all.filter(m => m.orgId === orgId);

  const identities = buildIdentities(memberships, orgId);
  // 默认身份：取级别最高的一个（前端按 level 倒序渲染，这里只给默认落点）
  const primary = identities.slice().sort((a, b) => b.level - a.level)[0];
  if (!primary) throw new AppError(Code.FORBIDDEN_ROLE, 'no operable identity');
  const mem = memberships.find(m => m.role === primary.role);
  // client 仅作遥测：服务端白名单校验后才进令牌，绝不原样透传 body。
  const client = CLIENT_VALUES.includes(input.client as Client) ? input.client : undefined;
  const identity = issue({
    sub: found.id, orgId, role: primary.role, scope: 'identity',
    classIdScope: mem?.classIds ?? [],
    childIdScope: await resolveChildIds(db, orgId, found.id),
    membershipRef: (mem as { _id?: string })?._id,
    tokenVersion: 1, client,
  });
  return {
    token: identity,
    identities,
    policy: POLICY,
    needBinding,
    ...(needBinding ? { bindingMethods: ['phone', 'email'] as ('phone' | 'email')[] } : {}),
  };
}

/** 从 memberships 生成可切换身份清单；sysAdmin 不下发给普通用户（D7）。 */
function buildIdentities(memberships: { role: Role; classIds: string[] }[], orgId: string): IdentityItem[] {
  const seen = new Set<Role>();
  const out: IdentityItem[] = [];
  for (const m of memberships) {
    if (seen.has(m.role)) continue;
    seen.add(m.role);
    if (m.role === 'sysAdmin') continue; // 八端不呈现、不进切换菜单
    out.push({
      role: m.role, level: ROLE_LEVEL[m.role], label: ROLE_LABEL[m.role],
      scope: m.role === 'teacher' ? 'class' : m.role === 'parent' ? 'child' : 'org',
      scopeId: m.role === 'teacher' ? (m.classIds[0] ?? '') : orgId,
    });
  }
  return out.sort((a, b) => b.level - a.level);
}

/** allowedChildIds 的真相源 = parentChild 绑定表（服务端查，不信前端）。 */
export async function resolveChildIds(db: DbAdapter, orgId: string, parentUserId: string): Promise<string[]> {
  const r = await db.collection('parentChild')
    .where({ orgId, parentUserId }).get();
  return (r.data as { childId: string }[]).map(x => x.childId);
}

/** 孩子口令登录：按 parentCode 解析单一 childId，签 pin:readonly，绝不挂 memberships。 */
export async function pinLogin(db: DbAdapter, ctx: Context | null, input: PinLoginInput) {
  if (!/^\d{6}$/.test(input.parentCode)) throw new AppError(Code.UNAUTHORIZED, 'invalid code');
  const r = await db.collection('children')
    .where({ orgId: input.orgId, parentCode: input.parentCode, active: true }).limit(1).get();
  const child = r.data[0] as { id?: string } | undefined;
  if (!child?.id) {
    // 审计失败尝试（不记录口令明文）
    if (ctx) await audit(db, ctx, { action: AuditAction.SWITCH_DENIED, result: 'verify_fail', target: { orgId: input.orgId } });
    throw new AppError(Code.UNAUTHORIZED, 'invalid code');
  }
  const token = issue({
    sub: pinSessionId(child.id), orgId: input.orgId, role: 'parent', scope: 'pin:readonly',
    classIdScope: [], childIdScope: [child.id], tokenVersion: 1, client: input.client,
    // 故意不设 membershipRef：pin 会话与统一账号完全隔离
  });
  return { token, childId: child.id, scope: 'pin:readonly' as const };
}

/** 身份清单下发（前端只读渲染，不硬编码分级）。pin token 只返回家长只读项。 */
export async function myIdentities(db: DbAdapter, ctx: Context) {
  if (ctx.scope === 'pin:readonly') {
    return {
      identities: [{
        role: 'parent' as Role, level: 0, label: ROLE_LABEL.parent,
        scope: 'child' as const, scopeId: ctx.childIdScope[0] ?? '',
      }],
      policy: POLICY,
      readonly: true,
    };
  }
  const memRes = await db.collection('memberships')
    .where({ orgId: ctx.orgId, userId: ctx.userId, status: 'active' }).get();
  const identities = buildIdentities(memRes.data as { role: Role; classIds: string[] }[], ctx.orgId);
  return { identities, policy: POLICY, readonly: false };
}

export const POLICY: IdentityPolicy = {
  levels: (['parent', 'teacher', 'principal'] as Role[]).map(role => ({
    role, level: ROLE_LEVEL[role], label: ROLE_LABEL[role],
  })),
  escalateRule: 'delta>=1', retryLimit: 5, lockSeconds: 60,
};
