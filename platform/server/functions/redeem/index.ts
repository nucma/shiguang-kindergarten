/**
 * redeem 云函数入口 · 兑换 / 撤销兑换
 * 入口只装配：边界校验 → 调 service；成本由服务端重算，body 里的 cost 字段在校验层剥离。
 */
import { createHandler } from '../_lib/handler.ts';
import type { CloudEvent } from '../_lib/handler.ts';
import { workbuddyAdapter } from '../_lib/repo.ts';
import { validateRedeemInput, validateVoidInput } from '../_lib/validate.ts';

const db = workbuddyAdapter();

const routes = {
  'POST /api/v1/redeem': async (ctx, event: CloudEvent) => {
    const { redeem } = await import('./service.ts');
    return redeem(db, ctx, validateRedeemInput(event.body));
  },
  'POST /api/v1/redeem/void': async (ctx, event: CloudEvent) => {
    const { voidRedeem } = await import('./service.ts');
    const v = validateVoidInput(event.body, 'redeemId');
    return voidRedeem(db, ctx, v.id);
  },
};

export const main = createHandler(routes);
