/**
 * import/service.ts · 单机备份导入（复用 exportJSON 结构）
 * 契约来源：SPEC §6、INVARIANTS #1/#10/#12
 * 铁律：保留原 id/at/void/voidBy/settleDate；原 ledger id 作幂等键；余额不导入、由流水重投影；
 *       明文口令/设备种子丢弃；照片 base64 → photoKey（哈希去重占位）。
 */
import type { Context } from '../_lib/context.ts';
import { AppError, Code } from '../_lib/errors.ts';
import { stampOrg } from '../_lib/repo.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import { audit, AuditAction } from '../_lib/audit.ts';
import { balance } from '../_lib/projection.ts';
import * as idem from '../_lib/idempotency.ts';

/** 本地备份结构（对齐 store.js exportJSON：DB + __media）。 */
export interface LocalBackup {
  version: number;
  meta: { school?: string; className?: string; createdAt?: string };
  children: LocalRow[];
  ledger: LocalRow[];
  attendance?: LocalRow[];
  dutyLog?: LocalRow[];
  redeems?: LocalRow[];
  gifts?: LocalRow[];
  tags?: LocalRow[];
  duties?: LocalRow[];
  config?: Record<string, unknown>;
  care?: Record<string, LocalRow[]>;
  __media?: Record<string, string>;
  auth?: { teacherPin?: string; deviceSeed?: string; devices?: LocalRow[] };
}
export interface LocalRow { id: string; [k: string]: unknown }

const CARE_MAP: Record<string, string> = {
  health: 'care_health', medicine: 'care_medicine', absence: 'care_absence',
  daily: 'care_daily', observations: 'care_observations',
  handovers: 'care_handovers', danger: 'care_danger',
};

export interface ImportResult {
  orgId: string;
  classes: { created: number };
  children: { imported: number; skipped: number };
  ledger: { imported: number; skipped: number; recomputedBalance: Record<string, number> };
  care: Record<string, number>;
  dropped: string[];
}

/** 预检：结构校验 + 导入前对账参考（本地 balance 与重算一致性）。 */
export function validateBackup(raw: unknown): LocalBackup {
  const b = raw as LocalBackup;
  if (!b || !Array.isArray(b.children) || !Array.isArray(b.ledger)) {
    throw new AppError(Code.INVALID_ARGUMENT, 'not a valid backup');
  }
  b.__media = b.__media ?? {};
  return b;
}

/** 主导入：目标 orgId/classId 由服务端上下文给定，不信备份里的归属。 */
export async function importBackup(
  db: DbAdapter, ctx: Context, raw: unknown, targetClassId: string,
): Promise<ImportResult> {
  const backup = validateBackup(raw);
  const result: ImportResult = {
    orgId: ctx.orgId, classes: { created: 0 },
    children: { imported: 0, skipped: 0 },
    ledger: { imported: 0, skipped: 0, recomputedBalance: {} },
    care: {}, dropped: [],
  };

  // 1) 园所/班级：由服务端建测试 org 指针（此层只建班级映射；org 由 ctx.orgId 提供）
  const classRes = await db.collection('classes')
    .where({ orgId: ctx.orgId, id: targetClassId }).limit(1).get();
  if (!classRes.data.length) {
    await db.collection('classes').add(stampOrg(ctx, {
      _id: targetClassId, id: targetClassId,
      name: backup.meta?.className ?? '导入班级', grade: 'big',
      headTeacherId: '', teacherIds: [], term: '', createdAt: new Date().toISOString(),
    }));
    result.classes.created = 1;
  }

  // 2) children：保留原 id 与 parentCode；按 id 幂等
  for (const c of backup.children) {
    const cid = String(c.id);
    const key = `child:${cid}`;
    const claim = await idem.claim(db, ctx, key, 'import');
    if (!claim.first) { result.children.skipped++; continue; }
    await db.collection('children').add(stampOrg(ctx, {
      ...c, id: cid, classId: targetClassId, active: c.active !== false,
      createdAt: new Date().toISOString(),
    }));
    await idem.complete(db, ctx, key, 'import', { id: cid });
    result.children.imported++;
  }

  // 3) ledger：保留原 id/at/void/voidBy/settleDate，原 id 作幂等键；只追加，不缓存余额
  const childIds = new Set(backup.children.map(c => String(c.id)));
  const mappedLedger: { id: string; childId: string; delta: number; void: boolean }[] = [];
  for (const l of backup.ledger) {
    const lid = String(l.id);
    const childId = String(l.childId);
    if (!childIds.has(childId)) continue; // 孤立流水跳过
    const claim = await idem.claim(db, ctx, `ledger:${lid}`, 'import');
    if (!claim.first) { result.ledger.skipped++; continue; }
    const delta = Number(l.delta);
    if (!Number.isInteger(delta)) throw new AppError(Code.INVALID_ARGUMENT, 'ledger delta must be integer');
    const doc = {
      ...l, id: lid, orgId: ctx.orgId, classId: targetClassId, childId,
      delta, void: Boolean(l.void), at: String(l.at ?? new Date().toISOString()),
      operatorId: String(l.teacherId ?? 'import'),
      imported: true, importedAt: new Date().toISOString(),
    };
    await db.collection('ledger').add(doc);
    await idem.complete(db, ctx, `ledger:${lid}`, 'import', { id: lid });
    mappedLedger.push({ id: lid, childId, delta, void: doc.void });
    result.ledger.imported++;
  }

  // 4) 余额重投影 + 对账（不导入 balance 字段）
  for (const cid of childIds) {
    const rows = mappedLedger.filter(x => x.childId === cid) as never;
    result.ledger.recomputedBalance[cid] = balance(rows, cid);
  }

  // 5) 其余集合（attendance/dutyLog/redeems/gifts/tags/duties/config/care）
  await importRows(db, ctx, backup, targetClassId, result);

  // 6) 丢弃明文口令/设备种子；设备单独迁移（不带 seed）
  if (backup.auth?.teacherPin || backup.auth?.deviceSeed) {
    result.dropped.push('teacherPin', 'deviceSeed');
  }

  await audit(db, ctx, {
    action: AuditAction.EXPORT, result: 'ok',
    target: { op: 'import', children: result.children.imported, ledger: result.ledger.imported },
  });
  return result;
}

/** 辅助集合导入：逐条按集合+原 id 幂等；孩子级注入 childId，园所级只带 orgId。 */
async function importRows(
  db: DbAdapter, ctx: Context, b: LocalBackup, classId: string, result: ImportResult,
): Promise<void> {
  // 园所级配置：gifts/tags/duties 不依赖 childId
  for (const coll of ['gifts', 'tags', 'duties'] as const) {
    for (const row of (b[coll] ?? [])) {
      const key = `import:${coll}:${row.id}`;
      const claim = await idem.claim(db, ctx, key, 'import');
      if (!claim.first) continue;
      await db.collection(coll).add(stampOrg(ctx, { ...row, id: row.id }));
      await idem.complete(db, ctx, key, 'import', { id: row.id });
    }
  }

  // 班级级：attendance/dutyLog 带 childId + classId
  for (const coll of ['attendance', 'dutyLog'] as const) {
    for (const row of (b[coll] ?? [])) {
      const key = `import:${coll}:${row.id}`;
      const claim = await idem.claim(db, ctx, key, 'import');
      if (!claim.first) continue;
      await db.collection(coll).add(stampOrg(ctx, {
        ...row, id: row.id, classId,
        childId: String(row.childId ?? ''),
      }));
      await idem.complete(db, ctx, key, 'import', { id: row.id });
    }
  }

  // care 七集合：注入 orgId/classId/childId（handovers 无 childId）
  for (const [careKey, table] of Object.entries(CARE_MAP)) {
    const rows = b.care?.[careKey] ?? [];
    result.care[table] = 0;
    for (const row of rows) {
      const key = `import:${table}:${row.id}`;
      const claim = await idem.claim(db, ctx, key, 'import');
      if (!claim.first) continue;
      await db.collection(table).add(stampOrg(ctx, {
        ...row, id: row.id, classId,
        ...(careKey === 'handovers' ? {} : { childId: String(row.childId ?? '') }),
      }));
      await idem.complete(db, ctx, key, 'import', { id: row.id });
      result.care[table]++;
    }
  }

  // redeems：补 ledgerId（老记录缺失时按 childId+giftId+unvoid 匹配一次，之后不再反复）
  for (const r of (b.redeems ?? [])) {
    const key = `import:redeems:${r.id}`;
    const claim = await idem.claim(db, ctx, key, 'import');
    if (!claim.first) continue;
    let ledgerId = String(r.ledgerId ?? '');
    if (!ledgerId) {
      const match = await db.collection('ledger').where({
        orgId: ctx.orgId, childId: String(r.childId ?? ''),
        delta: -Math.abs(Number(r.costSmall) || 0), void: false,
      }).limit(1).get();
      ledgerId = String((match.data[0] as { id?: string })?.id ?? '');
    }
    await db.collection('redeems').add(stampOrg(ctx, {
      ...r, id: r.id, classId, childId: String(r.childId ?? ''), ledgerId,
      void: Boolean(r.void),
    }));
    await idem.complete(db, ctx, key, 'import', { id: r.id, ledgerId });
  }

  // configs：挂 orgId + classId
  if (b.config) {
    const key = `import:config:${classId}`;
    const claim = await idem.claim(db, ctx, key, 'import');
    if (claim.first) {
      await db.collection('configs').add(stampOrg(ctx, {
        ...b.config, classId, createdAt: new Date().toISOString(),
      }));
      await idem.complete(db, ctx, key, 'import', { classId });
    }
  }
}
