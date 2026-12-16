import { COLOR, THEME_IDS, type ThemeId } from '../config/colors';
import { evaluateColor, normalizeHex } from './color';

export const PREF_KEY = 'sg_ui_pref';
export const PREF_EVENT = 'sg:pref-changed';

export type Role = 'teacher' | 'parent' | 'classroom';

export interface UiPref {
  v: 1;
  themeColor: string;
  themeScope: 'global';
  themeId: ThemeId;
  updatedBy: 'teacher';
  updatedAt: string;
}

export const defaultPref = (): UiPref => ({
  v: 1,
  themeColor: '',
  themeScope: 'global',
  themeId: 'system',
  updatedBy: 'teacher',
  updatedAt: '',
});

/** 读取偏好；任何脏值一律回落默认，不回写、不污染 localStorage */
export function readPref(): UiPref {
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(PREF_KEY); } catch { return defaultPref(); }
  if (!raw) return defaultPref();
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || obj.v !== 1 || obj.themeScope !== 'global' || obj.updatedBy !== 'teacher') return defaultPref();
    const color = normalizeHex(obj.themeColor) ?? '';
    if (color && !evaluateColor(color).valid) return defaultPref();
    const themeId = THEME_IDS.includes(obj.themeId as ThemeId) ? (obj.themeId as ThemeId) : 'system';
    return { v: 1, themeColor: color, themeScope: 'global', themeId, updatedBy: 'teacher', updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '' };
  } catch {
    return defaultPref();
  }
}

export interface WriteResult { ok: boolean; reason: string; pref: UiPref }

/**
 * 仅教师可写。空色 = 跟随 CSS 默认（#2E6FA8）；非空必须通过三重门才落盘。
 * 非法色绝不写入 sg_ui_pref，避免脏值进入家长端。
 */
export function writePref(nextColor: unknown, role: Role, themeId: ThemeId = 'custom'): WriteResult {
  const current = readPref();
  if (role !== 'teacher') {
    return { ok: false, reason: '只有教师可以修改按钮颜色', pref: current };
  }
  const input = typeof nextColor === 'string' ? nextColor.trim() : '';
  if (input === '') {
    const pref: UiPref = { ...defaultPref(), updatedAt: new Date().toISOString() };
    try { window.localStorage.setItem(PREF_KEY, JSON.stringify(pref)); } catch { /* 存储不可用：内存态仍生效 */ }
    window.dispatchEvent(new CustomEvent(PREF_EVENT, { detail: pref }));
    return { ok: true, reason: '已恢复跟随系统默认色', pref };
  }
  const hex = normalizeHex(input);
  if (!hex) return { ok: false, reason: `请输入 3 位或 6 位 hex 色值（如 ${COLOR.DEFAULT_PRIMARY}）`, pref: current };
  const ev = evaluateColor(hex);
  if (!ev.valid) return { ok: false, reason: ev.reason, pref: current };

  const pref: UiPref = {
    v: 1,
    themeColor: hex,
    themeScope: 'global',
    themeId,
    updatedBy: 'teacher',
    updatedAt: new Date().toISOString(),
  };
  try { window.localStorage.setItem(PREF_KEY, JSON.stringify(pref)); } catch { /* 同上 */ }
  window.dispatchEvent(new CustomEvent(PREF_EVENT, { detail: pref }));
  return { ok: true, reason: '已保存，全端即时生效', pref };
}

/** 家长/大屏只读：即使被手工写入脏值也按默认色渲染 */
export function effectiveColor(pref: UiPref): string {
  if (!pref.themeColor) return COLOR.DEFAULT_PRIMARY;
  return normalizeHex(pref.themeColor) ?? COLOR.DEFAULT_PRIMARY;
}
