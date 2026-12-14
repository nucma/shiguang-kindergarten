/**
 * @hhf/core · 账本投影纯函数（照搬 app/assets/store.js 同名函数，去掉 DB/Storage I/O）
 * 余额永不落库：balance / bigOf / smallLeft / progressToNext 全部由流水现算。
 * delta 为小红花整数，兑换为负；void=true 的流水不参与任何投影。
 * 命令将由 server 权威重算，本层仅用于乐观 UI 与对账。
 */

import type { Gift, GradeKey, Ledger, Tag } from './types.ts';
import { GRADE_RULES, type GradeRule } from './rules.ts';

/** 未撤销的流水，按 childId 过滤。 */
export function ledgerOf(ledger: readonly Ledger[], childId: string): Ledger[] {
  return ledger.filter((l) => l.childId === childId && !l.void);
}

/** 小红花余额 = 未撤销流水 delta 之和（可负，兑换校验由服务端裁决）。 */
export function balance(ledger: readonly Ledger[], childId: string): number {
  let n = 0;
  for (const l of ledger) if (l.childId === childId && !l.void) n += l.delta;
  return n;
}

/** 大红花数 = floor(small / mergeRatio)，是显示态，永不落库。 */
export function bigOf(ledger: readonly Ledger[], childId: string, ratio: number): number {
  return Math.floor(balance(ledger, childId) / ratio);
}

/** 距离下一朵大红花还差的小红花数。 */
export function smallLeft(ledger: readonly Ledger[], childId: string, ratio: number): number {
  return balance(ledger, childId) % ratio;
}

export interface Progress {
  have: number;
  need: number;
  ratio: number;
  big: number;
  pct: number;
}

export function progressToNext(ledger: readonly Ledger[], childId: string, ratio: number): Progress {
  const b = balance(ledger, childId);
  const r = ratio > 0 ? ratio : 1;
  return { have: b % r, need: r, ratio: r, big: Math.floor(b / r), pct: Math.round(((b % r) / r) * 100) };
}

/** 当天加分合计（只计正数，兑换扣款不计入日上限）。 */
export function todayCount(ledger: readonly Ledger[], childId: string, date?: string): number {
  const d = date ?? new Date().toISOString().slice(0, 10);
  return ledgerOf(ledger, childId)
    .filter((l) => (l.at || '').slice(0, 10) === d)
    .reduce((s, l) => s + (l.delta > 0 ? l.delta : 0), 0);
}

/** 标签维度统计：每条流水的 tags 各记一次 delta。 */
export function tagStat(ledger: readonly Ledger[], childId: string, since?: string): Record<string, number> {
  const m: Record<string, number> = {};
  for (const l of ledgerOf(ledger, childId)) {
    if (since && (l.at || '').slice(0, 10) < since) continue;
    for (const t of l.tags || []) m[t] = (m[t] || 0) + l.delta;
  }
  return m;
}

export function lastGain(ledger: readonly Ledger[], childId: string): Ledger | null {
  const ls = ledgerOf(ledger, childId).filter((l) => l.delta > 0);
  return ls.length ? ls[ls.length - 1]! : null;
}

export function tagName(tags: readonly Tag[], id: string): string {
  return tags.find((t) => t.id === id)?.name ?? id;
}

export function tagColor(tags: readonly Tag[], id: string): string {
  return tags.find((t) => t.id === id)?.color ?? '#9A938B';
}

/** 礼品按本班合成比折算成小红花；荣誉类再乘年龄折扣，结果取整。 */
export function costSmall(gift: Gift, grade: GradeRule | GradeKey): number {
  const g: GradeRule = typeof grade === 'string' ? GRADE_RULES[grade] : grade;
  let big = gift.costBig;
  if (gift.type === 'honor') big = Math.max(1, Math.round(big * (g.honorRatio || 1)));
  return big * g.mergeRatio;
}

/** 日上限只提醒不拦截，返回是否超出。 */
export function overDailyLimit(ledger: readonly Ledger[], childId: string, grade: GradeRule, date?: string): boolean {
  return todayCount(ledger, childId, date) > grade.dailyLimit;
}
