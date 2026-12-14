/**
 * @hhf/core · 时间工具（原样抽取 app/assets/store.js，补边界处理）
 * 零 DOM / 零 Storage / 零网络 / 零第三方依赖。
 *
 * 口径与旧单机版保持一致：
 *   today / nowTime / weekKey / dateAdd 用「本地日历日」；
 *   iso 产出 UTC ISO 8601（INVARIANTS #11：存储统一 UTC，展示层再按园所时区转换）。
 * 边界处理：非法日期一律大声失败（RangeError），不再静默产出 NaN / Invalid Date。
 * uid 支持注入时钟与随机数，便于单测复现；不注入时用 Date.now()/Math.random()。
 */

/** 两位补零；负数保留负号，原版 pad(-1) 会产出 '0-1'，此处修正。 */
export function pad(n: number): string {
  if (!Number.isFinite(n)) throw new RangeError('pad: finite number required');
  const i = Math.trunc(n);
  if (i < 0) return `-${pad(-i)}`;
  return i < 10 ? `0${i}` : String(i);
}

function asDate(d: Date | string | number | undefined, label: string): Date {
  const out = d === undefined
    ? new Date()
    : d instanceof Date ? new Date(d.getTime()) : new Date(d);
  if (Number.isNaN(out.getTime())) throw new RangeError(`${label}: invalid date`);
  return out;
}

/** 本地日历日 YYYY-MM-DD（对应旧版 S.today()）。 */
export function today(d?: Date | string | number): string {
  const x = asDate(d, 'today');
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

/** 本地时分 HH:mm（对应旧版 S.nowTime()）。 */
export function nowTime(d?: Date | string | number): string {
  const x = asDate(d, 'nowTime');
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

/** UTC ISO 8601（对应旧版 S.iso()）。 */
export function iso(d?: Date | string | number): string {
  return asDate(d, 'iso').toISOString();
}

/** 日期加减天数，返回新的 Date（对应旧版 S.dateAdd()）。 */
export function dateAdd(days: number, from?: Date | string | number): Date {
  if (!Number.isFinite(days)) throw new RangeError('dateAdd: finite days required');
  const x = asDate(from, 'dateAdd');
  x.setDate(x.getDate() + days);
  return x;
}

/** 规整为 YYYY-MM-DD；拒绝 2026-02-30 这类会被 Date 自动滚动的伪日期。 */
export function dateKey(value: string): string {
  const s = value.includes('T') ? value.slice(0, 10) : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new RangeError(`dateKey: bad format ${value}`);
  const probe = new Date(`${s}T00:00:00`);
  if (Number.isNaN(probe.getTime()) || today(probe) !== s) {
    throw new RangeError(`dateKey: invalid calendar date ${value}`);
  }
  return s;
}

/** 两日期相差天数（对应旧版 S.daysBetween()）。 */
export function daysBetween(a: string, b: string): number {
  const sa = dateKey(a), sb = dateKey(b);
  const da = new Date(`${sa}T00:00:00`).getTime();
  const db = new Date(`${sb}T00:00:00`).getTime();
  return Math.round((db - da) / 86_400_000);
}

/** 所在自然周的周一（对应旧版 S.weekKey()）。 */
export function weekKey(dstr?: string): string {
  const d = new Date(`${dateKey(dstr ?? today())}T00:00:00`);
  const mondayOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - mondayOffset);
  return today(d);
}

/** JSON 深拷贝（对应旧版 S.clone()）；不可序列化输入大声失败。 */
export function clone<T>(o: T): T {
  if (o === undefined || typeof o === 'function' || typeof o === 'symbol' || typeof o === 'bigint') {
    throw new TypeError('clone: value is not JSON-serializable');
  }
  return JSON.parse(JSON.stringify(o)) as T;
}

export interface UidOptions {
  /** 注入now，便于确定性测试；默认 Date.now()。 */
  now?: number;
  /** 注入 [0,1) 随机数；默认 Math.random()。 */
  random?: number;
}

/** 全端统一 ID 生成（INVARIANTS #12）：uid(prefix)。 */
export function uid(prefix = 'id', options?: UidOptions): string {
  const now = options?.now ?? Date.now();
  const rand = options?.random ?? Math.random();
  if (!Number.isFinite(now) || now < 0) throw new RangeError('uid: invalid now');
  if (!Number.isFinite(rand) || rand < 0 || rand >= 1) throw new RangeError('uid: random must be in [0,1)');
  const suffix = rand.toString(36).slice(2, 7).padEnd(5, '0');
  return `${prefix || 'id'}_${Math.trunc(now).toString(36)}${suffix}`;
}
