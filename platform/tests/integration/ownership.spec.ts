/**
 * 归属越权集成用例：A 园 token 读 B 园、口令令牌读他人孩子、教师跨班读写、园长普通加分。
 * 跑法：cd platform && JWT_SECRET=test-only-secret node --experimental-strip-types --test tests/integration/*.spec.ts
 */
import { test } from 'node:test';
import type { DbAdapter } from '../../server/functions/_lib/repo.ts';

process.env.JWT_SECRET ??= 'test-only-secret-do-not-use-in-prod';
const H = await import('./helpers.ts');
const { scoped } = await import('../../server/functions/_lib/repo.ts');
const { requireChildInScope, requireClassInScope } = await import('../../server/functions/_lib/authz.ts');
const ledger = await import('../../server/functions/ledger/service.ts');

const db: DbAdapter = H.createMemoryDb(H.seedBase());

const teacher = H.teacherCtx();       // org_A / cls_a
const pin = H.pinCtx();               // pin:readonly / child_a
const principal = H.ctxOf(H.makeToken({ orgId: 'org_A', role: 'principal', sub: 'u_principal' }));

test('A 园 token 按 id 读 B 园流水 → 查不到（归属写进查询）', async () => {
  const rows = await scoped(db, teacher, 'ledger', { id: 'l_foreign' }).get();
  H.assert.strictEqual(rows.data.length, 0);
  const all = await scoped(db, teacher, 'ledger', {}).get();
  H.assert(all.data.every((r) => (r as { orgId: string }).orgId === 'org_A'));
});

test('口令令牌读他人孩子 → CHILD_OUT_OF_SCOPE(404)，repo 层也收口', async () => {
  await H.expectCode(async () => { requireChildInScope(pin, 'child_b'); }, H.Code.CHILD_OUT_OF_SCOPE);
  const rows = await scoped(db, pin, 'ledger', {}).get();
  H.assert(rows.data.every((r) => (r as { childId: string }).childId === 'child_a'));
  await H.expectCode(
    async () => ledger.projectBalance(db, pin, 'child_b', 5),
    H.Code.CHILD_OUT_OF_SCOPE,
  );
});

test('教师跨班加分与跨班撤销 → 403 / 404，不留流水', async () => {
  await H.expectCode(async () => { requireClassInScope(teacher, 'cls_b'); }, H.Code.FORBIDDEN_CROSS_CLASS);
  await H.expectCode(
    async () => ledger.addPoints(db, teacher, {
      childId: 'child_b', classId: 'cls_b', delta: 1, reason: '跨班',
    }),
    H.Code.FORBIDDEN_CROSS_CLASS,
  );
  await H.expectCode(
    async () => ledger.voidEntry(db, teacher, 'l_foreign', '跨园撤销'),
    H.Code.NOT_FOUND,
  );
  const rows = await db.collection('ledger').where({ orgId: 'org_A', childId: 'child_b' }).get();
  H.assert.strictEqual(rows.data.length, 0);
});

test('园长走普通加分端点 → FORBIDDEN_ROLE（D1 代加才归园长）', async () => {
  await H.expectCode(
    async () => ledger.addPoints(db, principal, {
      childId: 'child_a', classId: 'cls_a', delta: 1, reason: '普通加分',
    }),
    H.Code.FORBIDDEN_ROLE,
  );
});

test('余额投影经 scoped 注入班级：本班可读，他班不泄露', async () => {
  const own = await ledger.projectBalance(db, teacher, 'child_a', 10);
  H.assert.strictEqual(own.small, 12);
  H.assert.strictEqual(own.big, 1);
  const foreign = await ledger.projectBalance(db, teacher, 'child_b', 10);
  H.assert.strictEqual(foreign.small, 0, '教师不得从余额接口探测他班孩子');
});
