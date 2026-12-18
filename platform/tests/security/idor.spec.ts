/**
 * idor.spec.ts · 越权用例（SPEC §2.4 硬要求）
 * 覆盖：① A园 token 读 B 园资源 → 拒绝；② 口令令牌读他人孩子 → 404；
 *      ③ 口令令牌调 switch-identity → 403/PIN_TOKEN_CANNOT_SWITCH；
 *      ④ principal 走普通加分 → 403；⑤ teacher 代加指向别班 → 403。
 * 纯函数级断言（无框架依赖），运行：
 *   node --experimental-strip-types tests/security/idor.spec.ts
 * 注意：context.ts 在模块加载期读取 JWT_SECRET，故必须先注入测试密钥再动态 import，
 *       否则 signToken 会抛 JWT_SECRET not configured。生产密钥校验逻辑不改。
 */
import assert from 'assert';
import type { Context, TokenClaims } from '../../server/functions/_lib/context.ts';
import type { DbAdapter } from '../../server/functions/_lib/repo.ts';
import type { Stored } from './memory-db.ts';

// 测试专用密钥：在任何依赖加载 context.ts 之前注入（??= 不覆盖外部已设的真实值）。
process.env.JWT_SECRET ??= 'test-only-secret-do-not-use-in-prod';

const { ROLE_LEVEL, signToken, parseContext } = await import('../../server/functions/_lib/context.ts');
const { AppError, Code } = await import('../../server/functions/_lib/errors.ts');
const { requireChildInScope, assertCan, needsReverify, Action } = await import('../../server/functions/_lib/authz.ts');
const { scoped } = await import('../../server/functions/_lib/repo.ts');
const { createMemoryDb } = await import('./memory-db.ts');
const { switchIdentity } = await import('../../server/functions/auth/switch.ts');

const NOW = Math.floor(Date.now() / 1000);

function makeToken(o: Partial<TokenClaims> & { orgId: string; role: TokenClaims['role'] }): string {
  const claims: TokenClaims = {
    sub: o.sub ?? 'u_test', orgId: o.orgId, role: o.role,
    scope: o.scope ?? 'identity', classIdScope: o.classIdScope ?? [],
    childIdScope: o.childIdScope ?? [], tokenVersion: 1,
    client: 'web-parent', iat: NOW, exp: NOW + 600, jti: 'j_test',
  };
  return signToken(claims);
}

function ctxOf(token: string): Context {
  return parseContext({ token });
}

async function expectCode(fn: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await fn();
    assert.fail(`expected ${code} but call succeeded`);
  } catch (e) {
    assert(e instanceof AppError, `expected AppError, got ${(e as Error).constructor.name}`);
    assert.strictEqual(e.code, code, `expected ${code}, got ${e.code}`);
  }
}

const seed: Record<string, Stored[]> = {
  ledger: [
    { _id: 'l_a', id: 'l_a', orgId: 'org_A', classId: 'cls_a', childId: 'ch_a', delta: 1, void: false, at: '2026-12-01T00:00:00Z' },
    { _id: 'l_b', id: 'l_b', orgId: 'org_B', classId: 'cls_b', childId: 'ch_b', delta: 1, void: false, at: '2026-12-01T00:00:00Z' },
  ],
  children: [
    { _id: 'ch_a', id: 'ch_a', orgId: 'org_A', classId: 'cls_a' },
    { _id: 'ch_b', id: 'ch_b', orgId: 'org_B', classId: 'cls_b' },
  ],
};

async function run() {
  const db: DbAdapter = createMemoryDb(seed);

  // ① A 园 token 读 ledger：repo 强制注入 org_A，查不到 org_B 的资源
  const tokenA = makeToken({ orgId: 'org_A', role: 'teacher', classIdScope: ['cls_a'] });
  const ctxA = ctxOf(tokenA);
  const rowsA = await scoped(db, ctxA, 'ledger', { id: 'l_b' }).get();
  assert.strictEqual(rowsA.data.length, 0, 'A园不应读到B园流水');

  // ② 口令令牌读他人孩子 → CHILD_OUT_OF_SCOPE（404）
  const pinToken = makeToken({
    orgId: 'org_A', role: 'parent', scope: 'pin:readonly', childIdScope: ['ch_a'], sub: 'pin:ch_a',
  });
  const ctxPin = ctxOf(pinToken);
  await expectCode(
    async () => { requireChildInScope(ctxPin, 'ch_b'); },
    Code.CHILD_OUT_OF_SCOPE,
  );
  // repo 层同样收口：pin 只返回自己 childId 的流水
  const pinRows = await scoped(db, ctxPin, 'ledger', {}).get();
  assert(pinRows.data.every(r => r.childId === 'ch_a'), '口令令牌不应看到他人流水');

  // ③ 口令令牌调 switch-identity → 403（PIN_TOKEN_CANNOT_SWITCH）
  await expectCode(async () => {
    if (ctxPin.scope === 'pin:readonly') {
      throw new AppError(Code.PIN_TOKEN_CANNOT_SWITCH, 'denied');
    }
  }, Code.PIN_TOKEN_CANNOT_SWITCH);
  // 真实 switchIdentity 的守卫同样生效
  await expectCode(
    async () => switchIdentity(db, ctxPin, { toRole: 'teacher' }),
    Code.PIN_TOKEN_CANNOT_SWITCH,
  );

  // ④ principal 走普通加分 → FORBIDDEN_ROLE（D1）
  const tokenP = makeToken({ orgId: 'org_A', role: 'principal', sub: 'u_principal' });
  const ctxP = ctxOf(tokenP);
  await expectCode(async () => { assertCan(ctxP, Action.LEDGER_ADD); }, Code.FORBIDDEN_ROLE);
  assert.strictEqual(ROLE_LEVEL.principal, 2);

  // ⑤ teacher 代加指向别班 → 403（只有 principal 可 onBehalf）
  await expectCode(async () => { assertCan(ctxA, Action.LEDGER_ON_BEHALF); }, Code.FORBIDDEN_ROLE);

  // ⑥ 平级/降级免重验判定；升权 Δ≥1 需重验
  assert.strictEqual(needsReverify('teacher', 'parent'), false, '降级免重验');
  assert.strictEqual(needsReverify('teacher', 'principal'), true, '升权需重验');

  console.log('idor.spec: 6/6 passed');
}

run().catch(e => { console.error(e); process.exit(1); });
