/** redeem 模块类型定义。 */

export interface Gift {
  id: string;
  name: string;
  type: 'item' | 'honor' | 'activity';
  costBig: number;
  stock: number;
  weeklyLimit: number;
  grades: string[];
  fulfill: 'now' | 'later';
}

export interface GradeRule {
  mergeRatio: number;
  honorRatio: number;
  instantRedeem: boolean;
  gradeKey: string;
}

export interface RedeemInput {
  childId: string;
  giftId: string;
  idempotencyKey?: string;
  // 客户端传来的 costSmall/costBig 一律忽略：服务端重算（INVARIANTS #1/#10）
}
