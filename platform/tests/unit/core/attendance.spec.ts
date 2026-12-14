/** 签到自动结算纯计算：分龄换算、日上限、已结算去重、周末跳过。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord } from '../../../packages/core/src/types.ts';
import { consecutiveOk, settleAttendanceRewards, summarizeRewards, weekAllPresent } from '../../../packages/core/src/attendance.ts';
import { GRADE_RULES } from '../../../packages/core/src/rules.ts';

const FRI = '2026-12-11';
const DAYS = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'];

function att(childId: string, date: string, status: 'ok' | 'late' | 'leave' = 'ok', at = '07:50'): AttendanceRecord {
  return {
    id: `${childId}_${date}`, orgId: 'org_1', classId: 'cls_1', childId, date, status, at,
    method: 'manual', photoKey: '', temp: '', throat: '', hand: '', note: '',
  };
}

const attendance: AttendanceRecord[] = [
  ...DAYS.flatMap((d) => [att('a', d), att('b', d)]),
  att('c', FRI),                         // 非活跃孩子
  att('d', FRI, 'ok', '08:30'),          // 迟到于早到线、仅一天
];

test('应发奖励列表：早到 + 连续到园 + 周五全勤，按结算键去重', () => {
  const settled = { 'b:early': 1, 'b:s5': 1, 'b:week': 1 };
  const rewards = settleAttendanceRewards({
    attendance, children: [{ id: 'a' }, { id: 'b' }, { id: 'c', active: false }, { id: 'd' }],
    config: { earlyBefore: '08:00', earlyPoints: 1, weekBonus: 3, streak: { 5: 2, 10: 5 } },
    settled, date: FRI,
  });
  assert.deepEqual(rewards.map((r) => [r.childId, r.kind, r.delta, r.settleKey]), [
    ['a', 'early', 1, 'a:early'],
    ['a', 'streak', 2, 'a:s5'],
    ['a', 'week', 3, 'a:week'],
  ]);
  assert.deepEqual(settled, { 'b:early': 1, 'b:s5': 1, 'b:week': 1 }, '不修改已结算标记');
});

test('连续到园跳过周末；全勤缺一天即否', () => {
  assert.equal(consecutiveOk(attendance, 'a', FRI), 5);
  assert.equal(consecutiveOk([att('x', '2026-12-11'), att('x', '2026-12-14')], 'x', '2026-12-14'), 2);
  assert.equal(weekAllPresent(attendance, 'd', FRI), false);
  assert.equal(weekAllPresent(attendance, 'a', FRI), true);
});

test('分龄换算：托/小/中/大 = 3/5/8/10 合 1，日上限 10/8/6/5', () => {
  const six = settleAttendanceRewards({
    attendance, children: [{ id: 'a' }],
    config: { earlyBefore: '08:00', earlyPoints: 1, weekBonus: 3, streak: { 5: 2 } },
    date: FRI,
  });
  assert.equal(six.reduce((s, r) => s + r.delta, 0), 6);
  const expected = [
    { ratio: 3, big: 2, rest: 0, limit: 10 },
    { ratio: 5, big: 1, rest: 1, limit: 8 },
    { ratio: 8, big: 0, rest: 6, limit: 6 },
    { ratio: 10, big: 0, rest: 6, limit: 5 },
  ];
  (['tuo', 'small', 'mid', 'big'] as const).forEach((grade, i) => {
    const s = summarizeRewards(six, grade);
    assert.deepEqual([s.ratio, s.big, s.rest, s.dailyLimit], [
      expected[i].ratio, expected[i].big, expected[i].rest, expected[i].limit,
    ], `${grade} 换算与日上限`);
  });
  assert.equal(GRADE_RULES.big.mergeRatio, 10);
  assert.equal(GRADE_RULES.tuo.dailyLimit, 10);
});

test('超日上限只标记提醒，不拦截奖励', () => {
  const ten = settleAttendanceRewards({
    attendance, children: [{ id: 'a' }],
    config: { earlyBefore: '08:00', earlyPoints: 5, weekBonus: 3, streak: { 5: 2 } },
    date: FRI,
  });
  assert.equal(summarizeRewards(ten, 'tuo').overDailyLimit, false, '10 不超过托班 10');
  assert.equal(summarizeRewards(ten, 'big').overDailyLimit, true, '10 超过大班 5');
});

test('请假与非周五不触发奖励；已结算全部跳过', () => {
  const leave = settleAttendanceRewards({
    attendance: [att('a', FRI, 'leave')], children: [{ id: 'a' }], date: FRI,
  });
  assert.deepEqual(leave, []);
  const thursday = settleAttendanceRewards({
    attendance: [att('a', '2026-12-10', 'ok', '07:40')], children: [{ id: 'a' }], date: '2026-12-10',
  });
  assert.deepEqual(thursday.map((r) => r.kind), ['early']);
});
