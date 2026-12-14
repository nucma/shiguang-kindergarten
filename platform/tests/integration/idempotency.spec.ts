/**
 * 幂等重放集成用例：同键只产生一笔流水；唯一索引 23505 解释为并发重放；
 * 非冲突类 DB 错误原样上抛；失败释放后可重试。
 */
import { test } from 'node:test';
import type { DbAdapter, Collection } from '../../server/functions/_lib/repo.ts';

process.env.JWT_SECRET ??= 'test-only-secret-do-not-use-in-prod';
const H = await import('./helpers.ts');
const idem = await import('../../server/functions/_lib/idempotency.ts');
const ledger = await import('../../server/functions/ledger/service.ts');
const redeem = await import('../../server/functions/redeem/service.ts');

const db: DbAdapter = H.createMemoryDb(H.seedBase());
const teacher = H.teacherCtx();

/** 让 idempotencyKeys.add 先写入内存再抛指定错误，模拟并发唯一约束冲突。 */
function withClaimFailure(inner: DbAdapter, error: Error): DbAdapter {
  const self: DbAdapter = {
    ...inner,
    collection(name: string): Collection {
      const col = inner.collection(name);
      if (name !== 'idempotencyKeys') return col;
      return {
        ...col,
        async add(data) {
          await inner.collection('idempotencyKeys').add(data);
          throw error;
        },
      };
    },
  };
  return self;
}

test('加分同键重放：只追加一条流水，回放同一结果', async () => {
  const input = { childId: 'child_a', classId: 'cls_a', delta: 1, reason: '幂等', idempotencyKey: 'key_add_1' };
  const first = await ledger.addPoints(db, teacher, input);
  const again = await ledger.addPoints(db, teacher, input);
  H.assert.strictEqual(first.replayed, false);
  H.assert.strictEqual(again.replayed, true);
  H.assert.strictEqual(again.entry.id, first.entry.id);
  const rows = await db.collection('ledger').where({ orgId: 'org_A', idempotencyKey: 'key_add_1' }).get();
  H.assert.strictEqual(rows.data.length, 1, '重放不得产生第二笔流水');
});

test('PostgreSQL 23505 / Mongo E11000 判为并发重放，不重复扣款', async () => {
  H.assert.strictEqual(idem.isDuplicateKeyError({ code: 23505 }), true);
  H.assert.strictEqual(idem.isDuplicateKeyError({ code: 'E11000' }), true);
  H.assert.strictEqual(idem.isDuplicateKeyError(new Error('duplicate key value violates unique constraint')), true);
  H.assert.strictEqual(idem.isDuplicateKeyError(new Error('db timeout')), false);

  const dup = Object.assign(new Error('duplicate key value violates unique constraint'), { code: 23505 });
  const dbDup = withClaimFailure(H.createMemoryDb(H.seedBase()), dup);
  const claim = await idem.claim(dbDup, teacher, 'key_race', 'add');
  H.assert.strictEqual(claim.first, false, '唯一键冲突应回放既有结果');
});

test('非冲突类 DB 故障原样上抛，不伪装成幂等命中', async () => {
  const timeout = new Error('db timeout');
  const dbTimeout = withClaimFailure(H.createMemoryDb(H.seedBase()), timeout);
  await H.assert.rejects(
    () => idem.claim(dbTimeout, teacher, 'key_timeout', 'add'),
    (e: unknown) => e === timeout,
    'DB 超时必须上抛，不能静默跳过写操作',
  );
});

test('业务失败释放幂等键，修正后可同键重试', async () => {
  const input = { childId: 'child_c', giftId: 'g_sticker', idempotencyKey: 'key_fail' };
  await H.expectCode(
    async () => redeem.redeem(db, teacher, input),
    H.Code.INSUFFICIENT_BALANCE,
  );
  const rec = (await db.collection('idempotencyKeys')
    .where({ orgId: 'org_A', key: 'redeem:key_fail' }).get()).data[0];
  H.assert.strictEqual((rec as { status: string }).status, 'released');

  await db.collection('ledger').add({
    orgId: 'org_A', classId: 'cls_a', childId: 'child_c', delta: 12,
    reason: '补足', tags: [], operatorId: 'u_teacher', void: false, at: new Date().toISOString(),
  });
  const result = await redeem.redeem(db, teacher, input);
  H.assert.strictEqual(result.cost, 10);
  const done = (await db.collection('idempotencyKeys')
    .where({ orgId: 'org_A', key: 'redeem:key_fail' }).get()).data[0];
  H.assert.strictEqual((done as { status: string }).status, 'done');
});
