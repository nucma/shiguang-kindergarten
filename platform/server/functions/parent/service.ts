/**
 * parent/service.ts · 家长读统一入口的业务层
 * 固定顺序：resolveParentScope（实时绑定∩令牌 scope）→ 逐 childId 精判 → 模块开关 → 敏感字段脱敏。
 * 所有数据读一律经 repo.scoped() 注入 orgId + allowedChildIds；childId 查询参数只定位、不授权。
 */
import type { Context } from '../_lib/context.ts';
import { assertCan, Action } from '../_lib/authz.ts';
import { AppError, Code } from '../_lib/errors.ts';
import { scoped, clampLimit } from '../_lib/repo.ts';
import type { DbAdapter, BusinessCollection } from '../_lib/repo.ts';
import { audit, AuditAction } from '../_lib/audit.ts';
import {
  MODULE_KEYS, SENSITIVE_KEYS, VISIBILITY_KEYS, isModuleKey,
  visibilityVersionsByChild,
} from '../_lib/visibility.ts';
import type { ModuleKey, SensitiveKey, VisibilityKey, ResolvedVisibility } from '../_lib/visibility.ts';
import { loadResolved } from '../visibility/service.ts';
import type { VisibilityView } from '../visibility/service.ts';

export interface ParentScope {
  allowedChildIds: string[];
  allowedKeys: VisibilityKey[];
  allowedModules: ModuleKey[];
  allowedSensitive: SensitiveKey[];
  perChild: Record<string, { classId: string; allowedKeys: VisibilityKey[]; visibilityVersion: string }>;
  visibilityVersion: string;
  tokenScope: 'identity' | 'pin:readonly';
}

function assertParent(ctx: Context): void {
  assertCan(ctx, Action.CARE_READ); // sysAdmin 不进家长明细；pin 的 role 恒 parent
}

/** 每次请求重算：绑定集 ∩ 令牌 scope，逐娃解析；客户端传的 childId/classId/version 一律不参与授权。 */
export async function resolveParentScope(db: DbAdapter, ctx: Context): Promise<ParentScope> {
  assertParent(ctx);
  let candidates = ctx.childIdScope;
  if (!ctx.isPin) {
    const bound = (await scoped(db, ctx, 'parentChild', { parentUserId: ctx.userId }).get()).data;
    const ids = new Set(bound.map((b) => String((b as { childId?: unknown }).childId ?? '')));
    candidates = candidates.filter((c) => ids.has(c));
  }
  const perChild: ParentScope['perChild'] = {};
  const parts: Array<{ childId: string; orgVersion: number; classVersion?: number }> = [];
  for (const childId of candidates) {
    const childRes = await scoped(db, ctx, 'children', { id: childId }).limit(1).get();
    const doc = childRes.data[0] as { classId?: string; active?: boolean } | undefined;
    if (!doc?.classId || doc.active === false) continue;
    const view: VisibilityView = await loadResolved(db, ctx, doc.classId);
    const allowedKeys = VISIBILITY_KEYS.filter((k) => view.config[k] === true);
    perChild[childId] = { classId: doc.classId, allowedKeys, visibilityVersion: view.fingerprint };
    parts.push({ childId, orgVersion: view.orgVersion, classVersion: view.classVersion });
  }
  const childIds = Object.keys(perChild).sort();
  const allowedKeys = childIds.length
    ? perChild[childIds[0]].allowedKeys.filter((k) => childIds.every((c) => perChild[c].allowedKeys.includes(k)))
    : [];
  return {
    allowedChildIds: childIds,
    allowedKeys,
    allowedModules: MODULE_KEYS.filter((k): k is ModuleKey => allowedKeys.includes(k)),
    allowedSensitive: SENSITIVE_KEYS.filter((k): k is SensitiveKey => allowedKeys.includes(k)),
    perChild,
    visibilityVersion: visibilityVersionsByChild(parts),
    tokenScope: ctx.scope,
  };
}

function targetChild(scope: ParentScope, raw?: string): string {
  const childId = raw ? String(raw) : (scope.allowedChildIds.length === 1 ? scope.allowedChildIds[0] : '');
  if (!childId || !scope.allowedChildIds.includes(childId)) {
    throw new AppError(Code.CHILD_OUT_OF_SCOPE, 'child not found');
  }
  return childId;
}

async function rowsOf(
  db: DbAdapter, ctx: Context, table: BusinessCollection,
  childId: string, classId: string, limit: number,
): Promise<Record<string, unknown>[]> {
  return (await scoped(db, ctx, table, { childId, classId })
    .orderBy('date', 'desc').limit(limit).get()).data as Record<string, unknown>[];
}

/** 敏感摘要按台账：已晨检 / 已服药 / 缺勤；不保留任何数值、症状或原因。 */
function mask(table: string, row: Record<string, unknown>, v: ResolvedVisibility): Record<string, unknown> {
  const keep = (keys: string[]): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const k of keys) if (row[k] !== undefined) out[k] = row[k];
    return out;
  };
  if (table === 'attendance' || table === 'care_health') {
    if (v.healthTemp) return row;
    return {
      ...keep(['id', 'date', 'childId']),
      checkedAt: row.checkedAt ?? row.at ?? row.date,
      summary: '已晨检',
    };
  }
  if (table === 'care_medicine') {
    return v.medicineDetail ? row : { ...keep(['id', 'date']), summary: '已服药' };
  }
  if (table === 'care_absence') {
    return v.absenceReason ? row : { ...keep(['id', 'date']), summary: '缺勤' };
  }
  if (table === 'care_observations' && !v.observationPhoto) {
    const { photoKey, photo_key, signedUrl, ...rest } = row; // 正文保留，照片与签名 URL 剥离
    return rest;
  }
  return row;
}

async function loadModuleRows(
  db: DbAdapter, ctx: Context, module: ModuleKey,
  childId: string, view: VisibilityView, limit: number,
): Promise<Record<string, unknown>[]> {
  const classId = view.classId ?? '';
  const v = view.config;
  if (module === 'flower') {
    return (await scoped(db, ctx, 'ledger', { childId, classId, void: false })
      .orderBy('at', 'desc').limit(limit).get()).data as Record<string, unknown>[];
  }
  if (module === 'attendance') {
    return (await rowsOf(db, ctx, 'attendance', childId, classId, limit)).map((r) => mask('attendance', r, v));
  }
  if (module === 'duty') return rowsOf(db, ctx, 'dutyLog', childId, classId, limit);
  if (module === 'daily') return rowsOf(db, ctx, 'care_daily', childId, classId, limit);
  if (module === 'observation') {
    return (await rowsOf(db, ctx, 'care_observations', childId, classId, limit))
      .map((r) => mask('care_observations', r, v));
  }
  // care：三个孩子级集合；handovers / danger 恒不出现（红线）。
  const health = (await rowsOf(db, ctx, 'care_health', childId, classId, limit)).map((r) => mask('care_health', r, v));
  const medicine = (await rowsOf(db, ctx, 'care_medicine', childId, classId, limit)).map((r) => mask('care_medicine', r, v));
  const absence = (await rowsOf(db, ctx, 'care_absence', childId, classId, limit)).map((r) => mask('care_absence', r, v));
  return [...health, ...medicine, ...absence]
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))).slice(0, limit);
}

/** watch 闸门：云 watch 安全规则做不了字段级脱敏，敏感项关时必须拒绝订阅、改走云函数读。 */
export async function assertWatchAllowed(
  db: DbAdapter, ctx: Context, module: string, query: Record<string, unknown> = {},
): Promise<{ childId: string; allowed: true }> {
  if (!isModuleKey(module)) throw new AppError(Code.INVALID_ARGUMENT, 'unknown module');
  const scope = await resolveParentScope(db, ctx);
  const childId = targetChild(scope, query.childId ? String(query.childId) : undefined);
  const view = await loadResolved(db, ctx, scope.perChild[childId].classId);
  if (!view.config[module]) throw new AppError(Code.MODULE_NOT_VISIBLE, 'module not visible');
  const needsMask = (module === 'attendance' && !view.config.healthTemp)
    || (module === 'observation' && !view.config.observationPhoto);
  if (needsMask) {
    await audit(db, ctx, {
      action: AuditAction.VISIBILITY_KEY_DENIED, result: '403',
      target: { watch: module, childId, reason: 'field-level masking required; use cloud function read' },
    });
    throw new AppError(Code.FORBIDDEN_VISIBILITY_KEY,
      'watch denied: sensitive fields must be masked by cloud function');
  }
  return { childId, allowed: true };
}

/** 单模块读：模块关 → MODULE_NOT_VISIBLE(404)，不泄露存在性；敏感项关 → 200 + 脱敏。 */
export async function readModule(
  db: DbAdapter, ctx: Context, module: string, query: Record<string, unknown> = {},
): Promise<unknown> {
  if (!isModuleKey(module)) throw new AppError(Code.INVALID_ARGUMENT, 'unknown module');
  const scope = await resolveParentScope(db, ctx);
  const childId = targetChild(scope, query.childId ? String(query.childId) : undefined);
  const view = await loadResolved(db, ctx, scope.perChild[childId].classId);
  if (!view.config[module]) throw new AppError(Code.MODULE_NOT_VISIBLE, 'module not visible');
  const items = await loadModuleRows(db, ctx, module, childId, view,
    clampLimit(query.limit ? Number(query.limit) : undefined));
  if (module === 'care' || module === 'observation' || (module === 'attendance' && !view.config.healthTemp)) {
    await audit(db, ctx, {
      action: AuditAction.SENSITIVE_READ, result: 'ok',
      target: { module, childId, count: items.length },
    });
  }
  return { childId, classId: view.classId, module, version: view.fingerprint, items };
}

/** 统一入口：关模块整块跳过；多娃时 perChild 仍逐个精判，绝不返回别的班的可见性。 */
export async function readSummary(
  db: DbAdapter, ctx: Context, query: Record<string, unknown> = {},
): Promise<unknown> {
  const scope = await resolveParentScope(db, ctx);
  const childId = targetChild(scope, query.childId ? String(query.childId) : undefined);
  const view = await loadResolved(db, ctx, scope.perChild[childId].classId);
  const limit = clampLimit(query.limit ? Number(query.limit) : undefined);
  const modules: Record<string, boolean> = {};
  const data: Record<string, unknown> = {};
  for (const m of MODULE_KEYS) {
    const visible = view.config[m];
    modules[m] = visible;
    if (visible) data[m] = await loadModuleRows(db, ctx, m, childId, view, limit);
  }
  await audit(db, ctx, {
    action: AuditAction.SENSITIVE_READ, result: 'ok',
    target: { module: 'summary', childId },
  });
  return {
    childId, classId: view.classId, version: view.fingerprint,
    modules, data, perChild: scope.perChild,
  };
}
