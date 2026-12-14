/**
 * 兑换事务集成用例：ledger(-cost) + redeems + 库存 三件事同生共死；按 ledgerId 精确撤销。
 * 跑法：node --experimental-strip-types --test tests/integration/*.spec.ts
 * 说明：内存 DbAdapter 的 runTransaction 是直通实现（无回滚），因此这里验证
 *      「校验失败在写之前」「成功写集合齐全」「撤销精确对冲」；真实原子性需云环境验收。
 */
import { test } from 'node:test';
import type { DbAdapter } from '../../server/functions/_lib/repo.ts';

process.env.JWT_SECRET ??= 'test-only-secret-do-not-use-in-prod';
const H = await import('./helpers.ts');
const redeem = await import('../../server/functions/redeem/service.ts');

const db: DbAdapter = H.createMemoryDb(H.seedBase());
const teacher = H.teacherCtx();

const rowsOf = async (name: string, childId?: string) => (await db.collection(name)
  .where(childId ? { orgId: 'org_A', childId } : { orgId: 'org_A' }).get()).data;

test('兑换：服务端重算 cost，写扣款流水 + 兑换记录 + 扣库存', async () => {
  // 客户端伪造 costSmall=1 也必须按服务端重算的 10 扣
  const r = await redeem.redeem(db, teacher, {
    childId: 'child_a', giftId: 'g_sticker', idempotencyKey: 'key_redeem_1',
    costSmall: 1, // 客户端伪造值：service 根本不读取，仍按服务端重算的 10 扣
  } as never);
  H.assert.strictEqual(r.cost, 10);
  H.assert.strictEqual(r.status, 'pending', '大班 instantRedeem=false，兑换走预约制');

  const ledgerRows = await rowsOf('ledger', 'child_a');
  const debit = ledgerRows.find((x) => (x as { id: string }).id === r.ledgerId);
  H.assert.ok(debit);
  H.assert.strictEqual((debit as { delta: number }).delta, -10);
  const rec = (await rowsOf('redeems', 'child_a'))[0] as { ledgerId: string; costSmall: number; void: boolean };
  H.assert.strictEqual(rec.ledgerId, r.ledgerId, 'redeems 必须精确挂 ledgerId');
  H.assert.strictEqual(rec.costSmall, 10);
  const gift = (await rowsOf('gifts'))[0] as { stock: number };
  H.assert.strictEqual(gift.stock, 1, '库存扣 1');
});

test('同键重放不产生第二笔扣款，库存不重复扣', async () => {
  const before = (await rowsOf('ledger', 'child_a')).length;
  const again = await redeem.redeem(db, teacher, {
    childId: 'child_a', giftId: 'g_sticker', idempotencyKey: 'key_redeem_1',
  });
  H.assert.strictEqual(again.cost, 10);
  H.assert.strictEqual((await rowsOf('ledger', 'child_a')).length, before);
  H.assert.strictEqual((await rowsOf('gifts'))[0]!.stock, 1);
});

test('撤销兑换：按 ledgerId 精确 void 两笔并还原库存', async () => {
  const rec = (await rowsOf('redeems', 'child_a'))[0] as { id: string; ledgerId: string; void: boolean };
  await redeem.voidRedeem(db, teacher, rec.id);
  const after = (await rowsOf('redeems', 'child_a'))[0] as { void: boolean };
  const led = (await rowsOf('ledger', 'child_a')).find((x) => (x as { id: string }).id === rec.ledgerId) as { void: boolean };
  H.assert.strictEqual(after.void, true);
  H.assert.strictEqual(led.void, true, '只 void 挂 ledgerId 的那一笔');
  H.assert.strictEqual((await rowsOf('gifts'))[0]!.stock, 2, '库存还原');
  await H.expectCode(async () => redeem.voidRedeem(db, teacher, rec.id), H.Code.ALREADY_VOIDED);
});

test('余额不足 / 越界孩子在写之前拒绝，不产生脏流水', async () => {
  const beforeLedger = (await rowsOf('ledger')).length;
  const beforeRedeem = (await rowsOf('redeems')).length;
  await H.expectCode(
    async () => redeem.redeem(db, teacher, { childId: 'child_c', giftId: 'g_sticker', idempotencyKey: 'key_poor' }),
    H.Code.INSUFFICIENT_BALANCE,
  );
  await H.expectCode(
    async () => redeem.redeem(db, teacher, { childId: 'child_b', giftId: 'g_sticker', idempotencyKey: 'key_cross' }),
    H.Code.NOT_FOUND,
  );
  H.assert.strictEqual((await rowsOf('ledger')).length, beforeLedger);
  H.assert.strictEqual((await rowsOf('redeems')).length, beforeRedeem);
});
