/**
 * auth/switch.ts · 身份切换与孩子切换
 * 契约来源：DECISIONS §4、SPEC §2.5、INVARIANTS #5/#7
 * - Δ≥1 升权：服务端重验 + 重签 + 旧令牌立即失效（tokenVersion 自增）
 * - 连续 5 次验证失败 → 锁定 60s，auditLogs 记 5 条 verify_fail + 1 条 lock
 * - 切换孩子：重算 allowedChildIds + 写审计，免重验
 */
import { ROLE_LEVEL, newJti, signToken, tokenTtl } from '../_lib/context.ts';
import type { Context, Role, TokenClaims } from '../_lib/context.ts';
import { AppError, Code } from '../_lib/errors.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import { audit, AuditAction, recordSwitch } from '../_lib/audit.ts';
import { assertSwitchable, needsReverify, requireChildInScope } from '../_lib/authz.ts';
import { POLICY, resolveChildIds } from './login.ts';
import type { SwitchIdentityInput, SwitchChildInput } from './types.ts';
const LOCK_KEY = (ctx: Context) => `verifyfail:${ctx.userId}:${ctx.ip}`;

/** 查看失败计数/锁定状态（放服务端 DB 或 Redis；骨架用集合模拟，接口一致）。 */
async function lockState(db: DbAdapter, ctx: Context): Promise<{ failures: number; lockUntil: number }> {
  const r = await db.collection('configs').where({ orgId: ctx.orgId, key: LOCK_KEY(ctx) }).limit(1).get();
  const rec = r.data[0] as { failures?: number; lockUntil?: number } | undefined;
  return { failures: rec?.failures ?? 0, lockUntil: rec?.lockUntil ?? 0 };
}

async function setLockState(db: DbAdapter, ctx: Context, failures: number, lockUntil: number): Promise<void> {
  const key = LOCK_KEY(ctx);
  const r = await db.collection('configs').where({ orgId: ctx.orgId, key }).limit(1).get();
  if (r.data.length) {
    await db.collection('configs').where({ orgId: ctx.orgId, key }).update({ failures, lockUntil });
  } else {
    await db.collection('configs').add({
      orgId: ctx.orgId, key, failures, lockUntil, scope: 'verifyfail',
    });
  }
}

/** 服务端执行二次验证（密码/生物票据）。真实适配器可注入；默认拒绝，绝不前端自报成功。 */
async function verifySecret(ctx: Context, token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const impl = (globalThis as unknown as {
    __verifySecret?: (c: Context, t: string) => Promise<boolean>;
  }).__verifySecret;
  return impl ? impl(ctx, token) : false;
}

/** 重签令牌：沿用目标身份的 memberships，tokenVersion+1 使旧令牌失效。 */
function reissue(ctx: Context, toRole: Role, classIdScope: string[], childIdScope: string[], membershipRef?: string): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: TokenClaims = {
    sub: ctx.userId, orgId: ctx.orgId, role: toRole, scope: 'identity',
    classIdScope, childIdScope, membershipRef,
    tokenVersion: ctx.claims.tokenVersion + 1,
    client: ctx.claims.client, iat: now, exp: now + tokenTtl('identity'), jti: newJti(),
  };
  return signToken(claims);
}

/** 身份切换主流程。 */
export async function switchIdentity(db: DbAdapter, ctx: Context, input: SwitchIdentityInput) {
  if (ctx.scope === 'pin:readonly') {
    await audit(db, ctx, { action: AuditAction.SWITCH_DENIED, result: '403', target: { requested: input.toRole } });
    throw new AppError(Code.PIN_TOKEN_CANNOT_SWITCH, 'pin token cannot switch identity');
  }
  assertSwitchable(ctx);
  const to = input.toRole;
  if (!ROLE_LEVEL.hasOwnProperty(to)) throw new AppError(Code.INVALID_ARGUMENT, 'unknown role');
  if (to === ctx.role && !input.toScopeId) {
    // 平级：无需重签业务数据，直接按现有令牌返回（仍记 switchLog）
    await recordSwitch(db, ctx, {
      fromRole: ctx.role, toRole: to, fromLevel: ctx.roleLevel, toLevel: ROLE_LEVEL[to], client: ctx.client,
    });
    return { changed: false, role: to };
  }

  const escalating = needsReverify(ctx.role, to);
  if (escalating) {
    const state = await lockState(db, ctx);
    if (state.lockUntil > Date.now()) {
      await audit(db, ctx, {
        action: AuditAction.SWITCH_DENIED, result: 'lock',
        fromRole: ctx.role, toRole: to, lockUntil: new Date(state.lockUntil).toISOString(),
      });
      throw new AppError(Code.VERIFY_LOCKED, 'too many attempts, locked');
    }
    const ok = await verifySecret(ctx, input.verifyToken);
    if (!ok) {
      const failures = state.failures + 1;
      const lockUntil = failures >= POLICY.retryLimit ? Date.now() + POLICY.lockSeconds * 1000 : 0;
      await setLockState(db, ctx, failures, lockUntil);
      await audit(db, ctx, {
        action: AuditAction.SWITCH_DENIED, result: 'verify_fail',
        fromRole: ctx.role, toRole: to,
      });
      if (lockUntil > 0) {
        await audit(db, ctx, {
          action: AuditAction.LOCK, result: 'lock',
          lockUntil: new Date(lockUntil).toISOString(), retryCount: failures,
        });
      }
      throw new AppError(Code.VERIFY_FAILED, 'verification failed');
    }
    await setLockState(db, ctx, 0, 0); // 成功清零
  }

  // 目标身份必须真实存在于 memberships（sysAdmin 即便枚举存在也不对普通用户下发）
  const memRes = await db.collection('memberships')
    .where({ orgId: ctx.orgId, userId: ctx.userId, role: to, status: 'active' }).get();
  const mem = (memRes.data as { _id: string; classIds?: string[] }[])[0];
  if (!mem) throw new AppError(Code.FORBIDDEN_ROLE, 'target identity not granted');

  const childIdScope = await resolveChildIds(db, ctx.orgId, ctx.userId);
  const token = reissue(ctx, to, mem.classIds ?? [], childIdScope, mem._id);
  await recordSwitch(db, ctx, {
    fromRole: ctx.role, toRole: to, fromLevel: ctx.roleLevel, toLevel: ROLE_LEVEL[to], client: ctx.client,
  });
  return { changed: true, role: to, token, tokenVersion: ctx.claims.tokenVersion + 1 };
}

/** 切换孩子：范围切换，免重验；服务端重算 allowedChildIds + 审计。 */
export async function switchChild(db: DbAdapter, ctx: Context, input: SwitchChildInput) {
  requireChildInScope(ctx, input.childId); // 越界 → 404
  const childIdScope = await resolveChildIds(db, ctx.orgId, ctx.userId);
  if (!childIdScope.includes(input.childId)) {
    await audit(db, ctx, { action: AuditAction.CHILD_OUT_OF_SCOPE, result: '403', target: { childId: input.childId } });
    throw new AppError(Code.CHILD_OUT_OF_SCOPE, 'child not found');
  }
  await audit(db, ctx, { action: AuditAction.CHILD_SWITCH, result: 'ok', target: { childId: input.childId } });
  // 令牌无需重签：allowedChildIds 每次请求由 claim 携带、服务端以 parentChild 为准核对
  return { childId: input.childId, allowedChildIds: childIdScope };
}
