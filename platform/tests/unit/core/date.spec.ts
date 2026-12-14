/** 时间工具边界单测（原样抽取 store.js 后的边界修复）。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clone, dateAdd, dateKey, daysBetween, iso, nowTime, pad, today, uid, weekKey,
} from '../../../packages/core/src/date.ts';

const D = new Date(2026, 11, 10, 8, 5, 30); // 本地时间 2026-12-10 08:05:30

test('pad：两位补零、负数保留符号、超两位不截断', () => {
  assert.equal(pad(0), '00');
  assert.equal(pad(5), '05');
  assert.equal(pad(10), '10');
  assert.equal(pad(123), '123');
  assert.equal(pad(-1), '-01');
  assert.throws(() => pad(Number.NaN), RangeError);
});

test('today/nowTime/iso 口径：日历日与时分用本地，ISO 用 UTC', () => {
  assert.equal(today(D), '2026-12-10');
  assert.equal(nowTime(D), '08:05');
  assert.equal(iso(D), D.toISOString());
  assert.match(iso(new Date('2026-12-10T00:00:00.000Z')), /Z$/);
});

test('dateAdd 跨月、daysBetween 跨月、weekKey 取周一', () => {
  assert.equal(today(dateAdd(1, new Date(2026, 11, 31))), '2027-01-01');
  assert.equal(today(dateAdd(-1, new Date(2026, 0, 1))), '2025-12-31');
  assert.equal(daysBetween('2026-12-30', '2027-01-02'), 3);
  assert.equal(weekKey('2026-12-13'), '2026-12-07'); // 周日归属上一周
  assert.equal(weekKey('2026-12-14'), '2026-12-14'); // 周一即本周起点
  assert.equal(weekKey('2026-12-10T09:00:00.000Z'), '2026-12-07');
});

test('非法日期大声失败，不接受 2026-02-30', () => {
  assert.throws(() => dateKey('2026-02-30'), RangeError);
  assert.throws(() => dateKey('2026/12/10'), RangeError);
  assert.throws(() => today(new Date('bad')), RangeError);
  assert.throws(() => dateAdd(Number.NaN), RangeError);
  assert.throws(() => daysBetween('bad', '2026-12-10'), RangeError);
});

test('clone 深拷贝且拒绝不可序列化值', () => {
  const src = { a: [1, { b: 2 }] };
  const out = clone(src);
  out.a[1]!.b = 9;
  assert.equal(src.a[1].b, 2);
  assert.throws(() => clone(undefined), TypeError);
  assert.throws(() => clone(1n), TypeError);
});

test('uid 可注入时钟与随机数，格式稳定且不预测', () => {
  assert.equal(uid('l', { now: 0, random: 0 }), 'l_000000');
  assert.match(uid('idem'), /^idem_[0-9a-z]+$/);
  assert.throws(() => uid('x', { random: 1 }), RangeError);
});
