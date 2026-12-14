/**
 * @hhf/core · 保教七集合纯查询/预警/评语素材（从 app/assets/care.js 原样抽计算部分）
 * 零 DOM / 零 Storage / 零网络 / 零 I/O；care_* 独立，不进账本、不计分、不排名（INVARIANTS #8）。
 * 读操作只过滤与聚合入参，不修改任何数组或记录。
 */
import type {
  CareAbsence, CareDaily, CareHealth, CareMedicine, CareObservation,
  Child, Ledger, Tag,
} from './types.ts';
import { ledgerOf, tagColor, tagName } from './ledger.ts';
import { dateAdd, dateKey, today } from './date.ts';

const FEVER = 37.2;

function workday(date: string): boolean {
  const wd = new Date(`${date}T00:00:00`).getDay();
  return wd !== 0 && wd !== 6;
}

function tempOf(row: CareHealth | undefined): number {
  return Number.parseFloat(row?.temp ?? '') || 0;
}

function byChildDate<T extends { childId: string; date: string }>(
  rows: readonly T[], childId: string, date: string,
): T | undefined {
  return rows.find((r) => r.childId === childId && r.date === date);
}

/** 连续 n 个工作日体温都 >= 37.2 才预警；周末跳过，缺测/低烧即中断。返回按日期升序。 */
export function tempTrend(
  health: readonly CareHealth[], childId: string, n = 3, endDate?: string,
): { date: string; temp: number; rec: CareHealth }[] {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('tempTrend: n must be a positive integer');
  const base = dateKey(endDate ?? today());
  const out: { date: string; temp: number; rec: CareHealth }[] = [];
  for (let i = 0; i < n; i++) {
    const ds = today(dateAdd(-i, new Date(`${base}T00:00:00`)));
    if (!workday(ds)) continue;
    const rec = byChildDate(health, childId, ds);
    const v = tempOf(rec);
    if (!v || v < FEVER) return [];
    out.push({ date: ds, temp: v, rec: rec! });
  }
  return out.length >= n ? out.reverse() : [];
}

/** 全园连续体温预警；children 传 active 子集即可。 */
export function tempAlerts(
  health: readonly CareHealth[], children: readonly Child[], n = 3, endDate?: string,
): { child: Child; days: ReturnType<typeof tempTrend> }[] {
  const out: { child: Child; days: ReturnType<typeof tempTrend> }[] = [];
  for (const child of children) {
    if (child.active === false) continue;
    const days = tempTrend(health, child.id, n, endDate);
    if (days.length) out.push({ child, days });
  }
  return out;
}

/** 当日需关注的晨检：发烧、有症状或已有处置，三者任一命中。 */
export function healthAlerts(health: readonly CareHealth[], date?: string): CareHealth[] {
  const d = dateKey(date ?? today());
  return health.filter((h) => h.date === d
    && (tempOf(h) >= FEVER || (h.symptom ?? []).length > 0 || !!h.disposition));
}

/** 当日未完成的服药委托。 */
export function pendingMedicine(medicine: readonly CareMedicine[], date?: string): CareMedicine[] {
  const d = dateKey(date ?? today());
  return medicine.filter((m) => m.date === d && m.status !== 'done');
}

/** 连续缺勤工作日数（跳过周末，向前最多看 14 天、最多计 10 天）。 */
export function continuousAbsence(
  attendance: readonly { childId: string; date: string; status: string }[],
  childId: string, endDate?: string,
): number {
  const base = dateKey(endDate ?? today());
  let n = 0;
  for (let i = 0; i < 14 && n < 10; i++) {
    const ds = today(dateAdd(-i, new Date(`${base}T00:00:00`)));
    if (!workday(ds)) continue;
    const a = byChildDate(attendance, childId, ds);
    if (a?.status === 'leave') { n++; continue; }
    break;
  }
  return n;
}

export type AbsenceAlert =
  | { kind: '连续缺勤'; child: Child; days: number }
  | { kind: '聚集性信号'; symptom: string; n: number; recs: CareAbsence[] };

/** 连续 3 天以上缺勤 + 同日同症状 3 例（聚集性信号）。 */
export function absenceAlerts(
  attendance: readonly { childId: string; date: string; status: string }[],
  absences: readonly CareAbsence[], children: readonly Child[], date?: string,
): AbsenceAlert[] {
  const d = dateKey(date ?? today());
  const out: AbsenceAlert[] = [];
  for (const child of children) {
    if (child.active === false) continue;
    const days = continuousAbsence(attendance, child.id, d);
    if (days >= 3) out.push({ kind: '连续缺勤', child, days });
  }
  const bySymptom = new Map<string, CareAbsence[]>();
  for (const a of absences) {
    if (a.date !== d || !a.symptoms) continue;
    const k = a.symptoms.split(/[、,，\/]/)[0]?.trim();
    if (!k) continue;
    const list = bySymptom.get(k) ?? [];
    list.push(a);
    bySymptom.set(k, list);
  }
  for (const [symptom, recs] of bySymptom) {
    if (recs.length >= 3) out.push({ kind: '聚集性信号', symptom, n: recs.length, recs });
  }
  return out;
}

/** 某孩子在园动态，按记录时间升序。 */
export function dailyOf(
  daily: readonly CareDaily[], childId: string, date?: string,
): CareDaily[] {
  return daily
    .filter((x) => x.childId === childId && (!date || x.date === date))
    .slice()
    .sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')));
}

/** 观察速记，按日期倒序。 */
export function observationsOf(
  observations: readonly CareObservation[], childId: string,
): CareObservation[] {
  return observations
    .filter((x) => x.childId === childId)
    .slice()
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));
}

export interface CommentItem { text: string; date: string; source: '观察速记' | '红花记录' }
export interface CommentMaterial {
  id: string; name: string; color: string; items: CommentItem[];
}

/** 期末评语素材：观察速记 + 红花理由按六维标签聚合，按素材条数倒序。 */
export function commentMaterial(
  observations: readonly CareObservation[], ledger: readonly Ledger[], tags: readonly Tag[],
  childId: string, since?: string,
): CommentMaterial[] {
  const m = new Map<string, CommentMaterial>();
  const push = (tag: string, text: string, date: string, source: CommentItem['source']): void => {
    if (!tag) return;
    let group = m.get(tag);
    if (!group) {
      group = { id: tag, name: tagName(tags, tag), color: tagColor(tags, tag), items: [] };
      m.set(tag, group);
    }
    group.items.push({ text, date, source });
  };
  for (const o of observationsOf(observations, childId)) {
    if (since && o.date < since) continue;
    for (const tg of o.tags ?? []) push(tg, o.text, o.date, '观察速记');
  }
  for (const l of ledgerOf(ledger, childId)) {
    const d = String(l.at ?? '').slice(0, 10);
    if (since && d < since) continue;
    for (const tg of l.tags ?? []) push(tg, l.reason, d, '红花记录');
  }
  return [...m.values()].sort((a, b) => b.items.length - a.items.length);
}
