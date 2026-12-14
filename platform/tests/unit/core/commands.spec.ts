/**
 * 命令构造单测：幂等键必带、纯函数不改入参、服务端重算（载荷无派生值）、撤销零自动重试。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAddOnBehalf, buildAddPoints, buildRedeem, buildVoidLedger, buildVoidRedeem,
  commandInput, isWriteCommand,
} from '../../../packages/core/src/commands.ts';

const BASE = { orgId: 'org_1', operatorId: 'u_teacher', at: '2026-12-10T01:02:03.000Z' };

test('加分命令含幂等键与 UTC 时间，同键重放得到完全相同对象', () => {
  const a = buildAddPoints({ ...BASE, childId: 'ch_1', classId: 'cls_1', delta: 2, reason: '自己吃饭', tags: ['self'] });
  const b = buildAddPoints({ ...BASE, childId: 'ch_1', classId: 'cls_1', delta: 2, reason: '自己吃饭', tags: ['self'], idempotencyKey: a.idempotencyKey });
  assert.deepEqual(a, b);
  assert.match(a.idempotencyKey, /^idem_/);
  assert.equal(a.at, '2026-12-10T01:02:03.000Z');
  assert.equal(a.kind, 'addPoints');
  assert.equal(a.payload.delta, 2);
  assert.ok(!('balance' in a.payload), '命令不得携带客户端算出的余额');
});

test('构造是纯函数：不修改入参数组，自动生成的幂等键不重复', () => {
  const tags = ['self'];
  const a = buildAddPoints({ ...BASE, childId: 'ch_1', classId: 'cls_1', delta: 1, reason: 'x', tags });
  const b = buildAddPoints({ ...BASE, childId: 'ch_1', classId: 'cls_1', delta: 1, reason: 'x', tags });
  assert.deepEqual(tags, ['self']);
  assert.notEqual(a.idempotencyKey, b.idempotencyKey);
  a.payload.tags.push('brave');
  assert.deepEqual(tags, ['self'], '命令内部持有副本');
});

test('兑换命令不含成本字段，只带意图', () => {
  const cmd = buildRedeem({ ...BASE, childId: 'ch_1', giftId: 'g_sticker' });
  assert.equal(cmd.kind, 'redeem');
  assert.deepEqual(Object.keys(cmd.payload).sort(), ['childId', 'giftId']);
  const input = commandInput(cmd);
  assert.equal(input.idempotencyKey, cmd.idempotencyKey);
  assert.deepEqual(commandInput(buildRedeem({ ...BASE, childId: 'ch_1', giftId: 'g_sticker', idempotencyKey: cmd.idempotencyKey })), input);
});

test('撤销命令按精确 targetId，且明确不可自动重试', () => {
  const v = buildVoidLedger({ ...BASE, targetId: 'l_1', reason: '误加' });
  const r = buildVoidRedeem({ ...BASE, targetId: 'r_1', reason: '误兑换' });
  assert.equal(v.payload.retryable, false);
  assert.equal(r.payload.retryable, false);
  assert.equal(v.payload.targetId, 'l_1');
  assert.equal(r.payload.targetId, 'r_1');
});

test('代加命令带 onBehalfOfClassId，服务端端点路由用', () => {
  const cmd = buildAddOnBehalf({ ...BASE, childId: 'ch_1', classId: 'cls_1', onBehalfOfClassId: 'cls_2', delta: 1, reason: '代加' });
  assert.equal(cmd.kind, 'addOnBehalf');
  assert.equal(cmd.payload.onBehalfOfClassId, 'cls_2');
});

test('边界校验：delta 非整数/零、空字段、非法时间一律拒绝', () => {
  assert.throws(() => buildAddPoints({ ...BASE, childId: 'c', classId: 'k', delta: 0, reason: 'x' }), RangeError);
  assert.throws(() => buildAddPoints({ ...BASE, childId: 'c', classId: 'k', delta: 1.5, reason: 'x' }), RangeError);
  assert.throws(() => buildAddPoints({ ...BASE, childId: '', classId: 'k', delta: 1, reason: 'x' }), TypeError);
  assert.throws(() => buildRedeem({ ...BASE, childId: 'c', giftId: '  ' }), TypeError);
  assert.throws(() => buildAddPoints({ ...BASE, at: 'not-a-date', childId: 'c', classId: 'k', delta: 1, reason: 'x' }), RangeError);
});

test('isWriteCommand 识别合法信封，拒绝跨进程脏数据', () => {
  const cmd = buildRedeem({ ...BASE, childId: 'ch_1', giftId: 'g_1' });
  assert.equal(isWriteCommand(cmd), true);
  assert.equal(isWriteCommand({ ...cmd, idempotencyKey: '' }), false);
  assert.equal(isWriteCommand({ ...cmd, at: 'bad' }), false);
  assert.equal(isWriteCommand({ ...cmd, kind: 'unknown' }), false);
  assert.equal(isWriteCommand(null), false);
});
