/**
 * visibility/service.ts · 可见性配置读写业务层（SPEC §4A 权威落点）
 * 配置明文：organizations.parentVisibilityDefault / configs.parentVisibility；
 * parentVisibility 集合只写指纹通知载体，不是真相源。
 * 服务端 authoritative：红线/锁定写入 403 + 审计；未锁定项班级双向覆盖。
 */
import type { Context } from '../_lib/context.ts';
import { assertCan, Action, requireClassInScope } from '../_lib/authz.ts';
import { AppError, Code } from '../_lib/errors.ts';
import { scoped, stampOrg } from '../_lib/repo.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import { audit, auditInTx, AuditAction, deny } from '../_lib/audit.ts';
import {
  DEFAULT_LOCKS, SENSITIVE_PARENT, degradedVisibility, isLocked, isModuleKey,
  isSensitiveKey, isVisibilityKey, normalizeLocks, partitionKeys,
  resolveVisibility, visibilityVersion,
} from '../_lib/visibility.ts';
import type {
  VisibilityConfig, ResolvedVisibility, SensitiveKey, VisibilityLocks,
} from '../_lib/visibility.ts';

interface OrgDefaultDoc {
  version: number; defaults: VisibilityConfig; locks: VisibilityLocks;
  updatedBy: string; updatedAt: string;
}
interface ClassOverrideDoc {
  version: number; values: VisibilityConfig; updatedBy: string; updatedAt: string;
}

export interface WriteVisibilityInput {
  classId?: string;             // 省略 = 园所默认
  config?: Record<string, unknown>;
  locks?: unknown;              // 对象 map：仅四项敏感键；模块键 400 / 红线未知键 403
  reason?: string;
}

export interface VisibilityView {
  classId: string | null;
  config: ResolvedVisibility;
  locked: VisibilityLocks;
  version: number;              // 本层写版本号
  orgVersion: number;
  classVersion: number;
  fingerprint: string;          // orgVersion.classVersion
}

/** 园所默认：从 organizations.parentVisibilityDefault 读，scoped 注入 orgId。 */
async function loadOrgDoc(db: DbAdapter, ctx: Context): Promise<OrgDefaultDoc | null> {
  const res = await scoped(db, ctx, 'organizations', {}).limit(1).get();
  const raw = (res.data[0] as { parentVisibilityDefault?: unknown } | undefined)?.parentVisibilityDefault;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const d = raw as Partial<OrgDefaultDoc>;
  return {
    version: typeof d.version === 'number' ? d.version : 0,
    defaults: (d.defaults ?? {}) as VisibilityConfig,
    locks: normalizeLocks(d.locks),
    updatedBy: String(d.updatedBy ?? ''),
    updatedAt: String(d.updatedAt ?? ''),
  };
}

/** 班级覆盖：configs.parentVisibility，只有显式值、无 locks。 */
async function loadClassDoc(
  db: DbAdapter, ctx: Context, classId: string,
): Promise<ClassOverrideDoc | null> {
  const res = await scoped(db, ctx, 'configs', { classId }).limit(1).get();
  const raw = (res.data[0] as { parentVisibility?: unknown } | undefined)?.parentVisibility;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const d = raw as Partial<ClassOverrideDoc>;
  return {
    version: typeof d.version === 'number' ? d.version : 0,
    values: (d.values ?? {}) as VisibilityConfig,
    updatedBy: String(d.updatedBy ?? ''),
    updatedAt: String(d.updatedAt ?? ''),
  };
}

/** classes 文档主键字段与 ledger/service.ts、import/service.ts 一致，均为 id（非 classId）。 */
async function assertClassExists(db: DbAdapter, ctx: Context, classId: string): Promise<void> {
  const r = await scoped(db, ctx, 'classes', { id: classId }).limit(1).get();
  if (r.data.length === 0) throw new AppError(Code.NOT_FOUND, 'class not found');
}

function parseClassId(raw?: string): string | null {
  if (!raw || raw === 'null' || raw === 'org') return null;
  return raw;
}

/** 解析某班最终可见性；家长读与配置读共用，鉴权由调用方负责。 */
export async function loadResolved(
  db: DbAdapter, ctx: Context, classId: string | null,
): Promise<VisibilityView> {
  const org = await loadOrgDoc(db, ctx);
  const cls = classId ? await loadClassDoc(db, ctx, classId) : null;
  const locks = normalizeLocks(org?.locks ?? DEFAULT_LOCKS);
  // 配置缺失/损坏 → 全关降级 + 审计，不沿用内存旧值（SPEC §4A.5 T11）。
  if (!org || !validStoredConfig(org.defaults)) {
    await audit(db, ctx, {
      action: AuditAction.VISIBILITY_KEY_DENIED, result: 'failed',
      target: { reason: 'org_default_missing_or_corrupt', classId: classId ?? 'org' },
    });
  }
  const config = org && validStoredConfig(org.defaults)
    ? resolveVisibility(org.defaults, cls?.values ?? null, locks)
    : degradedVisibility();
  const orgVersion = org?.version ?? 0;
  const classVersion = cls?.version ?? 0;
  return {
    classId,
    config,
    locked: locks,
    version: classId === null ? orgVersion : classVersion,
    orgVersion,
    classVersion,
    fingerprint: visibilityVersion(orgVersion, classVersion),
  };
}

/** GET：teacher 本班 + 园所默认只读；principal 任意班；pin/家长无权限。 */
export async function readVisibility(
  db: DbAdapter, ctx: Context, classIdArg?: string,
): Promise<VisibilityView> {
  if (ctx.isPin) {
    await deny(db, ctx, AuditAction.VISIBILITY_KEY_DENIED, Code.FORBIDDEN_ROLE,
      'pin token cannot read visibility');
  }
  assertCan(ctx, Action.CONFIG_WRITE);
  let classId = parseClassId(classIdArg);
  if (ctx.role === 'teacher') {
    classId = classId ?? (ctx.classIdScope.length === 1 ? ctx.classIdScope[0] : null);
    if (classId) requireClassInScope(ctx, classId);
    if (classId) await assertClassExists(db, ctx, classId);
  } else if (classId) {
    await assertClassExists(db, ctx, classId);
  }
  const view = await loadResolved(db, ctx, classId);
  await audit(db, ctx, {
    action: AuditAction.SENSITIVE_READ, result: 'ok',
    target: { classId: classId ?? 'org', fingerprint: view.fingerprint },
  });
  return view;
}

/** POST：园所默认仅 principal 可写；teacher 本班；locks 仅园所层可写。 */
export async function writeVisibility(
  db: DbAdapter, ctx: Context, input: WriteVisibilityInput,
): Promise<VisibilityView> {
  if (ctx.isPin) {
    await deny(db, ctx, AuditAction.VISIBILITY_KEY_DENIED, Code.FORBIDDEN_ROLE,
      'pin token cannot write visibility');
  }
  assertCan(ctx, Action.CONFIG_WRITE);
  const classId = parseClassId(input.classId);
  if (ctx.role === 'teacher') {
    if (!classId) {
      await deny(db, ctx, AuditAction.VISIBILITY_KEY_DENIED, Code.FORBIDDEN_ROLE,
        'teacher cannot write org default');
    }
    requireClassInScope(ctx, classId as string);
  } else if (classId) {
    await assertClassExists(db, ctx, classId);
  }

  const { config, redline, unknown } = partitionKeys(input.config ?? {});
  if (redline.length || unknown.length) {
    await audit(db, ctx, {
      action: AuditAction.VISIBILITY_KEY_DENIED, result: '403',
      target: { keys: [...redline, ...unknown], classId: classId ?? 'org' },
    });
    throw new AppError(Code.FORBIDDEN_VISIBILITY_KEY, 'visibility key forbidden');
  }
  if (input.locks !== undefined && (ctx.role !== 'principal' || classId !== null)) {
    await deny(db, ctx, AuditAction.VISIBILITY_KEY_DENIED, Code.FORBIDDEN_VISIBILITY_KEY,
      'locks may only be written at org level by principal');
  }
  if (input.locks !== undefined) {
    const bad = lockInputError(input.locks);
    if (bad === 'module') throw new AppError(Code.INVALID_ARGUMENT, 'module key cannot be locked');
    if (bad === 'invalid') {
      await deny(db, ctx, AuditAction.VISIBILITY_KEY_DENIED, Code.FORBIDDEN_VISIBILITY_KEY,
        'invalid lock key');
    }
  }
  const writtenKeys = Object.keys(config) as (keyof VisibilityConfig)[];
  if (writtenKeys.length === 0) throw new AppError(Code.INVALID_ARGUMENT, 'config required');

  const org = await loadOrgDoc(db, ctx);
  const classBefore = classId ? await loadClassDoc(db, ctx, classId) : null;
  const nextLocks = input.locks === undefined
    ? normalizeLocks(org?.locks ?? DEFAULT_LOCKS)
    : normalizeLocks(input.locks);
  const orgConfig = org?.defaults ?? {};

  // 只收窄仅约束红线/锁定/本人孩子范围：未锁定项班级可双向覆盖（T2/T3/T8）。
  for (const k of writtenKeys) {
    if (classId !== null && isLocked(nextLocks, k)) {
      await deny(db, ctx, AuditAction.VISIBILITY_KEY_DENIED, Code.FORBIDDEN_VISIBILITY_KEY,
        `class cannot change locked key ${k}`);
    }
  }
  // 敏感项闸口由 resolveVisibility 保证；同批次开启父模块时不应误拒。
  const merged = resolveVisibility(
    orgConfig,
    classId === null ? { ...orgConfig, ...config } : { ...(classBefore?.values ?? {}), ...config },
    nextLocks,
  );
  for (const [sensitive, parent] of Object.entries(SENSITIVE_PARENT) as [SensitiveKey, keyof VisibilityConfig][]) {
    if (config[sensitive] === true && !merged[parent]) {
      await deny(db, ctx, AuditAction.VISIBILITY_KEY_DENIED, Code.FORBIDDEN_VISIBILITY_KEY,
        `parent module ${parent} must be visible for ${sensitive}`);
    }
  }

  return db.runTransaction(async (tx) => {
    const txOrg = await loadOrgDoc(tx, ctx);
    const txClass = classId ? await loadClassDoc(tx, ctx, classId) : null;
    const before = classId === null ? (txOrg?.defaults ?? {}) : (txClass?.values ?? {});
    const newValues = { ...before, ...config };
    const newVersion = (classId === null ? (txOrg?.version ?? 0) : (txClass?.version ?? 0)) + 1;
    const resolved = resolveVisibility(
      classId === null ? newValues : (txOrg?.defaults ?? {}),
      classId === null ? null : newValues,
      nextLocks,
    );
    const orgVersion = classId === null ? newVersion : (txOrg?.version ?? 0);
    const classVersion = classId === null ? 0 : newVersion;
    const fingerprint = visibilityVersion(orgVersion, classVersion);
    const now = new Date().toISOString();

    // 权威配置写入（与审计、通知行同一事务）
    if (classId === null) {
      const doc: OrgDefaultDoc = {
        version: newVersion, defaults: newValues, locks: nextLocks,
        updatedBy: ctx.userId, updatedAt: now,
      };
      await scoped(tx, ctx, 'organizations', {}).update({ parentVisibilityDefault: doc });
    } else {
      const doc: ClassOverrideDoc = {
        version: newVersion, values: newValues,
        updatedBy: ctx.userId, updatedAt: now,
      };
      const existing = await scoped(tx, ctx, 'configs', { classId }).limit(1).get();
      if (existing.data.length > 0) {
        await scoped(tx, ctx, 'configs', { classId }).update({ parentVisibility: doc });
      } else {
        await tx.collection('configs').add(stampOrg(ctx, {
          classId, parentVisibility: doc, updatedAt: now, updatedBy: ctx.userId,
        }));
      }
    }
    // 指纹通知行：只推指纹与变更键，不含配置明文。
    const notify = {
      orgId: ctx.orgId, classId, visibilityVersion: fingerprint,
      changedKeys: writtenKeys, updatedBy: ctx.userId, updatedAt: now,
    };
    const notice = await scoped(tx, ctx, 'parentVisibility', { classId }).limit(1).get();
    if (notice.data.length > 0) {
      await scoped(tx, ctx, 'parentVisibility', { classId }).update(notify);
    } else {
      await tx.collection('parentVisibility').add(stampOrg(ctx, notify as Record<string, unknown>));
    }

    const highRisk = writtenKeys.some((k) => isSensitiveKey(k) && config[k] === true)
      || input.locks !== undefined;
    await auditInTx(tx, ctx, {
      action: AuditAction.VISIBILITY_CHANGE, result: 'ok',
      target: {
        scope: classId ?? ctx.orgId,
        action: classId === null ? 'setDefault' : 'setClass',
        keys: writtenKeys, before, after: newValues,
        locked: nextLocks, version: newVersion, reason: input.reason ?? '',
        level: highRisk ? 'high' : 'normal',
      },
    });
    return {
      classId, config: resolved, locked: nextLocks,
      version: newVersion, orgVersion, classVersion, fingerprint,
    };
  });
}

/** 模块键 → 400；红线/未知键/非法值 → 403。仅四项敏感键可锁。 */
function lockInputError(raw: unknown): 'module' | 'invalid' | null {
  if (!Array.isArray(raw) && (!raw || typeof raw !== 'object')) return 'invalid';
  const keys: Array<[string, unknown]> = Array.isArray(raw)
    ? raw.map((k) => [String(k), true])
    : Object.entries(raw);
  if (keys.some(([k]) => isModuleKey(k))) return 'module';
  if (keys.some(([k, v]) => !isSensitiveKey(k) || (v !== true && v !== false))) return 'invalid';
  return null;
}

/** 存储配置合法性：只允许 10 项白名单键与 boolean；否则按损坏降级全关。 */
function validStoredConfig(value: unknown): value is VisibilityConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([k, v]) => isVisibilityKey(k) && typeof v === 'boolean');
}
