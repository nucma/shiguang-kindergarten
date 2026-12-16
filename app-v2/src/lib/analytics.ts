import type { Role } from './prefs';

export interface AnalyticsEvent {
  name: string;
  props: Record<string, string | number | boolean>;
  ts: string;
}

declare global {
  interface Window { __sgEvents?: AnalyticsEvent[] }
}

const EVENTS_KEY = 'sg_events';
const MAX = 200;

/** 最小埋点：只记录事件名与非隐私属性；不采孩子姓名、体温、备注等字段 */
export function track(name: string, props: Record<string, string | number | boolean>): void {
  const event: AnalyticsEvent = { name, props, ts: new Date().toISOString() };
  if (!window.__sgEvents) window.__sgEvents = [];
  window.__sgEvents.push(event);
  if (window.__sgEvents.length > MAX) window.__sgEvents = window.__sgEvents.slice(-MAX);
  try {
    const raw = window.localStorage.getItem(EVENTS_KEY);
    const arr: AnalyticsEvent[] = raw ? JSON.parse(raw) : [];
    arr.push(event);
    window.localStorage.setItem(EVENTS_KEY, JSON.stringify(arr.slice(-MAX)));
  } catch { /* 存储不可用不影响埋点内存态 */ }
}

export function trackThemeChanged(source: string, role: Role, color: string): void {
  track('theme_color_changed', { source, role, color, ts: Date.now() });
}

export function trackStampFeedback(enabled: boolean, source: string): void {
  track('stamp_feedback_toggled', { enabled, source, ts: Date.now() });
}
