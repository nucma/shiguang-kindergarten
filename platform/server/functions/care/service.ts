/**
 * care/service.ts · 七类保教记录 CRUD + 归属注入 + 敏感读审计
 * 契约来源：SPEC §3.1/§3.2、DECISIONS §2、INVARIANTS #8
 * 铁律：care_* 不进 ledger、不给花、不参与汇总；交接班/物品代管家长端不可见。
 */
import type { Context } from '../_lib/context.ts';
import { Action, assertCan, requireChildInScope } from '../_lib/authz.ts';
import { AppError, Code } from '../_lib/errors.ts';
import { scoped, stampOrg, clampLimit } from '../_lib/repo.ts';
import type { DbAdapter, BusinessCollection } from '../_lib/repo.ts';
import { audit, AuditAction } from '../_lib/audit.ts';
import { uid } from '../_lib/id.ts';
import { toTable, SENSITIVE_READ, PARENT_INVISIBLE, CHILD_BOUND } from './types.ts';
import type { CareKey } from './types.ts';
/** 家长/口令读时，先做可见性与越界校验。 */
function assertReadable(ctx: Context, key: CareKey): void {
  if ((ctx.role === 'parent' || ctx.scope === 'pin:readonly') && PARENT_INVISIBLE.includes(key)) {
    // 安全事项对家长不可见 → 404，不泄露存在性
    throw new AppError(Code.NOT_FOUND, 'resource not found');
  }
}

/** 带 childId 的读：家长/pin 强制收口到绑定集（repo 已注入，这里再做显式越界检查）。 */
function guardChild(ctx: Context, key: CareKey, childId: string | undefined): string | undefined {
  if (!CHILD_BOUND.includes(key)) return undefined;
  if (!childId) return undefined; // 列表读：归属由 repo 注入，不再按具体 childId
  return requireChildInScope(ctx, childId);
}

/** 列表读：归属条件注入在 scoped()；敏感读额外写 auditLogs。 */
export async function listCare(
  db: DbAdapter, ctx: Context, key: CareKey, query: Record<string, unknown>,
): Promise<unknown[]> {
  assertCan(ctx, Action.CARE_READ);
  assertReadable(ctx, key);
  const childId = guardChild(ctx, key, query.childId ? String(query.childId) : undefined);
  const where: Record<string, unknown> = {};
  if (childId) where.childId = childId;
  if (query.classId) where.classId = String(query.classId);
  if (query.date) where.date = String(query.date);
  if (query.from) where.at = { $gte: String(query.from) };
  if (query.to) where.at = { ...(where.at as object ?? {}), $lte: String(query.to) };

  const table = toTable(key) as BusinessCollection;
  const q = scoped(db, ctx, table, where)
    .orderBy('at', 'desc')
    .limit(clampLimit(query.limit ? Number(query.limit) : undefined));
  const rows = (await q.get()).data;

  if (SENSITIVE_READ.includes(key)) {
    await audit(db, ctx, {
      action: AuditAction.SENSITIVE_READ, result: 'ok',
      target: { care: key, childId: childId ?? null, count: rows.length },
    });
  }
  return rows;
}

/** 详情读：按 id 精确取，仍带归属；敏感读审计。 */
export async function getCare(db: DbAdapter, ctx: Context, key: CareKey, id: string) {
  assertCan(ctx, Action.CARE_READ);
  assertReadable(ctx, key);
  const table = toTable(key) as BusinessCollection;
  const rows = (await scoped(db, ctx, table, { id }).limit(1).get()).data;
  const doc = rows[0] as { childId?: string } | undefined;
  if (!doc) throw new AppError(Code.NOT_FOUND, 'record not found');
  guardChild(ctx, key, doc.childId);
  if (SENSITIVE_READ.includes(key)) {
    await audit(db, ctx, {
      action: AuditAction.SENSITIVE_READ, result: 'ok',
      target: { care: key, id, childId: doc.childId ?? null },
    });
  }
  return doc;
}

/** 新增：仅 teacher 本班；写归属 + 统一 id；不产生任何流水。 */
export async function createCare(
  db: DbAdapter, ctx: Context, key: CareKey, body: Record<string, unknown>,
) {
  assertCan(ctx, Action.CARE_WRITE);
  assertReadable(ctx, key);
  if (CHILD_BOUND.includes(key)) {
    const childId = requireChildInScope(ctx, String(body.childId ?? ''));
    const childRes = await scoped(db, ctx, 'children', { id: childId }).limit(1).get();
    const child = childRes.data[0] as { classId?: string } | undefined;
    if (!child?.classId) throw new AppError(Code.NOT_FOUND, 'child not found');
    if (ctx.role === 'teacher' && !ctx.classIdScope.includes(child.classId)) {
      throw new AppError(Code.FORBIDDEN_CROSS_CLASS, 'class out of scope');
    }
    body = { ...body, classId: child.classId, childId };
  } else if (key === 'handovers') {
    // 班级级：teacher 限定本班
    const classId = String(body.classId ?? '');
    if (!classId || !ctx.classIdScope.includes(classId)) {
      throw new AppError(Code.FORBIDDEN_CROSS_CLASS, 'class out of scope');
    }
  }
  const id = uid(`cr_${key}`);
  const doc = stampOrg(ctx, {
    ...body, id, at: new Date().toISOString(), createdBy: ctx.userId,
  } as Record<string, unknown>);
  await db.collection(toTable(key)).add(doc);
  return doc;
}

/** 更新：先经 scoped 定位归属内的记录，再改；敏感写也留审计。 */
export async function updateCare(
  db: DbAdapter, ctx: Context, key: CareKey, id: string, patch: Record<string, unknown>,
) {
  assertCan(ctx, Action.CARE_WRITE);
  const table = toTable(key) as BusinessCollection;
  const found = (await scoped(db, ctx, table, { id }).limit(1).get()).data[0] as { childId?: string } | undefined;
  if (!found) throw new AppError(Code.NOT_FOUND, 'record not found');
  guardChild(ctx, key, found.childId);
  await scoped(db, ctx, table, { id }).update({ ...patch, updatedAt: new Date().toISOString(), updatedBy: ctx.userId });
  if (SENSITIVE_READ.includes(key)) {
    await audit(db, ctx, { action: AuditAction.SENSITIVE_READ, result: 'ok', target: { care: key, id, op: 'update' } });
  }
  return { id };
}

/** 撤销/删除：care 记录用 deletedAt 软删；不做物理删除，不进 ledger。 */
export async function removeCare(db: DbAdapter, ctx: Context, key: CareKey, id: string) {
  assertCan(ctx, Action.CARE_WRITE);
  const table = toTable(key) as BusinessCollection;
  const found = (await scoped(db, ctx, table, { id }).limit(1).get()).data[0] as { childId?: string } | undefined;
  if (!found) throw new AppError(Code.NOT_FOUND, 'record not found');
  guardChild(ctx, key, found.childId);
  await scoped(db, ctx, table, { id }).update({ deletedAt: new Date().toISOString(), deletedBy: ctx.userId });
  return { id };
}
