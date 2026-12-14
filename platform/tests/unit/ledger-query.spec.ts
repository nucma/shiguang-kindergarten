/**
 * ledger-query.spec.ts · 账本流水查询端点单测（service.validate 层，零依赖）
 * 覆盖：本班查询 / 跨班拒绝 / 家长绑定收口 / since / limit 上限 /
 *       void 行照常返回 / 归属入参拒绝 / 跨园隔离。
 * 跑法：node --experimental-strip-types --test tests/unit/ledger-query.spec.ts
 * 说明：context.ts 在模块加载期读 JWT_SECRET，须先注入测试密钥再动态 import。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TokenClaims } from '../../server/functions/_lib/context.ts';
import type { Stored } from '../security/memory-db.ts';

process.env.JWT_SECRET ??= 'test-only-secret-do-not-use-in-prod';

const { signToken, parseContext } = await import('../../server/functions/_lib/context.ts');
const { AppError, Code } = await import('../../server/functions/_lib/errors.ts');
const { createMemoryDb } = await import('../security/memory-db.ts');
const { queryEntries } = await import('../../server/functions/ledger/service.ts');
const { validateLedgerQueryInput } = await import('../../server/functions/_lib/validate.ts');

const NOW = Math.floor(Date.now() / 1000);

function ctxOf(o: { role: TokenClaims['role']; orgId: string; classIdScope?: string[]; childIdScope?: string[]; scope?: TokenClaims['scope']; sub?: string }) {
  const claims: TokenClaims = {
    sub: o.sub ?? `u_${o.role}`, orgId: o.orgId, role: o.role, scope: o.scope ?? 'identity',
    classIdScope: o.classIdScope ?? [], childIdScope: o.childIdScope ?? [],
    tokenVersion: 1, client: 'desktop', iat: NOW, exp: NOW + 600, jti: 'j_ledger_query',
  };
  return parseContext({ token: signToken(claims) });
}

function entry(id: string, extra: Partial<Stored> = {}): Stored {
  return {
    _id: id, id, orgId: 'org_A', classId: 'cls_a', childId: 'child_a',
    delta: 1, reason: '加分', tags: [], operatorId: 'u_teacher', void: false,
    at: '2026-12-01T00:00:00.000Z', ...extra,
  };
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

function expectInvalid(raw: unknown): void {
  assert.throws(
    () => validateLedgerQueryInput(raw),
    (e: unknown) => e instanceof AppError && e.code === Code.INVALID_ARGUMENT,
  );
}

const teacherCtx = () => ctxOf({ role: 'teacher', orgId: 'org_A', classIdScope: ['cls_a'] });

test('① 教师本班能查到流水：仅本班/org，按 at 倒序', async () => {
  const db = createMemoryDb({
    ledger: [
      entry('l_old', { at: '2026-12-01T00:00:00.000Z' }),
      entry('l_new', { at: '2026-12-03T00:00:00.000Z' }),
      entry('l_foreign', { orgId: 'org_B', classId: 'cls_b', childId: 'child_b', at: '2026-12-04T00:00:00.000Z' }),
    ],
  });
  const { rows } = await queryEntries(db, teacherCtx(), {});
  assert.deepEqual(rows.map((r) => r.id), ['l_new', 'l_old']);
  assert.ok(rows.every((r) => r.orgId === 'org_A' && r.classId === 'cls_a'), '不得跨 org/班级');
});

test('② 教师跨班传 classId → FORBIDDEN_CROSS_CLASS，不返回空数组掩盖越权', async () => {
  const db = createMemoryDb({ ledger: [entry('l_a')] });
  await expectCode(() => queryEntries(db, teacherCtx(), { classId: 'cls_b' }), Code.FORBIDDEN_CROSS_CLASS);
  assert.strictEqual((await queryEntries(db, teacherCtx(), {})).rows.length, 1, '合法查询不受影响');
});

test('③ 家长只查到绑定孩子；传他人 childId → CHILD_OUT_OF_SCOPE', async () => {
  const db = createMemoryDb({
    ledger: [
      entry('l_a1', { childId: 'child_a' }),
      entry('l_c1', { childId: 'child_c' }),
      entry('l_b1', { childId: 'child_b', orgId: 'org_B', classId: 'cls_b' }),
    ],
  });
  const parent = ctxOf({ role: 'parent', orgId: 'org_A', sub: 'u_parent', childIdScope: ['child_a'] });
  const { rows } = await queryEntries(db, parent, {});
  assert.deepEqual(rows.map((r) => r.id), ['l_a1'], 'scoped 必须注入 childId 绑定集');
  await expectCode(() => queryEntries(db, parent, { childId: 'child_c' }), Code.CHILD_OUT_OF_SCOPE);
});

test('④ since 过滤（ISO 8601，含无毫秒的 Z 串）且非法 since 被拒', async () => {
  const db = createMemoryDb({
    ledger: [entry('l_before', { at: '2026-12-01T00:00:00.000Z' }), entry('l_after', { at: '2026-12-03T00:00:00.000Z' })],
  });
  const { rows } = await queryEntries(db, teacherCtx(), { since: '2026-12-02T00:00:00Z' });
  assert.deepEqual(rows.map((r) => r.id), ['l_after']);
  expectInvalid({ since: 'not-a-date' });
  expectInvalid({ since: '2026-13-99T00:00:00Z' });
});

test('⑤ limit 默认 20 / 上限 100；非法整数在入口拒绝', async () => {
  const many = Array.from({ length: 105 }, (_, i) =>
    entry(`l_${i}`, { at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() }));
  const db = createMemoryDb({ ledger: many });
  assert.strictEqual((await queryEntries(db, teacherCtx(), {})).rows.length, 20);
  assert.strictEqual((await queryEntries(db, teacherCtx(), { limit: 2 })).rows.length, 2);
  assert.strictEqual((await queryEntries(db, teacherCtx(), { limit: 1000 })).rows.length, 100, '上限钳制到 100');
  expectInvalid({ limit: 1.5 });
  expectInvalid({ limit: '10' });
  expectInvalid({ limit: 0 });
});

test('⑥ void 行照常返回（前端自行汇总，不在服务端剔除）', async () => {
  const db = createMemoryDb({
    ledger: [
      entry('l_void', { void: true, voidAt: '2026-12-02T00:00:00.000Z', voidBy: 'u_teacher' }),
      entry('l_ok'),
    ],
  });
  const { rows } = await queryEntries(db, teacherCtx(), {});
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.some((r) => r.id === 'l_void' && r.void === true && r.voidBy === 'u_teacher'));
});

test('⑦ 归属入参被拒：orgId / ownerId / role 不接受', () => {
  for (const raw of [{ orgId: 'org_A' }, { ownerId: 'u_other' }, { role: 'principal' }]) {
    expectInvalid(raw);
  }
  assert.deepEqual(validateLedgerQueryInput({}), {});
  expectInvalid({ childId: '   ' });
  expectInvalid({ classId: 42 });
});

test('⑧ 园所隔离：principal 跨园 classId 仍查不到（orgId 由 scoped 强制注入）', async () => {
  const db = createMemoryDb({
    ledger: [entry('l_a'), entry('l_b', { orgId: 'org_B', classId: 'cls_b', childId: 'child_b' })],
  });
  const principal = ctxOf({ role: 'principal', orgId: 'org_A', sub: 'u_principal' });
  const { rows } = await queryEntries(db, principal, { classId: 'cls_b' });
  assert.deepEqual(rows, [], 'orgId 恒注入，跨园不泄露');
});
