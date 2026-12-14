/**
 * @hhf/core · 签到自动奖励纯计算（对应 store.js settleAttendance 的计算部分）
 * 给定 attendance + config + 已结算标记 → 「应发奖励列表」，不写库、不改动入参。
 * 三类：早到 early / 连续到园 streak / 一周全勤 week；同一天同一项只发一次。
 *
 * 分龄换算与日上限来自 rules.ts：托/小/中/大 = 3/5/8/10 朵合 1 大红花，
 * 日上限 10/8/6/5（只提醒，不硬拦截）。summarizeRewards() 负责换算与超限标记。
 */
import type { AttendanceRecord, GradeKey } from './types.ts';
import { DEFAULT_ATTENDANCE_CONFIG, GRADE_RULES, type GradeRule } from './rules.ts';
import { dateAdd, dateKey, today, weekKey } from './date.ts';

export interface AttendanceConfig {
  earlyBefore: string;
  earlyPoints: number;
  weekBonus: number;
  lateNoPunish: boolean;
  streak: Record<string, number>;
  autoSettle: boolean;
}

/** DB.ui.settled[date] 的键集合：`childId:early` / `childId:s<th>` / `childId:week`。 */
export type SettledMarks = Readonly<Record<string, boolean | number | undefined>>;

export type RewardKind = 'early' | 'streak' | 'week';

export interface AttendanceReward {
  kind: RewardKind;
  childId: string;
  /** 小红花整数；自动结算也只追加流水。 */
  delta: number;
  reason: string;
  tags: [];
  operatorId: 'auto';
  /** 结算归属日，写入 ledger.settleDate。 */
  settleDate: string;
  /** 去重标记键，与 SettledMarks 对应。 */
  settleKey: string;
  /** 连续到园天数（仅 streak）。 */
  days?: number;
}

export interface SettleInput {
  attendance: readonly AttendanceRecord[];
  /** 只需 id / active；active===false 不参与自动奖励。 */
  children: readonly { id: string; active?: boolean }[];
  config?: Partial<AttendanceConfig>;
  settled?: SettledMarks;
  /** 缺省取今天（与 store.js 一致；单测请显式传入）。 */
  date?: string;
}

function timeOf(at: string): string {
  const s = at ?? '';
  if (s.includes('T')) return s.slice(11, 16);
  return s.slice(0, 5);
}

function isPresent(status: string | undefined): boolean {
  return status === 'ok' || status === 'late';
}

function atOf(
  attendance: readonly AttendanceRecord[], childId: string, date: string,
): AttendanceRecord | undefined {
  return attendance.find((a) => a.childId === childId && a.date === date);
}

/** 连续到园工作日（跳过周六日，最多 maxDays 天；ok/late 计入，leave 或缺失即断）。 */
export function consecutiveOk(
  attendance: readonly AttendanceRecord[], childId: string, endDate: string, maxDays = 60,
): number {
  let n = 0;
  for (let i = 0; i < maxDays; i++) {
    const ds = today(dateAdd(-i, new Date(`${dateKey(endDate)}T00:00:00`)));
    const wd = new Date(`${ds}T00:00:00`).getDay();
    if (wd === 0 || wd === 6) continue;
    const a = atOf(attendance, childId, ds);
    if (!a || !isPresent(a.status)) break;
    n++;
  }
  return n;
}

/** 本周一至周五是否每日到园（缺勤 leave / 无记录均视为非全勤）。 */
export function weekAllPresent(
  attendance: readonly AttendanceRecord[], childId: string, date: string,
): boolean {
  const start = weekKey(date);
  for (let i = 0; i < 5; i++) {
    const ds = today(dateAdd(i, new Date(`${start}T00:00:00`)));
    const a = atOf(attendance, childId, ds);
    if (!a || !isPresent(a.status)) return false;
  }
  return true;
}

/**
 * 计算应发奖励列表。纯函数：不改 settled / attendance / children。
 * 已结算项（settled 中对应键为真）直接跳过，调用方据此只追加尚未发的流水。
 */
export function settleAttendanceRewards(input: SettleInput): AttendanceReward[] {
  const date = dateKey(input.date ?? today());
  const cfg: AttendanceConfig = { ...DEFAULT_ATTENDANCE_CONFIG, ...(input.config ?? {}) };
  const settled = input.settled ?? {};
  const out: AttendanceReward[] = [];
  const isFri = new Date(`${date}T00:00:00`).getDay() === 5;
  const thresholds = Object.keys(cfg.streak)
    .map(Number)
    .filter((th) => Number.isInteger(th) && th > 0 && (cfg.streak[String(th)] ?? 0) > 0)
    .sort((a, b) => b - a);

  for (const child of input.children) {
    if (child.active === false) continue;
    const a = atOf(input.attendance, child.id, date);
    if (!a || a.status === 'leave') continue;
    const childId = child.id;

    // 1) 早到：仅 status=ok 且签到时间 <= earlyBefore。
    if (cfg.earlyPoints > 0 && a.status === 'ok' && a.at && timeOf(a.at) <= cfg.earlyBefore) {
      const key = `${childId}:early`;
      if (!settled[key]) {
        out.push({
          kind: 'early', childId, delta: cfg.earlyPoints,
          reason: `早到（${timeOf(a.at)}）`, tags: [], operatorId: 'auto',
          settleDate: date, settleKey: key,
        });
      }
    }

    // 2) 连续到园：n 整除阈值即发一次（每个阈值独立去重）。
    const n = consecutiveOk(input.attendance, childId, date);
    for (const th of thresholds) {
      const key = `${childId}:s${th}`;
      if (n > 0 && n % th === 0 && !settled[key]) {
        out.push({
          kind: 'streak', childId, delta: cfg.streak[String(th)],
          reason: `连续到园 ${n} 天`, tags: [], operatorId: 'auto',
          settleDate: date, settleKey: key, days: n,
        });
      }
    }

    // 3) 一周全勤：仅周五结算。
    if (isFri && cfg.weekBonus > 0) {
      const key = `${childId}:week`;
      if (!settled[key] && weekAllPresent(input.attendance, childId, date)) {
        out.push({
          kind: 'week', childId, delta: cfg.weekBonus,
          reason: '一周全勤', tags: [], operatorId: 'auto',
          settleDate: date, settleKey: key,
        });
      }
    }
  }
  return out;
}

export interface RewardSummary {
  small: number;
  big: number;
  rest: number;
  ratio: number;
  dailyLimit: number;
  overDailyLimit: boolean;
}

/** 按年级把待发小红花换算成大红花，并标记是否超过该年级单日提醒线。 */
export function summarizeRewards(
  rewards: readonly AttendanceReward[], grade: GradeKey | GradeRule,
): RewardSummary {
  const rule: GradeRule = typeof grade === 'string' ? GRADE_RULES[grade] : grade;
  const small = rewards.reduce((s, r) => s + r.delta, 0);
  const ratio = rule.mergeRatio > 0 ? rule.mergeRatio : 1;
  return {
    small,
    big: Math.floor(small / ratio),
    rest: small % ratio,
    ratio,
    dailyLimit: rule.dailyLimit,
    overDailyLimit: small > rule.dailyLimit,
  };
}
