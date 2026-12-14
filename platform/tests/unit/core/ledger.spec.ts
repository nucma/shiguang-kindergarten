/**
 * 账本不变量单测：余额=流水汇总、撤销回退、分龄投影、兑换成本。
 * 跑法：cd platform && node --experimental-strip-types --test tests/unit/core/*.spec.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Gift, Ledger } from '../../../packages/core/src/types.ts';
import {
  balance, bigOf, costSmall, ledgerOf, overDailyLimit, progressToNext, smallLeft, tagStat, todayCount,
} from '../../../packages/core/src/ledger.ts';
import { GRADE_RULES } from '../../../packages/core/src/rules.ts';

const CHILD = 'ch_1';
function entry(id: string, delta: number, extra: Partial<Ledger> = {}): Ledger {
  return {
    id, orgId: 'org_1', classId: 'cls_1', childId: CHILD, delta,
    reason: '测试', tags: [], batchId: '', operatorId: 't1', onBehalfOfClassId: null,
    notifiedAt: null, at: '2026-12-10T08:00:00.000Z', settleDate: '2026-12-10',
    void: false, voidAt: '', voidBy: '', ...extra,
  };
}

test('余额恒等于未撤销流水之和；void 行不参与投影', () => {
  const rows = [entry('l1', 2), entry('l2', 3), entry('l3', -1), entry('l4', 5, { void: true })];
  assert.equal(balance(rows, CHILD), 4);
  assert.equal(balance(rows, 'other'), 0);
  assert.equal(ledgerOf(rows, CHILD).length, 3);
  assert.equal(balance([], CHILD), 0);
});

test('撤销回退：软撤一笔后余额精确回退，恢复后原值回归', () => {
  const rows = [entry('l1', 4), entry('l2', 6)];
  assert.equal(balance(rows, CHILD), 10);
  rows[1]!.void = true;
  rows[1]!.voidAt = '2026-12-10T09:00:00.000Z';
  assert.equal(balance(rows, CHILD), 4, '软撤后余额只回退该笔 delta');
  rows[1]!.void = false;
  assert.equal(balance(rows, CHILD), 10);
  assert.equal(rows.length, 2, '撤销绝不物理删除流水');
});

test('大红花/进度由余额现算，不落库缓存', () => {
  const rows = [entry('l1', 11), entry('l2', -1)];
  assert.equal(balance(rows, CHILD), 10);
  assert.equal(bigOf(rows, CHILD, 3), 3);
  assert.equal(smallLeft(rows, CHILD, 3), 1);
  assert.deepEqual(progressToNext(rows, CHILD, 5), {
    have: 0, need: 5, ratio: 5, big: 2, pct: 0,
  });
});

test('日上限只统计当天正数加分；兑换扣款不计入', () => {
  const rows = [
    entry('l1', 4, { at: '2026-12-10T01:00:00.000Z' }),
    entry('l2', -3, { at: '2026-12-10T02:00:00.000Z' }),
    entry('l3', 2, { at: '2026-12-09T01:00:00.000Z' }),
  ];
  assert.equal(todayCount(rows, CHILD, '2026-12-10'), 4);
  assert.equal(overDailyLimit(rows, CHILD, GRADE_RULES.tuo, '2026-12-10'), false);
  assert.equal(overDailyLimit(rows, CHILD, GRADE_RULES.big, '2026-12-10'), false);
  assert.deepEqual(tagStat([entry('l4', 2, { tags: ['self', 'brave'] })], CHILD), { self: 2, brave: 2 });
});

test('兑换成本服务端权威重算：按合成比 + 荣誉折扣', () => {
  const gift: Gift = {
    id: 'g_badge', orgId: 'org_1', name: '徽章', icon: 'badge', type: 'honor',
    costBig: 4, stock: 1, weeklyLimit: 0, fulfill: 'now', grades: [],
  };
  assert.equal(costSmall(gift, 'tuo'), 6);  // round(4*0.5)=2，×3
  assert.equal(costSmall(gift, 'small'), 10); // round(4*0.6)=2，×5
  assert.equal(costSmall(gift, 'mid'), 24);  // round(4*0.8)=3，×8
  assert.equal(costSmall(gift, 'big'), 40);  // 大班全额，×10
});
