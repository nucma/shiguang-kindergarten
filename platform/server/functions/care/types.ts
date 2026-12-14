/** care 七集合定义（SPEC §3.1，care.js 七集合，均不进 ledger、不计分）。 */

export const CARE_COLLECTIONS = {
  health: 'care_health',
  medicine: 'care_medicine',
  absence: 'care_absence',
  daily: 'care_daily',
  observations: 'care_observations',
  handovers: 'care_handovers',
  danger: 'care_danger',
} as const;

export type CareKey = keyof typeof CARE_COLLECTIONS;

/** 敏感读：晨检/服药/观察 → 走审计；家长端仅本人孩子可见。 */
export const SENSITIVE_READ: CareKey[] = ['health', 'medicine', 'observations'];
/** 安全事项：交接班/物品代管 → 家长端不可见（DECISIONS §2 补充）。 */
export const PARENT_INVISIBLE: CareKey[] = ['handovers', 'danger'];
/** 有 childId 的集合（handovers 是班级级，无 childId）。 */
export const CHILD_BOUND: CareKey[] = [
  'health', 'medicine', 'absence', 'daily', 'observations', 'danger',
];

export function toTable(key: CareKey): string {
  return CARE_COLLECTIONS[key];
}

export function isCareKey(s: string): s is CareKey {
  return s in CARE_COLLECTIONS;
}
