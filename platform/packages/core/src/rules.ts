/**
 * @hhf/core · 规则常量（从 app/assets/store.js 原样转 TS）
 * 这是四端唯一规则源；园所可在 configs 里覆盖，但键名不变。
 * 合成比：托 3 / 小 5 / 中 8 / 大 10 合 1 朵大红花。
 * 日上限：托 10 / 小 8 / 中 6 / 大 5（只提醒，不硬拦截）。
 */

import type { Duty, Gift, GradeKey, Tag } from './types.ts';

export interface GradeRule {
  key: GradeKey;
  label: string;
  age: string;
  order: number;
  /** 几朵小红花合成一朵大红花。 */
  mergeRatio: number;
  /** 单日加分上限，超出只提醒不阻止。 */
  dailyLimit: number;
  /** 3 秒内重复点击需二次确认。 */
  tapConfirm: boolean;
  instantRedeem: boolean;
  dutyIds: string[];
  /** 荣誉类礼品折扣系数。 */
  honorRatio: number;
  note: string;
}

export const GRADE_RULES: Readonly<Record<GradeKey, GradeRule>> = {
  tuo: {
    key: 'tuo',
    label: '托班',
    age: '2–3 岁',
    order: 0,
    mergeRatio: 3,
    dailyLimit: 10,
    tapConfirm: true,
    instantRedeem: true,
    dutyIds: [],
    honorRatio: 0.5,
    note: '刚入园，反馈要快、要具体。3 朵就合一朵大红花，荣誉类半价——这个年纪更需要看得见摸得着的奖励。',
  },
  small: {
    key: 'small',
    label: '小班',
    age: '3–4 岁',
    order: 1,
    mergeRatio: 5,
    dailyLimit: 8,
    tapConfirm: true,
    instantRedeem: true,
    dutyIds: ['napkin', 'towel'],
    honorRatio: 0.6,
    note: '即时反馈为主，花朵给得勤，攒得快，荣誉类少而便宜。',
  },
  mid: {
    key: 'mid',
    label: '中班',
    age: '4–5 岁',
    order: 2,
    mergeRatio: 8,
    dailyLimit: 6,
    tapConfirm: true,
    instantRedeem: true,
    dutyIds: ['napkin', 'towel', 'table'],
    honorRatio: 0.8,
    note: '开始理解「攒」，合成比拉长到 8，值日增加到三项。',
  },
  big: {
    key: 'big',
    label: '大班',
    age: '5–6 岁',
    order: 3,
    mergeRatio: 10,
    dailyLimit: 5,
    tapConfirm: false,
    instantRedeem: false,
    dutyIds: ['napkin', 'towel', 'table', 'sweep'],
    honorRatio: 1,
    note: '懂延迟满足：合成比 10，兑换改为预约制，荣誉类全额计价且限额。',
  },
};

/** 默认标签六维：self / share / brave / polite / help / focus。
 *  tidy / lead / create 是中大班追加维度，不占六维主键。 */
export const SIX_DIMENSIONS: readonly string[] = ['self', 'share', 'brave', 'polite', 'help', 'focus'];

export const DEFAULT_TAGS: readonly Tag[] = [
  { id: 'self', orgId: '', name: '自己吃饭', color: '#8FB08F', icon: 'sprout', grades: ['tuo', 'small', 'mid', 'big'] },
  { id: 'share', orgId: '', name: '懂得分享', color: '#D9A441', icon: 'flower', grades: ['tuo', 'small', 'mid', 'big'] },
  { id: 'brave', orgId: '', name: '勇敢表达', color: '#C97C7E', icon: 'sun', grades: ['tuo', 'small', 'mid', 'big'] },
  { id: 'polite', orgId: '', name: '有礼貌', color: '#B08BB5', icon: 'moon', grades: ['tuo', 'small', 'mid', 'big'] },
  { id: 'help', orgId: '', name: '乐于助人', color: '#D0575A', icon: 'heart', grades: ['small', 'mid', 'big'] },
  { id: 'focus', orgId: '', name: '专注认真', color: '#8AA6BE', icon: 'star', grades: ['small', 'mid', 'big'] },
  { id: 'tidy', orgId: '', name: '收拾整齐', color: '#7C9A86', icon: 'towel', grades: ['mid', 'big'] },
  { id: 'lead', orgId: '', name: '带头示范', color: '#C98A3E', icon: 'crown', grades: ['big'] },
  { id: 'create', orgId: '', name: '动脑创造', color: '#6E8FA8', icon: 'pencil', grades: ['big'] },
];

/** 值日四项，按年级开放子集（托班无值日）。 */
export const DEFAULT_DUTIES: readonly Duty[] = [
  { id: 'napkin', orgId: '', name: '收发餐巾纸', icon: 'tissue', desc: '饭前发放、饭后收回', order: 1, grades: ['small', 'mid', 'big'] },
  { id: 'towel', orgId: '', name: '收小毛巾', icon: 'towel', desc: '饭后把小毛巾收进篮子', order: 2, grades: ['small', 'mid', 'big'] },
  { id: 'table', orgId: '', name: '擦桌子', icon: 'table', desc: '饭后擦净自己小组的桌子', order: 3, grades: ['mid', 'big'] },
  { id: 'sweep', orgId: '', name: '扫地', icon: 'broom', desc: '活动区地面清扫', order: 4, grades: ['big'] },
];

export const DEFAULT_GIFTS: readonly Gift[] = [
  { id: 'g_sticker', orgId: '', name: '恐龙贴纸一张', icon: 'sticker', type: 'item', costBig: 1, stock: 60, weeklyLimit: 0, fulfill: 'now', grades: ['tuo', 'small', 'mid', 'big'] },
  { id: 'g_badge', orgId: '', name: '园徽小徽章', icon: 'badge', type: 'item', costBig: 3, stock: 12, weeklyLimit: 0, fulfill: 'now', grades: ['tuo', 'small', 'mid', 'big'] },
  { id: 'g_book', orgId: '', name: '绘本借回家一晚', icon: 'book', type: 'item', costBig: 5, stock: 0, weeklyLimit: 0, fulfill: 'later', grades: ['tuo', 'small', 'mid', 'big'] },
  { id: 'g_nap', orgId: '', name: '当睡前监督员一次', icon: 'moon', type: 'honor', costBig: 2, stock: 0, weeklyLimit: 2, fulfill: 'later', grades: ['small', 'mid', 'big'] },
  { id: 'g_lead', orgId: '', name: '当小班长一天', icon: 'crown', type: 'honor', costBig: 6, stock: 0, weeklyLimit: 1, fulfill: 'later', grades: ['mid', 'big'] },
  { id: 'g_flag', orgId: '', name: '当升旗手一次', icon: 'flag', type: 'honor', costBig: 10, stock: 0, weeklyLimit: 1, fulfill: 'later', grades: ['big'] },
  { id: 'g_lunch', orgId: '', name: '和老师吃一次午饭', icon: 'bowl', type: 'activity', costBig: 12, stock: 0, weeklyLimit: 2, fulfill: 'later', grades: ['small', 'mid', 'big'] },
  { id: 'g_read', orgId: '', name: '选一次晨读故事', icon: 'sun', type: 'activity', costBig: 4, stock: 0, weeklyLimit: 3, fulfill: 'later', grades: ['small', 'mid', 'big'] },
];

/** 签到自动结算默认配置（计算部分见 attendance.ts）。 */
export const DEFAULT_ATTENDANCE_CONFIG = {
  earlyBefore: '08:00',
  earlyPoints: 1,
  weekBonus: 3,
  lateNoPunish: true,
  streak: { '5': 2, '10': 5, '20': 8 } as Record<string, number>,
  autoSettle: true,
};

export const DEFAULT_DUTY_CONFIG = { perTask: 1, allDoneBonus: 1, autoRoll: true };
export const DEFAULT_SAFETY_CONFIG = { tapWindowSec: 3, batchOn: false };

/** 某功能（标签 / 值日 / 礼品）对本班是否开放。 */
export function levelOpen(item: { grades?: readonly GradeKey[] }, level: GradeKey): boolean {
  return !item.grades || item.grades.length === 0 || item.grades.indexOf(level) >= 0;
}

export function gradeRule(level: GradeKey, overrides?: Partial<Record<GradeKey, GradeRule>>): GradeRule {
  return { ...GRADE_RULES[level], ...(overrides?.[level] ?? {}) };
}
