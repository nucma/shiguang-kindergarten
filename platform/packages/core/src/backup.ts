/**
 * @hhf/core · 备份 schema 定义与校验（对齐 SPEC §6 迁移路径）
 * 零 DOM / 零 Storage / 零网络：只描述结构、校验入参，不读写 localStorage、不发请求。
 * 兼容 store.js exportJSON()：DB + __media(base64 内联照片)。
 * 明文口令 teacherPin / deviceSeed 不迁移——校验只提示丢弃，绝不回显其值。
 */
import { CARE_COLLECTION_KEYS } from './types.ts';

/** store.js 的 localStorage key 与导出结构版本。 */
export const BACKUP_STORAGE_KEY = 'hhf_kindergarten_v2';
export const BACKUP_SCHEMA_VERSION = 1;

/** 本地集合 → 云端集合（SPEC §6.1；care 七集合键与 types.ts 一致）。 */
export const BACKUP_COLLECTION_MAP = {
  children: 'children',
  ledger: 'ledger',
  attendance: 'attendance',
  dutyLog: 'dutyLog',
  redeems: 'redeems',
  gifts: 'gifts',
  tags: 'tags',
  duties: 'duties',
  config: 'configs',
  ...Object.fromEntries(CARE_COLLECTION_KEYS.map((k) => [k, `care_${k}`])),
} as const;

export interface BackupMeta {
  school?: string;
  className?: string;
  createdAt?: string;
}

export interface BackupRow {
  id: string;
  [key: string]: unknown;
}

export interface LocalBackup {
  version: number;
  meta: BackupMeta;
  children: BackupRow[];
  ledger: BackupRow[];
  attendance?: BackupRow[];
  dutyLog?: BackupRow[];
  redeems?: BackupRow[];
  gifts?: BackupRow[];
  tags?: BackupRow[];
  duties?: BackupRow[];
  config?: Record<string, unknown>;
  care?: Partial<Record<(typeof CARE_COLLECTION_KEYS)[number], BackupRow[]>>;
  /** base64/data URL，键为旧 photo 标识。 */
  __media?: Record<string, string>;
  auth?: { teacherPin?: string; deviceSeed?: string; devices?: BackupRow[] };
  [key: string]: unknown;
}

export type IssueSeverity = 'error' | 'warning';

export interface BackupIssue {
  path: string;
  severity: IssueSeverity;
  code: 'BAD_SHAPE' | 'MISSING_FIELD' | 'BAD_ID' | 'DUPLICATE_ID' | 'BAD_DELTA'
    | 'ORPHAN_LEDGER' | 'BAD_MEDIA' | 'SECRET_DROPPED' | 'UNKNOWN_VERSION';
  message: string;
}

export interface BackupCounts {
  children: number;
  ledger: number;
  attendance: number;
  dutyLog: number;
  redeems: number;
  care: number;
  media: number;
}

export interface BackupValidation {
  valid: boolean;
  issues: BackupIssue[];
  counts: BackupCounts;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function checkRows(
  raw: Record<string, unknown>, field: string, required: boolean,
  issues: BackupIssue[],
): BackupRow[] {
  const value = raw[field];
  if (value === undefined) {
    if (required) issues.push({ path: field, severity: 'error', code: 'MISSING_FIELD', message: `${field} 缺失` });
    return [];
  }
  if (!Array.isArray(value)) {
    issues.push({ path: field, severity: 'error', code: 'BAD_SHAPE', message: `${field} 必须是数组` });
    return [];
  }
  return value as BackupRow[];
}

function checkIds(
  rows: readonly BackupRow[], path: string, issues: BackupIssue[],
): Set<string> {
  const seen = new Set<string>();
  rows.forEach((row, i) => {
    const id = isObject(row) ? row.id : undefined;
    if (typeof id !== 'string' || id === '') {
      issues.push({ path: `${path}[${i}].id`, severity: 'error', code: 'BAD_ID', message: 'id 必须是非空字符串' });
      return;
    }
    if (seen.has(id)) {
      issues.push({ path: `${path}[${i}].id`, severity: 'error', code: 'DUPLICATE_ID', message: `${path} 出现重复 id` });
      return;
    }
    seen.add(id);
  });
  return seen;
}

/** 结构校验 + 导入前对账提示；不修改入参，不做任何 I/O。 */
export function validateBackup(raw: unknown): BackupValidation {
  const issues: BackupIssue[] = [];
  if (!isObject(raw)) {
    return {
      valid: false,
      issues: [{ path: '$', severity: 'error', code: 'BAD_SHAPE', message: '备份必须是对象' }],
      counts: { children: 0, ledger: 0, attendance: 0, dutyLog: 0, redeems: 0, care: 0, media: 0 },
    };
  }
  if (raw.version !== undefined && raw.version !== BACKUP_SCHEMA_VERSION) {
    issues.push({
      path: 'version', severity: 'warning', code: 'UNKNOWN_VERSION',
      message: `备份版本 ${String(raw.version)} 与当前 schema ${BACKUP_SCHEMA_VERSION} 不同`,
    });
  }
  if (raw.meta !== undefined && !isObject(raw.meta)) {
    issues.push({ path: 'meta', severity: 'error', code: 'BAD_SHAPE', message: 'meta 必须是对象' });
  }

  const children = checkRows(raw, 'children', true, issues);
  const ledger = checkRows(raw, 'ledger', true, issues);
  const attendance = checkRows(raw, 'attendance', false, issues);
  const dutyLog = checkRows(raw, 'dutyLog', false, issues);
  const redeems = checkRows(raw, 'redeems', false, issues);
  const childIds = checkIds(children, 'children', issues);
  checkIds(ledger, 'ledger', issues);
  checkIds(attendance, 'attendance', issues);
  checkIds(dutyLog, 'dutyLog', issues);
  checkIds(redeems, 'redeems', issues);

  let careCount = 0;
  const care = raw.care;
  if (care !== undefined) {
    if (!isObject(care)) {
      issues.push({ path: 'care', severity: 'error', code: 'BAD_SHAPE', message: 'care 必须是对象' });
    } else {
      for (const key of CARE_COLLECTION_KEYS) {
        if (care[key] === undefined) continue;
        if (!Array.isArray(care[key])) {
          issues.push({ path: `care.${key}`, severity: 'error', code: 'BAD_SHAPE', message: `care.${key} 必须是数组` });
          continue;
        }
        checkIds(care[key] as BackupRow[], `care.${key}`, issues);
        careCount += (care[key] as BackupRow[]).length;
      }
    }
  }

  ledger.forEach((row, i) => {
    if (!isObject(row)) return;
    if (!Number.isInteger(row.delta)) {
      issues.push({ path: `ledger[${i}].delta`, severity: 'error', code: 'BAD_DELTA', message: 'delta 必须是整数朵数' });
    }
    if (typeof row.childId === 'string' && !childIds.has(row.childId)) {
      issues.push({
        path: `ledger[${i}].childId`, severity: 'warning', code: 'ORPHAN_LEDGER',
        message: '流水指向不存在的孩子，导入时会跳过',
      });
    }
  });

  let mediaCount = 0;
  const media = raw.__media;
  if (media !== undefined) {
    if (!isObject(media)) {
      issues.push({ path: '__media', severity: 'error', code: 'BAD_MEDIA', message: '__media 必须是对象' });
    } else {
      mediaCount = Object.keys(media).length;
      for (const [k, v] of Object.entries(media)) {
        if (typeof v !== 'string' || v.length === 0) {
          issues.push({ path: `__media.${k}`, severity: 'error', code: 'BAD_MEDIA', message: '照片必须是非空 base64 字符串' });
        }
      }
    }
  }

  if (isObject(raw.auth) && (raw.auth.teacherPin !== undefined || raw.auth.deviceSeed !== undefined)) {
    issues.push({
      path: 'auth', severity: 'warning', code: 'SECRET_DROPPED',
      message: '明文口令与设备种子不会迁移，账号需重建',
    });
  }

  return {
    valid: !issues.some((x) => x.severity === 'error'),
    issues,
    counts: {
      children: children.length, ledger: ledger.length,
      attendance: attendance.length, dutyLog: dutyLog.length,
      redeems: redeems.length, care: careCount, media: mediaCount,
    },
  };
}

/** 供 import 云函数边界使用：有 error 直接拒绝，warning 只提示。 */
export class BackupValidationError extends Error {
  readonly issues: BackupIssue[];
  constructor(issues: BackupIssue[]) {
    super(`invalid backup: ${issues.filter((i) => i.severity === 'error').map((i) => i.path).join(', ')}`);
    this.name = 'BackupValidationError';
    this.issues = issues;
  }
}

export function assertValidBackup(raw: unknown): LocalBackup {
  const result = validateBackup(raw);
  if (!result.valid) throw new BackupValidationError(result.issues);
  return raw as LocalBackup;
}
