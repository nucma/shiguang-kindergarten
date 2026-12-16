/** v2 轻量账本：独立于 sg_ui_pref，配色永不写入此 key。 */
import { AVATAR_TONES } from '../config/colors';

export const LEDGER_KEY = 'sg_ledger_v2';

export type AttStatus = 'none' | 'ok' | 'late' | 'leave';
export type Throat = 'ok' | 'red' | 'red2' | 'other';
export type Hand = 'ok' | 'rash' | 'cut';

export interface Child { id: string; name: string; tone: string }
export interface AttRecord {
  childId: string; date: string; status: AttStatus; temp: string;
  throat: Throat; hand: Hand; note: string; at: string;
}
export interface LedgerEntry {
  id: string; childId: string; delta: number; reason: string; at: string; void: boolean;
}
export interface LedgerState {
  version: 1;
  children: Child[];
  attendance: AttRecord[];
  ledger: LedgerEntry[];
}

const NAMES = ['陈奕礼', '王小满', '李知遥', '周予安', '苏念', '何乐乐', '林一诺', '郑小舟', '吴桐', '白果', '顾星野', '许清和'];

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function seed(): LedgerState {
  return {
    version: 1,
    children: NAMES.map((name, i) => ({ id: `c${i + 1}`, name, tone: AVATAR_TONES[i % AVATAR_TONES.length] })),
    attendance: [],
    ledger: [],
  };
}

export function loadLedger(): LedgerState {
  try {
    const raw = window.localStorage.getItem(LEDGER_KEY);
    if (!raw) return seed();
    const parsed = JSON.parse(raw) as LedgerState;
    if (parsed?.version !== 1 || !Array.isArray(parsed.children) || !Array.isArray(parsed.attendance) || !Array.isArray(parsed.ledger)) return seed();
    return parsed;
  } catch { return seed(); }
}

export function saveLedger(state: LedgerState): void {
  try { window.localStorage.setItem(LEDGER_KEY, JSON.stringify(state)); } catch { /* 离线降级：内存仍可用 */ }
}

export function getAttendance(state: LedgerState, childId: string, date = todayISO()): AttRecord {
  return state.attendance.find((a) => a.childId === childId && a.date === date) ?? {
    childId, date, status: 'none', temp: '', throat: 'ok', hand: 'ok', note: '', at: '',
  };
}

export function setAttendance(state: LedgerState, childId: string, patch: Partial<AttRecord>, date = todayISO()): LedgerState {
  const current = state.attendance.find((a) => a.childId === childId && a.date === date);
  const next: AttRecord = { ...getAttendance(state, childId, date), ...patch, childId, date };
  const attendance = current
    ? state.attendance.map((a) => (a === current ? next : a))
    : [...state.attendance, next];
  return { ...state, attendance };
}

export function giveFlower(state: LedgerState, childId: string, reason: string): { state: LedgerState; entry: LedgerEntry } {
  const entry: LedgerEntry = {
    id: `l${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
    childId, delta: 1, reason, at: new Date().toISOString(), void: false,
  };
  return { state: { ...state, ledger: [...state.ledger, entry] }, entry };
}

/** 撤销最后一条未作废流水：只改 void 标记，历史可追溯，前后账本一致 */
export function undoLastFlower(state: LedgerState): LedgerState {
  for (let i = state.ledger.length - 1; i >= 0; i--) {
    if (!state.ledger[i].void) {
      return { ...state, ledger: state.ledger.map((e, idx) => (idx === i ? { ...e, void: true } : e)) };
    }
  }
  return state;
}

export function scoreOf(state: LedgerState, childId: string): number {
  return state.ledger.filter((e) => e.childId === childId && !e.void).reduce((n, e) => n + e.delta, 0);
}

export function activeCount(state: LedgerState, date = todayISO()): number {
  return state.attendance.filter((a) => a.date === date && (a.status === 'ok' || a.status === 'late')).length;
}
