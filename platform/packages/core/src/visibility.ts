/**
 * @hhf/core · 家长可见性纯函数层
 * 零 DOM / 零 Storage / 零网络；不读时钟、不读环境、不做 I/O，同输入恒同输出。
 *
 * 合并顺序（不可调换）：
 *   1. 园所默认（缺项由保守默认补齐）
 *   2. 班级显式覆盖（仅 hasOwnProperty 且为 boolean 才算显式）
 *   3. 园所锁定项强制取园所值——班级不可覆盖、不可解锁
 *   4. 敏感项闸口：所属模块有效值为关时，敏感项一律 false
 *   5. 硬红线恒 false——园长显式开启亦无效
 *
 * 对应 DECISIONS.md §2.1 的已锁定骨架；四层角色里没有班主任。
 */

import type {
  ModuleKey,
  SensitiveKey,
  RedLineKey,
  VisibilityKey,
  ParentVisibility,
  ClassVisibilityOverride,
  VisibilityLocks,
  ResolvedVisibility,
} from './types.ts';

/** 六个模块级开关（家长只读视图的功能入口）。 */
export const MODULES: readonly ModuleKey[] = [
  'flower',
  'attendance',
  'duty',
  'daily',
  'care',
  'observation',
];

/** SPEC §4A.1 命名兼容别名；与 MODULES 是同一个数组。 */
export const MODULE_KEYS = MODULES;

/** 四个敏感项开关，均依赖各自父模块。 */
export const SENSITIVE_KEYS: readonly SensitiveKey[] = [
  'healthTemp',
  'medicineDetail',
  'absenceReason',
  'observationPhoto',
];

/** 硬红线：永不可通过配置打开，解析结果中恒 false。 */
export const RED_LINES: readonly RedLineKey[] = [
  'otherChildren',
  'classAggregates',
  'writeActions',
  'handovers',
  'danger',
  'roleSwitch',
];

/** SPEC §4A.1 命名兼容别名；与 RED_LINES 是同一个数组。 */
export const RED_LINE_KEYS = RED_LINES;

/** 敏感项 → 所属模块。模块关则敏感项必关。 */
export const SENSITIVE_PARENT: Readonly<Record<SensitiveKey, ModuleKey>> = {
  healthTemp: 'care',
  medicineDetail: 'care',
  absenceReason: 'care',
  observationPhoto: 'observation',
};

/** SPEC §4A.1 命名别名；与 SENSITIVE_PARENT 是同一个对象。 */
export const SENSITIVE_OWNER = SENSITIVE_PARENT;

/** 保守默认：红花/签到/值日/在园动态开；保教/观察关；四敏感项关。 */
export const DEFAULT_VISIBILITY: Readonly<ParentVisibility> = Object.freeze({
  flower: true,
  attendance: true,
  duty: true,
  daily: true,
  care: false,
  observation: false,
  healthTemp: false,
  medicineDetail: false,
  absenceReason: false,
  observationPhoto: false,
});

/** SPEC §4A.1 命名兼容别名；与 DEFAULT_VISIBILITY 是同一个对象。 */
export const CONSERVATIVE_DEFAULT = DEFAULT_VISIBILITY;

/** 四项敏感项默认即被园所锁定；模块本轮不设锁。 */
export const DEFAULT_LOCKS: VisibilityLocks = Object.freeze({
  healthTemp: true,
  medicineDetail: true,
  absenceReason: true,
  observationPhoto: true,
});

/** 是否被锁定：只有敏感项的 true 算锁定，模块键即使误传也忽略。 */
export function isLocked(locks: VisibilityLocks | null | undefined, key: VisibilityKey): boolean {
  return key in SENSITIVE_PARENT && locks?.[key as SensitiveKey] === true;
}

/**
 * 归一化锁集：兼容数组形式（列表内各项视为 true）与对象形式。
 * 非敏感键、false、缺失一律过滤为 false；纯函数，无 I/O。
 */
export function normalizeLocks(raw: unknown): VisibilityLocks {
  const out: Record<SensitiveKey, boolean> = {
    healthTemp: false,
    medicineDetail: false,
    absenceReason: false,
    observationPhoto: false,
  };
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && Object.prototype.hasOwnProperty.call(SENSITIVE_PARENT, item)) {
        out[item as SensitiveKey] = true;
      }
    }
    return out;
  }
  if (raw != null && typeof raw === 'object') {
    const source = raw as Readonly<Record<string, unknown>>;
    for (const key of SENSITIVE_KEYS) out[key] = source[key] === true;
  }
  return out;
}

/** 只有显式写入且为 boolean 才算班级覆盖；缺失=继承，不是 false。 */
function hasExplicitOverride(
  override: Readonly<ClassVisibilityOverride> | null | undefined,
  key: VisibilityKey,
): boolean {
  return override != null
    && Object.prototype.hasOwnProperty.call(override, key)
    && typeof override[key] === 'boolean';
}

/** 单层有效值：锁定 → 园所值；否则显式覆盖 → 覆盖值；否则继承园所值。 */
function effectiveValue(
  org: Readonly<ParentVisibility>,
  override: Readonly<ClassVisibilityOverride> | null | undefined,
  locks: VisibilityLocks | null | undefined,
  key: VisibilityKey,
): boolean {
  if (isLocked(locks, key)) return org[key];
  return hasExplicitOverride(override, key) ? override![key]! : org[key];
}

/**
 * 计算某班的家长可见性最终结果。纯函数，可安全用于前端乐观 UI 与服务端权威校验。
 * 调用方负责 org 的完整性；缺项由 DEFAULT_VISIBILITY 补齐以维持保守默认。
 */
export function resolveVisibility(
  org: Readonly<ParentVisibility>,
  classOverride: Readonly<ClassVisibilityOverride> | null | undefined,
  locks: VisibilityLocks | null | undefined,
): ResolvedVisibility {
  const base: ParentVisibility = { ...DEFAULT_VISIBILITY, ...org };
  const resolved = {} as ResolvedVisibility;

  for (const key of MODULES) {
    resolved[key] = effectiveValue(base, classOverride, locks, key);
  }

  for (const key of SENSITIVE_KEYS) {
    const enabled = effectiveValue(base, classOverride, locks, key);
    // 闸口：模块关时敏感项强制 false，杜绝「模块关但敏感项开」。
    resolved[key] = enabled && resolved[SENSITIVE_PARENT[key]];
  }

  for (const key of RED_LINES) resolved[key] = false;

  return resolved;
}

/**
 * 单班缓存指纹：园所版本.班级版本（缺失侧记 0）。
 * 纯拼接、零哈希、零 Node 依赖；任一版本递增即变，与有效值遍历顺序无关。
 */
export function visibilityVersion(orgVersion: number, classVersion?: number): string {
  return `${orgVersion}.${classVersion ?? 0}`;
}

/** 多娃全局指纹：按 childId 字典序拼接 `${childId}:${orgV}.${classV}`。 */
export function visibilityVersionsByChild(
  scopes: ReadonlyArray<{ childId: string; orgVersion: number; classVersion?: number }>,
): string {
  return [...scopes]
    .sort((a, b) => (a.childId < b.childId ? -1 : a.childId > b.childId ? 1 : 0))
    .map((scope) => `${scope.childId}:${visibilityVersion(scope.orgVersion, scope.classVersion)}`)
    .join('|');
}

/** 模块是否对家长可见。 */
export function isModuleVisible(v: Readonly<ParentVisibility>, key: ModuleKey): boolean {
  return v[key] === true;
}

/** 敏感项是否对家长可见：自身开且所属模块开（双闸口，防绕过）。 */
export function isSensitiveVisible(v: Readonly<ParentVisibility>, key: SensitiveKey): boolean {
  return v[key] === true && isModuleVisible(v, SENSITIVE_PARENT[key]);
}

/** 当前对家长可见的模块列表，顺序与 MODULES 一致。 */
export function visibleModules(v: Readonly<ParentVisibility>): ModuleKey[] {
  return MODULES.filter((key) => v[key] === true);
}
