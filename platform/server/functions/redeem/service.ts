/**
 * redeem/service.ts · 兑换业务：兑换与撤销
 * 契约来源：SPEC §3.3/§4.2、INVARIANTS #1/#10
 * 事务边界：ledger + redeems + 库存 同一事务；按 ledgerId 精确对冲；服务端重算 cost。
 */
import type { Context } from '../_lib/context.ts';
import { assertCan, Action, requireChildInScope } from '../_lib/authz.ts';
import { AppError, Code } from '../_lib/errors.ts';
import { stampOrg, scoped } from '../_lib/repo.ts';
import type { DbAdapter } from '../_lib/repo.ts';
import { auditInTx, AuditAction } from '../_lib/audit.ts';
import * as idem from '../_lib/idempotency.ts';
import { uid } from '../_lib/id.ts';
import { balance } from '../_lib/projection.ts';
import type { LedgerEntry } from '../ledger/types.ts';
import type { Gift, GradeRule, RedeemInput } from './types.ts';
import { GRADE_RULES } from '../../../packages/core/src/rules.ts';
import type { GradeKey } from '../../../packages/core/src/types.ts';

/** 服务端权威重算单个礼品的小红花成本：honor 类按年级折扣，乘合成比。 */
export function recomputeCost(gift: Gift, grade: GradeRule): number {
  let big = gift.costBig;
  if (gift.type === 'honor') big = Math.max(1, Math.round(big * grade.honorRatio));
  const cost = big * grade.mergeRatio;
  if (!Number.isInteger(cost) || cost < 0) throw new AppError(Code.INVALID_ARGUMENT, 'bad gift cost');
  return cost;
}

async function loadChildAndGrade(db: DbAdapter, ctx: Context, childId: string) {
  const childRes = await scoped(db, ctx, 'children', { id: childId }).limit(1).get();
  const child = childRes.data[0] as { classId?: string } | undefined;
  if (!child?.classId) throw new AppError(Code.NOT_FOUND, 'child not found');

  const cfgRes = await scoped(db, ctx, 'configs', { classId: child.classId }).limit(1).get();
  const cfg = cfgRes.data[0] as { classLevel?: string; grades?: Record<string, GradeRule> } | undefined;
  const level = cfg?.classLevel ?? 'big';
  // 服务端权威成本必须与 @hhf/core 的分龄规则同源：托/小/中/大 = 3/5/8/10，
  // 荣誉折扣同步取 GRADE_RULES.honorRatio；不再用硬编码 5:1（会让大班少扣一半）。
  const rule = GRADE_RULES[(level as GradeKey) in GRADE_RULES ? (level as GradeKey) : 'big'];
  const base: GradeRule = {
    mergeRatio: rule.mergeRatio, honorRatio: rule.honorRatio,
    instantRedeem: rule.instantRedeem, gradeKey: level,
  };
  const grade: GradeRule = cfg?.grades?.[level]
    ? { ...base, ...cfg.grades[level], gradeKey: level }
    : base;
  return { classId: child.classId, grade };
}

function weekStartUTC(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
}

async function redeemedThisWeek(db: DbAdapter, ctx: Context, giftId: string, weekStart: string): Promise<number> {
  const r = await scoped(db, ctx, 'redeems', { giftId, void: false }).get();
  return (r.data as { at: string }[]).filter(x => (x.at ?? '').slice(0, 10) >= weekStart).length;
}

/** 兑换：ledger(-cost) + redeems + 库存 同一事务，按 ledgerId 精确关联。 */
export async function redeem(db: DbAdapter, ctx: Context, input: RedeemInput) {
  assertCan(ctx, Action.REDEEM_CREATE);
  requireChildInScope(ctx, input.childId);
  if (!input.giftId) throw new AppError(Code.INVALID_ARGUMENT, 'giftId required');

  const key = input.idempotencyKey ?? uid('idem');
  const claim = await idem.claim(db, ctx, key, 'redeem');
  if (!claim.first) return claim.result;

  try {
    const result = await db.runTransaction(async (tx) => {
      const { classId, grade } = await loadChildAndGrade(tx, ctx, input.childId);
      const giftRes = await scoped(tx, ctx, 'gifts', { id: input.giftId }).limit(1).get();
      const gift = giftRes.data[0] as unknown as Gift | undefined;
      if (!gift) throw new AppError(Code.NOT_FOUND, 'gift not found');

      const cost = recomputeCost(gift, grade);
      if (gift.grades?.length && !gift.grades.includes(grade.gradeKey)) {
        throw new AppError(Code.GIFT_NOT_OPEN, 'gift not open for grade');
      }

      const ledgerRows = await scoped(tx, ctx, 'ledger', { childId: input.childId, void: false }).get();
      const bal = balance(ledgerRows.data as unknown as LedgerEntry[], input.childId);
      if (bal < cost) throw new AppError(Code.INSUFFICIENT_BALANCE, `need ${cost - bal} more`);

      if (gift.type === 'item' && gift.stock <= 0) throw new AppError(Code.GIFT_STOCK_LOW, 'stock low');
      if (gift.weeklyLimit > 0) {
        const used = await redeemedThisWeek(tx, ctx, gift.id, weekStartUTC(new Date()));
        if (used >= gift.weeklyLimit) throw new AppError(Code.GIFT_WEEKLY_LIMIT, 'weekly limit reached');
      }

      const at = new Date().toISOString();
      const ledgerId = uid('l');
      await tx.collection('ledger').add(stampOrg(ctx, {
        id: ledgerId, classId, childId: input.childId, delta: -cost,
        reason: `兑换：${gift.name}`, tags: [], operatorId: ctx.userId,
        void: false, at, idempotencyKey: key,
      }));
      const instant = grade.instantRedeem && gift.fulfill === 'now';
      const redeemId = uid('r');
      await tx.collection('redeems').add(stampOrg(ctx, {
        _id: redeemId, id: redeemId, classId, childId: input.childId,
        giftId: gift.id, costSmall: cost, costBig: gift.costBig,
        ledgerId, instant, status: instant ? 'done' : 'pending',
        void: false, at,
      }));
      if (gift.type === 'item') {
        // 条件更新：stock 必须等于读到的值才扣，防并发超卖（上线文 #2）
        const upd = await tx.collection('gifts')
          .where({ orgId: ctx.orgId, id: gift.id, stock: gift.stock })
          .update({ stock: gift.stock - 1 });
        if (upd.updated === 0) throw new AppError(Code.GIFT_STOCK_LOW, 'stock changed, retry');
      }
      await auditInTx(tx, ctx, {
        action: AuditAction.REDEEM_CREATE, result: 'ok',
        target: { redeemId, ledgerId, childId: input.childId, cost },
      });
      return { redeemId, ledgerId, cost, status: instant ? 'done' : 'pending' };
    });
    await idem.complete(db, ctx, key, 'redeem', result);
    return result;
  } catch (e) {
    await idem.release(db, ctx, key, 'redeem');
    throw e;
  }
}

/** 撤销兑换：void redeems + void 挂 ledgerId 的流水 + 还原库存，同一事务。 */
export async function voidRedeem(db: DbAdapter, ctx: Context, redeemId: string) {
  assertCan(ctx, Action.REDEEM_VOID);
  const r = await scoped(db, ctx, 'redeems', { id: redeemId }).limit(1).get();
  const rec = r.data[0] as {
    ledgerId?: string; giftId: string; void: boolean; classId: string; childId: string;
  } | undefined;
  if (!rec) throw new AppError(Code.NOT_FOUND, 'redeem not found');
  if (rec.void) throw new AppError(Code.ALREADY_VOIDED, 'already voided');

  await db.runTransaction(async (tx) => {
    await tx.collection('redeems').where({ orgId: ctx.orgId, id: redeemId }).update({
      void: true, voidAt: new Date().toISOString(), voidBy: ctx.userId,
    });
    if (!rec.ledgerId) throw new AppError(Code.LEDGER_MISMATCH, 'redeem has no ledgerId');
    const l = await tx.collection('ledger').where({ orgId: ctx.orgId, id: rec.ledgerId }).limit(1).get();
    const led = l.data[0] as { void: boolean } | undefined;
    if (!led || led.void) throw new AppError(Code.LEDGER_MISMATCH, 'ledger missing or voided');
    await tx.collection('ledger').where({ orgId: ctx.orgId, id: rec.ledgerId }).update({
      void: true, voidAt: new Date().toISOString(), voidBy: ctx.userId, voidReason: 'void_redeem',
    });
    const gift = await tx.collection('gifts').where({ orgId: ctx.orgId, id: rec.giftId }).limit(1).get();
    const g = gift.data[0] as { type: Gift['type']; stock: number } | undefined;
    if (g?.type === 'item') {
      await tx.collection('gifts').where({ orgId: ctx.orgId, id: rec.giftId })
        .update({ stock: g.stock + 1 });
    }
    await auditInTx(tx, ctx, {
      action: AuditAction.REDEEM_VOID, result: 'ok',
      target: { redeemId, ledgerId: rec.ledgerId, giftId: rec.giftId },
    });
  });
  return { redeemId };
}
