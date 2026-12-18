/**
 * ledger 云函数入口 · 加分 / 代加(独立端点) / 软撤 / 投影查询
 * 路由证据（SPEC 必做项）：POST /api/v1/ledger/entries
 *                        POST /api/v1/ledger/entries/on-behalf
 * 入口只装配：边界校验 → 调 service → 组装响应，不写业务、不直连 DB 查询。
 */
import { createHandler } from '../_lib/handler.ts';
import type { CloudEvent } from '../_lib/handler.ts';
import { workbuddyAdapter } from '../_lib/repo.ts';
import type { Context } from '../_lib/context.ts';
import {
  validateAddPointsInput, validateOnBehalfInput, validateVoidInput, validateMergeRatio,
  validateLedgerQueryInput,
} from '../_lib/validate.ts';
import * as service from './service.ts';

const db = workbuddyAdapter();

const routes = {
  // 普通加分：仅 teacher 本班（principal 走这里 → 403）
  'POST /api/v1/ledger/entries': async (ctx: Context, event: CloudEvent) =>
    service.addPoints(db, ctx, validateAddPointsInput(event.body)),

  // 代加：独立受控端点，仅 principal，必带 onBehalfOfClassId
  'POST /api/v1/ledger/entries/on-behalf': async (ctx: Context, event: CloudEvent) =>
    service.addOnBehalf(db, ctx, validateOnBehalfInput(event.body)),

  // 软撤留痕：按精确 ledgerId，禁止模糊匹配
  'POST /api/v1/ledger/entries/void': async (ctx: Context, event: CloudEvent) => {
    const v = validateVoidInput(event.body, 'ledgerId');
    return service.voidEntry(db, ctx, v.id, v.reason);
  },

  // 投影查询：余额永不落库，由流水实时算；归属由 service 的 scoped() 注入
  'GET /api/v1/ledger/balance': async (ctx: Context, event: CloudEvent) => {
    const ratio = validateMergeRatio(event.queryString?.mergeRatio) ?? 5;
    return service.projectBalance(db, ctx, String(event.queryString?.childId ?? ''), ratio);
  },

  // 流水查询：JWT 登录态下列表，本地汇总余额；归属由 scoped + 显式 scope 断言收口
  'POST /api/v1/ledger/entries/query': async (ctx: Context, event: CloudEvent) =>
    service.queryEntries(db, ctx, validateLedgerQueryInput(event.body)),
};

export const main = createHandler(routes);
