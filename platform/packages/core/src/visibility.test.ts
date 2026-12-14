/**
 * 家长可见性纯函数层 · 零依赖测试
 * 跑法：cd platform && node --experimental-strip-types packages/core/src/visibility.test.ts
 * 用动态 import，便于在 import 前注入环境（本层刻意不读任何环境变量）。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

const V = await import('./visibility.ts');

const ORG = { ...V.DEFAULT_VISIBILITY };

test('1. 保守默认值：四模块开、保教与观察关、四敏感项关且默认锁定', () => {
  const r = V.resolveVisibility(ORG, undefined, V.DEFAULT_LOCKS);
  for (const key of ['flower', 'attendance', 'duty', 'daily'] as const) {
    assert.equal(r[key], true, `${key} 默认应开`);
  }
  for (const key of ['care', 'observation'] as const) {
    assert.equal(r[key], false, `${key} 默认应关`);
  }
  for (const key of V.SENSITIVE_KEYS) {
    assert.equal(r[key], false, `${key} 默认应关`);
    assert.equal(V.DEFAULT_LOCKS[key], true, `${key} 默认应被园所锁定`);
  }
  assert.deepEqual(V.visibleModules(r), ['flower', 'attendance', 'duty', 'daily']);
});

test('2. 班级显式覆盖园所默认（双向，T2/T3/T8）', () => {
  const org = { ...ORG, care: true };
  const r = V.resolveVisibility(org, { flower: false, care: true }, {});
  assert.equal(r.flower, false, '班级可关闭园所默认开启的模块');
  assert.equal(r.care, true, '班级可开启园所默认关闭的模块');
  assert.equal(r.attendance, true, '未显式覆盖的项继承园所默认');
  assert.equal(
    V.resolveVisibility(org, { flower: undefined }, {}).flower,
    true,
    '显式写 undefined 不算覆盖，仍继承园所值',
  );
});

test('3. 仅敏感项可锁：锁定取园所值；模块键即使误传也忽略', () => {
  const org = { ...ORG, care: true };
  const locked = V.resolveVisibility(org, { healthTemp: true }, { healthTemp: true });
  assert.equal(locked.healthTemp, false, '锁定敏感项取园所值，班级不可解锁');

  const defaultLocked = V.resolveVisibility(org, { healthTemp: true }, V.DEFAULT_LOCKS);
  assert.equal(defaultLocked.healthTemp, false, '默认锁定项即使父模块开也仍关闭');
  assert.equal(defaultLocked.care, true, '未锁模块仍可被班级开启');

  const moduleKeyIgnored = V.resolveVisibility(org, { care: true }, { care: true } as never);
  assert.equal(moduleKeyIgnored.care, true, '模块键不得入锁集，误传时忽略');
  assert.equal(V.isLocked({ flower: true } as never, 'flower'), false);
  assert.equal(V.isLocked(V.DEFAULT_LOCKS, 'healthTemp'), true);

  const zeroLocks = { healthTemp: false, medicineDetail: false, absenceReason: false, observationPhoto: false };
  assert.deepEqual(V.normalizeLocks(['healthTemp', 'care']), { ...zeroLocks, healthTemp: true });
  assert.deepEqual(V.normalizeLocks({ healthTemp: true, care: true, absenceReason: false }), {
    ...zeroLocks,
    healthTemp: true,
  });
  assert.deepEqual(V.normalizeLocks(null), zeroLocks);
  assert.equal(V.isLocked(V.normalizeLocks(['healthTemp']), 'healthTemp'), true);
});

test('4. 硬红线恒 false，即使显式开启也无效', () => {
  const evil = Object.fromEntries(V.RED_LINES.map((k) => [k, true])) as Record<string, boolean>;
  const r = V.resolveVisibility({ ...ORG, ...evil } as never, evil as never, {});
  for (const key of V.RED_LINES) {
    assert.equal((r as unknown as Record<string, boolean>)[key], false, `${key} 是红线，必须恒 false`);
  }
  assert.equal(Object.keys(r).length, V.MODULES.length + V.SENSITIVE_KEYS.length + V.RED_LINES.length);
});

test('5. 敏感项随父模块关闭而失效，不出现「模块关但敏感项开」', () => {
  const org = { ...ORG, care: true, observation: false };
  const overrides = { healthTemp: true, medicineDetail: true, absenceReason: true, observationPhoto: true };
  const open = V.resolveVisibility(org, overrides, {});
  assert.equal(open.healthTemp, true, 'care 开且未锁时 healthTemp 可为开');
  assert.equal(open.medicineDetail, true);
  assert.equal(open.absenceReason, true);
  assert.equal(open.observationPhoto, false, 'observation 关时照片必关');

  const closed = V.resolveVisibility({ ...org, care: false }, overrides, {});
  assert.equal(closed.healthTemp, false);
  assert.equal(closed.medicineDetail, false);
  assert.equal(closed.absenceReason, false);
  assert.equal(V.isSensitiveVisible(closed, 'healthTemp'), false, 'helper 同样执行父模块闸口');
  assert.equal(V.SENSITIVE_OWNER.observationPhoto, 'observation');
});

test('6. 指纹是版本号纯拼接，与有效值无关、与入参顺序无关', () => {
  assert.equal(V.visibilityVersion(1, 2), '1.2');
  assert.equal(V.visibilityVersion(1), '1.0', '班级版本缺失记 0');
  assert.equal(V.visibilityVersion(3, 0), '3.0');
  assert.notEqual(V.visibilityVersion(1, 2), V.visibilityVersion(1, 3));

  const scopes = [
    { childId: 'c2', orgVersion: 1, classVersion: 2 },
    { childId: 'c1', orgVersion: 1, classVersion: 0 },
  ];
  assert.equal(V.visibilityVersionsByChild(scopes), 'c1:1.0|c2:1.2');
  assert.equal(V.visibilityVersionsByChild([...scopes].reverse()), 'c1:1.0|c2:1.2');
  assert.equal(V.visibilityVersionsByChild([]), '');
});

test('7. 辅助判定函数按解析结果回答', () => {
  const r = V.resolveVisibility({ ...ORG, care: true }, { healthTemp: true }, {});
  assert.equal(V.isModuleVisible(r, 'care'), true);
  assert.equal(V.isModuleVisible(r, 'observation'), false);
  assert.equal(V.isSensitiveVisible(r, 'healthTemp'), true);
  assert.deepEqual(V.visibleModules(r), ['flower', 'attendance', 'duty', 'daily', 'care']);
});
