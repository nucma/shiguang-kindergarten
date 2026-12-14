/** ledger 模块类型定义（与 SPEC §3.1 ledger 表字段对齐）。 */

export interface LedgerEntry {
  _id?: string;
  id: string;                    // uid('l') 统一生成（INVARIANTS #12）
  orgId: string;
  classId: string;
  childId: string;
  delta: number;                 // 小红花整数，可负（兑换扣款）
  reason: string;
  tags: string[];
  batchId?: string;
  operatorId: string;            // 实际操作人 userId
  onBehalfOfClassId?: string;    // 代加：被加的班（仅此字段非空即为代加）
  notifiedAt?: string;           // 代加通知投递时间
  notifyStatus?: 'pending' | 'sent' | 'failed';
  idempotencyKey?: string;
  void: boolean;                 // 软撤标志，永不物理删除（INVARIANTS #2）
  voidAt?: string;
  voidBy?: string;
  voidReason?: string;
  at: string;                    // UTC ISO 8601
  settleDate?: string;           // 自动结算归属日
}

export interface AddPointsInput {
  childId: string;
  classId: string;
  delta: number;
  reason: string;
  tags?: string[];
  batchId?: string;
  idempotencyKey?: string;
}

export interface OnBehalfInput extends AddPointsInput {
  onBehalfOfClassId: string;     // 必填
}

/** 流水查询入参：全部可选；orgId/ownerId/role 不接受，归属只从令牌取。 */
export interface LedgerQueryInput {
  childId?: string;
  classId?: string;
  since?: string;                // ISO 8601，校验后规范为 UTC Z 毫秒串
  limit?: number;
}
