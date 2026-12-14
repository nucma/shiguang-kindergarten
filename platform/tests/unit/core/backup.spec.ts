/** 备份 schema 校验：SPEC §6 字段映射、幂等原 id、明文口令丢弃提示。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_COLLECTION_MAP, BACKUP_SCHEMA_VERSION, assertValidBackup,
  BackupValidationError, validateBackup,
} from '../../../packages/core/src/backup.ts';

const seed = () => ({
  version: BACKUP_SCHEMA_VERSION,
  meta: { school: '测试园', className: '大一班', createdAt: '2026-12-10T00:00:00.000Z' },
  children: [{ id: 'c1', name: '孩子一', parentCode: '123456' }],
  ledger: [{ id: 'l1', childId: 'c1', delta: 2, at: '2026-12-10T00:00:00.000Z', void: false }],
  attendance: [{ id: 'a1', childId: 'c1', date: '2026-12-10' }],
  care: { health: [{ id: 'h1', childId: 'c1', date: '2026-12-10', temp: '36.6' }] },
  __media: { 'a1': 'data:image/jpeg;base64,AAAA' },
});

test('合法备份通过，计数与集合映射正确', () => {
  const r = validateBackup(seed());
  assert.equal(r.valid, true);
  assert.deepEqual(r.issues, []);
  assert.deepEqual(r.counts, {
    children: 1, ledger: 1, attendance: 1, dutyLog: 0, redeems: 0, care: 1, media: 1,
  });
  assert.equal(BACKUP_COLLECTION_MAP.children, 'children');
  assert.equal(BACKUP_COLLECTION_MAP.ledger, 'ledger');
  assert.equal(BACKUP_COLLECTION_MAP.health, 'care_health');
  assert.equal(BACKUP_COLLECTION_MAP.handovers, 'care_handovers');
  assert.ok(assertValidBackup(seed()));
});

test('缺必填字段与重复 id、非法 delta 一律 error', () => {
  const bad = seed() as Record<string, unknown>;
  delete bad.children;
  const r = validateBackup(bad);
  assert.equal(r.valid, false);
  assert.ok(r.issues.some((i) => i.code === 'MISSING_FIELD'));
  assert.throws(() => assertValidBackup(bad), BackupValidationError);

  const dup = seed();
  dup.ledger.push({ ...dup.ledger[0]! });
  dup.ledger.push({ id: 'l3', childId: 'c1', delta: 1.5 });
  const r2 = validateBackup(dup);
  assert.ok(r2.issues.some((i) => i.code === 'DUPLICATE_ID'));
  assert.ok(r2.issues.some((i) => i.code === 'BAD_DELTA'));
});

test('孤儿流水与明文口令只提示 warning，不回显口令', () => {
  const b = seed();
  b.ledger.push({ id: 'l2', childId: 'c_orphan', delta: 1 });
  (b as Record<string, unknown>).auth = { teacherPin: '1234', deviceSeed: 'secret' };
  const r = validateBackup(b);
  assert.equal(r.valid, true);
  assert.ok(r.issues.some((i) => i.code === 'ORPHAN_LEDGER' && i.severity === 'warning'));
  assert.ok(r.issues.some((i) => i.code === 'SECRET_DROPPED' && i.severity === 'warning'));
  assert.ok(!JSON.stringify(r.issues).includes('secret'), '校验结果不得泄露种子值');
  assert.ok(!JSON.stringify(r.issues).includes('1234'));
});

test('非法 __media 与未知版本按规则处理', () => {
  const b = seed();
  (b as Record<string, unknown>).__media = { bad: '' };
  (b as Record<string, unknown>).version = 99;
  const r = validateBackup(b);
  assert.equal(r.valid, false);
  assert.ok(r.issues.some((i) => i.code === 'BAD_MEDIA'));
  assert.ok(r.issues.some((i) => i.code === 'UNKNOWN_VERSION' && i.severity === 'warning'));
  assert.equal(validateBackup(null).valid, false);
});
