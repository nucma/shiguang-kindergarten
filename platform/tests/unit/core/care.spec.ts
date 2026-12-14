/** 保教纯查询与预警边界：连续体温/缺勤、聚集性信号、素材聚合、零 I/O。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CareAbsence, CareDaily, CareHealth, CareMedicine, CareObservation, Child, Ledger, Tag } from '../../../packages/core/src/types.ts';
import {
  absenceAlerts, commentMaterial, continuousAbsence, dailyOf, healthAlerts,
  observationsOf, pendingMedicine, tempAlerts, tempTrend,
} from '../../../packages/core/src/care.ts';

const WED = '2026-12-09', THU = '2026-12-10', FRI = '2026-12-11';
const child = (id: string): Child => ({
  id, orgId: 'org_1', classId: 'cls_1', name: id, gender: '', color: '', active: true,
  photoKey: '', joinedAt: '', note: '', parentCode: '123456',
});
function health(id: string, date: string, temp: string, symptom: string[] = [], disposition = ''): CareHealth {
  return {
    id, orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', date, temp, symptom,
    disposition, notifiedAt: '', takenAt: '', observer: '', note: '', at: `${date}T01:00:00.000Z`,
  };
}

test('连续体温预警：跳过周末、仅连续 3 个工作日 >= 37.2 才命中', () => {
  const rows = [health('h1', WED, '37.3'), health('h2', THU, '37.4'), health('h3', FRI, '37.2')];
  const trend = tempTrend(rows, 'ch_1', 3, FRI);
  assert.deepEqual(trend.map((x) => x.date), [WED, THU, FRI], '按日期升序');
  assert.equal(trend[0]!.temp, 37.3);
  assert.deepEqual(tempTrend([...rows.slice(0, 2), health('h3', FRI, '36.9')], 'ch_1', 3, FRI), []);
  assert.deepEqual(tempTrend(rows, 'ch_1', 4, FRI), [], '只测 2 天不足阈值');
  const alerts = tempAlerts(rows, [child('ch_1'), child('ch_2')], 3, FRI);
  assert.deepEqual(alerts.map((a) => a.child.id), ['ch_1']);
});

test('当日晨检/服药筛选边界', () => {
  const rows = [
    health('h1', FRI, '37.3'),
    health('h2', FRI, '36.6', ['咽红']),
    health('h3', FRI, '36.5'),
    health('h4', THU, '38.0'),
  ];
  assert.deepEqual(healthAlerts(rows, FRI).map((r) => r.id), ['h1', 'h2']);
  const meds: CareMedicine[] = [
    { id: 'm1', orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', date: FRI, name: '药', dose: '半包', time: '午后', guardian: '妈妈', sign: '已签', verifyBy: '', verifyAt: '', status: 'pending', doneAt: '', note: '', at: '' },
    { id: 'm2', orgId: 'org_1', classId: 'cls_1', childId: 'ch_2', date: FRI, name: '药', dose: '', time: '', guardian: '', sign: '', verifyBy: '', verifyAt: '', status: 'done', doneAt: '', note: '', at: '' },
  ];
  assert.deepEqual(pendingMedicine(meds, FRI).map((m) => m.id), ['m1']);
});

test('缺勤预警：连续 3 个工作日 + 同日同症状 3 例', () => {
  const leaves = [WED, THU, FRI].map((d) => ({ childId: 'ch_1', date: d, status: 'leave' }));
  assert.equal(continuousAbsence(leaves, 'ch_1', FRI), 3);
  assert.equal(continuousAbsence([
    { childId: 'ch_1', date: THU, status: 'leave' },
    { childId: 'ch_1', date: FRI, status: 'leave' },
  ], 'ch_1', FRI), 2);
  const absences: CareAbsence[] = ['a1', 'a2', 'a3'].map((id) => ({
    id, orgId: 'org_1', classId: 'cls_1', childId: id, date: FRI, type: 'sick',
    symptoms: '咳嗽、咽痛', followUp: '', contactedAt: '', escalated: false, note: '', at: '',
  }));
  const alerts = absenceAlerts(leaves, absences, [child('ch_1')], FRI);
  assert.deepEqual(alerts.map((a) => a.kind), ['连续缺勤', '聚集性信号']);
  const cluster = alerts.find((a) => a.kind === '聚集性信号');
  assert.ok(cluster && cluster.kind === '聚集性信号');
  assert.equal(cluster.symptom, '咳嗽');
  assert.deepEqual(absenceAlerts(leaves, absences.slice(0, 2), [child('ch_1')], FRI).map((a) => a.kind), ['连续缺勤']);
});

test('在园动态按时间升序、观察按日期倒序', () => {
  const daily: CareDaily[] = [
    { id: 'd2', orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', date: FRI, category: 'nap', value: '午睡', note: '', at: '10:00' },
    { id: 'd1', orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', date: FRI, category: 'meal', value: '午餐', note: '', at: '08:00' },
  ];
  assert.deepEqual(dailyOf(daily, 'ch_1', FRI).map((x) => x.id), ['d1', 'd2']);
  const obs: CareObservation[] = [
    { id: 'o1', orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', date: WED, text: 'a', tags: [], photoKey: '', at: '' },
    { id: 'o2', orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', date: FRI, text: 'b', tags: [], photoKey: '', at: '' },
  ];
  assert.deepEqual(observationsOf(obs, 'ch_1').map((x) => x.id), ['o2', 'o1']);
});

test('期末评语素材：观察速记 + 红花理由按标签聚合，撤销流水不计', () => {
  const obs: CareObservation[] = [
    { id: 'o1', orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', date: FRI, text: '叠被子', tags: ['self', 'help'], photoKey: '', at: '' },
  ];
  const ledger: Ledger[] = [
    { id: 'l1', orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', delta: 1, reason: '帮小朋友', tags: ['help'], batchId: '', operatorId: 't1', onBehalfOfClassId: null, notifiedAt: null, at: `${FRI}T09:00:00.000Z`, settleDate: '', void: false, voidAt: '', voidBy: '' },
    { id: 'l2', orgId: 'org_1', classId: 'cls_1', childId: 'ch_1', delta: 1, reason: '已撤销', tags: ['self'], batchId: '', operatorId: 't1', onBehalfOfClassId: null, notifiedAt: null, at: `${FRI}T09:00:00.000Z`, settleDate: '', void: true, voidAt: '', voidBy: '' },
  ];
  const tags: Tag[] = [{ id: 'help', orgId: 'org_1', name: '乐于助人', color: '#fff', icon: 'heart', grades: [] }];
  const material = commentMaterial(obs, ledger, tags, 'ch_1');
  assert.deepEqual(material.map((m) => [m.id, m.items.length]), [['help', 2], ['self', 1]]);
  assert.equal(material[0]!.name, '乐于助人');
  assert.deepEqual(commentMaterial(obs, ledger, tags, 'ch_1', '2026-12-12'), []);
  assert.equal(obs[0]!.tags.length, 2, '纯查询不修改入参');
});
