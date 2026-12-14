/**
 * @hhf/core · 写命令构造（纯函数，只返回命令对象，不落库、不发网络请求）
 * 契约来源：SPEC §3.3/§4.1/§4.2、server/functions/{ledger,redeem}/types.ts。
 *
 * 关键约束：
 *   - 每条命令必带 idempotencyKey（离线 outbox 与服务端去重的唯一凭据）；
 *   - 载荷中只有「用户意图」，不含 balance / cost / bigOf 等派生值——
 *     服务端权威重算，前端只做乐观投影（INVARIANTS #1/#10）；
 *   - 撤销类命令 retryable=false：失败交人，不自动重放（运行时纪律 #4）。
 */
import type { CommandEnvelope } from './types.ts';
import { iso, uid } from './date.ts';

/** 与 server/functions/ledger/types.ts 的 AddPointsInput 对齐（不含 idempotencyKey，其在信封上）。 */
export interface AddPointsPayload {
  childId: string;
  classId: string;
  delta: number;
  reason: string;
  tags: string[];
  batchId?: string;
  /** 园长代加专用；普通加分不出现此字段。 */
  onBehalfOfClassId?: string;
}

export interface RedeemPayload {
  childId: string;
  giftId: string;
  /** 服务端按 gift + 班级年级重算，任何客户端传值都会被忽略。 */
  readonly costSmall?: never;
}

export interface VoidPayload {
  /** 精确指向原流水/兑换记录，不做「按孩子+理由」模糊匹配。 */
  targetId: string;
  reason: string;
  retryable: false;
}

export type AddPointsCommand = CommandEnvelope<'addPoints', AddPointsPayload>;
export type AddOnBehalfCommand = CommandEnvelope<'addOnBehalf', AddPointsPayload>;
export type RedeemCommand = CommandEnvelope<'redeem', RedeemPayload>;
export type VoidLedgerCommand = CommandEnvelope<'voidLedger', VoidPayload>;
export type VoidRedeemCommand = CommandEnvelope<'voidRedeem', VoidPayload>;
export type WriteCommand = AddPointsCommand | AddOnBehalfCommand | RedeemCommand | VoidLedgerCommand | VoidRedeemCommand;

export interface CommandBase {
  orgId: string;
  operatorId: string;
  /** 可选：注入时间便于测试；默认此刻 UTC。 */
  at?: string;
  /** 可选：客户端生成；缺省时用 uid('idem') 本地生成。 */
  idempotencyKey?: string;
}

function nonEmpty(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${field} must be a non-empty string`);
  }
  return value;
}

function keyOf(base: CommandBase): string {
  if (base.idempotencyKey === undefined) return uid('idem');
  return nonEmpty(base.idempotencyKey, 'idempotencyKey');
}

function envelope<TKind extends string, TPayload>(
  kind: TKind, base: CommandBase, payload: TPayload,
): CommandEnvelope<TKind, TPayload> {
  const at = base.at === undefined ? iso() : iso(base.at); // 统一 UTC ISO；非法时间就地失败
  return {
    kind,
    idempotencyKey: keyOf(base),
    operatorId: nonEmpty(base.operatorId, 'operatorId'),
    orgId: nonEmpty(base.orgId, 'orgId'),
    at,
    payload,
  };
}

export interface AddPointsOptions extends CommandBase {
  childId: string;
  classId: string;
  delta: number;
  reason: string;
  tags?: string[];
  batchId?: string;
}

/** 教师本班加分命令。delta 必须是非零整数朵数，服务端仍会重算与校验。 */
export function buildAddPoints(o: AddPointsOptions): AddPointsCommand {
  if (!Number.isInteger(o.delta) || o.delta === 0) {
    throw new RangeError('delta must be a non-zero integer (small flowers)');
  }
  if (o.tags !== undefined && !Array.isArray(o.tags)) throw new TypeError('tags must be an array');
  const payload: AddPointsPayload = {
    childId: nonEmpty(o.childId, 'childId'),
    classId: nonEmpty(o.classId, 'classId'),
    delta: o.delta,
    reason: nonEmpty(o.reason, 'reason'),
    tags: o.tags ? [...o.tags] : [],
  };
  if (o.batchId !== undefined) payload.batchId = nonEmpty(o.batchId, 'batchId');
  return envelope('addPoints', o, payload);
}

export interface AddOnBehalfOptions extends AddPointsOptions {
  onBehalfOfClassId: string;
}

/** 园长代加命令；独立端点，服务端校验 role=principal 与 onBehalfOfClassId 必填。 */
export function buildAddOnBehalf(o: AddOnBehalfOptions): AddOnBehalfCommand {
  const cmd = envelope('addOnBehalf', o, {
    ...buildAddPoints(o).payload,
    onBehalfOfClassId: nonEmpty(o.onBehalfOfClassId, 'onBehalfOfClassId'),
  });
  return cmd;
}

export interface RedeemOptions extends CommandBase {
  childId: string;
  giftId: string;
}

/** 兑换命令；刻意不接收成本参数，服务端重算 costSmall / 年级开放 / 库存 / 周名额。 */
export function buildRedeem(o: RedeemOptions): RedeemCommand {
  return envelope('redeem', o, {
    childId: nonEmpty(o.childId, 'childId'),
    giftId: nonEmpty(o.giftId, 'giftId'),
  });
}

export interface VoidOptions extends CommandBase {
  /** ledger 流水 id 或 redeems 记录 id。 */
  targetId: string;
  reason: string;
}

/** 撤销加分：软撤（void），永不物理删除；精确按 targetId 定位。 */
export function buildVoidLedger(o: VoidOptions): VoidLedgerCommand {
  return envelope('voidLedger', o, {
    targetId: nonEmpty(o.targetId, 'targetId'),
    reason: nonEmpty(o.reason, 'reason'),
    retryable: false,
  });
}

/** 撤销兑换：服务端事务内 void redeems + void 挂 ledgerId 的那笔 + 还原库存。 */
export function buildVoidRedeem(o: VoidOptions): VoidRedeemCommand {
  return envelope('voidRedeem', o, {
    targetId: nonEmpty(o.targetId, 'targetId'),
    reason: nonEmpty(o.reason, 'reason'),
    retryable: false,
  });
}

/** 乐观 UI 用的投影输入：只从命令里取意图，绝不把客户端算出的余额送服务端。 */
export function commandInput(cmd: WriteCommand): Record<string, unknown> {
  return { ...cmd.payload, idempotencyKey: cmd.idempotencyKey };
}

/** 结构校验：适用于跨进程边界（离线队列反序列化后）的命令信封。 */
export function isWriteCommand(value: unknown): value is WriteCommand {
  if (!value || typeof value !== 'object') return false;
  const c = value as Partial<WriteCommand>;
  return typeof c.kind === 'string'
    && ['addPoints', 'addOnBehalf', 'redeem', 'voidLedger', 'voidRedeem'].includes(c.kind)
    && typeof c.idempotencyKey === 'string' && c.idempotencyKey.length > 0
    && typeof c.operatorId === 'string' && c.operatorId.length > 0
    && typeof c.orgId === 'string' && c.orgId.length > 0
    && typeof c.at === 'string' && !Number.isNaN(Date.parse(c.at))
    && !!c.payload && typeof c.payload === 'object';
}
