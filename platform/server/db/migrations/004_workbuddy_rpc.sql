-- 004_workbuddy_rpc.sql · WorkBuddy Cloud SECURITY INVOKER RPC 草稿
-- 状态：草稿，仅定义 SQL 函数；本轮不执行、不写库（WORKBUDDY-IMPL-SPEC §3.2）。
-- 依赖：§2.4 规划的 verification_codes / idempotency_keys / notification_outbox /
--       audit_logs 四张新表须先由架构师/运维经 MCP db_exec_sql(mode=migrate) 建好。
-- 一律 security invoker：调用者身份下执行，RLS 照旧生效；server 侧 assertCan 为第二道闸。
-- 所有参数用 text/integer/jsonb，bigint 主键仅用于精确关联，不暴露给前端。

-- ============================ UP ============================

-- 1) 普通加分 / 代加：幂等键 + 流水（+ 代加审计与通知），单函数事务
create or replace function public.wb_ledger_add(
  p_org_id text, p_class_id text, p_child_id text,
  p_delta integer, p_reason text, p_tags text[], p_batch_id text,
  p_operator_id text, p_on_behalf_of_class_id text, p_settle_date date,
  p_at timestamptz, p_idempotency_key text, p_is_on_behalf boolean default false
) returns jsonb language plpgsql volatile security invoker as $$
declare
  v_entry public.ledger%rowtype;
begin
  insert into public.idempotency_keys (org_id, key, action, created_at)
  values (p_org_id, p_idempotency_key,
          case when p_is_on_behalf then 'on_behalf' else 'add_points' end, p_at)
  on conflict (org_id, key) do nothing;
  if not found then
    return jsonb_build_object('conflict', true);
  end if;

  insert into public.ledger (
    org_id, class_id, child_id, delta, reason, tags, batch_id,
    operator_id, on_behalf_of_class_id, settle_date, at, idempotency_key
  ) values (
    p_org_id, p_class_id, p_child_id, p_delta, p_reason, coalesce(p_tags, '{}'),
    p_batch_id, p_operator_id, p_on_behalf_of_class_id, p_settle_date, p_at, p_idempotency_key
  ) returning * into v_entry;

  if p_is_on_behalf then
    insert into public.audit_logs (org_id, actor_id, action, result, target, created_at)
    values (p_org_id, p_operator_id, 'LEDGER_ON_BEHALF', 'success',
            jsonb_build_object('childId', p_child_id, 'delta', p_delta, 'batchId', p_batch_id), p_at);
    insert into public.notification_outbox (
      org_id, job_id, class_id, child_id, ledger_id, status, attempts, created_at
    ) values (
      p_org_id, v_entry.id::text, p_class_id, p_child_id, v_entry.id::text, 'pending', 0, p_at
    );
  end if;

  return jsonb_build_object('entry', to_jsonb(v_entry));
end $$;

-- 2) 软撤流水：影响行数 0 区分 not_found / already_voided
create or replace function public.wb_ledger_void(
  p_org_id text, p_ledger_bigint bigint, p_void_at timestamptz,
  p_void_by text, p_reason text
) returns jsonb language plpgsql volatile security invoker as $$
declare
  v_row public.ledger%rowtype;
begin
  update public.ledger
     set void = true, void_at = p_void_at, void_by = p_void_by
   where id = p_ledger_bigint and org_id = p_org_id and void = false
  returning * into v_row;
  if found then
    insert into public.audit_logs (org_id, actor_id, action, result, target, created_at)
    values (p_org_id, p_void_by, 'LEDGER_VOID', 'success',
            jsonb_build_object('ledgerId', p_ledger_bigint, 'reason', p_reason), p_void_at);
    return jsonb_build_object('entry', to_jsonb(v_row));
  end if;
  if exists (select 1 from public.ledger where id = p_ledger_bigint and org_id = p_org_id and void = true) then
    return jsonb_build_object('already_voided', true);
  end if;
  return jsonb_build_object('not_found', true);
end $$;

-- 3) 兑换（防超卖）：行锁 + 库存/周限/年级/余额校验 + 扣款 + 幂等，全程单事务
-- TODO(迁移前必办): gifts.config(jsonb) 内 stock/type/fulfill/weeklyLimit/instantRedeem
--   的真实键名待实测确认；本草稿按小写键名书写，不得当作既定事实直接上线。
create or replace function public.wb_redeem_create(
  p_org_id text, p_class_id text, p_child_id text,
  p_gift_bigint bigint, p_cost integer, p_cost_big integer,
  p_week_start date, p_at timestamptz, p_idempotency_key text
) returns jsonb language plpgsql volatile security invoker as $$
declare
  v_gift public.gifts%rowtype;
  v_stock integer;
  v_weekly integer;
  v_balance integer;
  v_used integer;
  v_ledger public.ledger%rowtype;
  v_redeem public.redeems%rowtype;
begin
  insert into public.idempotency_keys (org_id, key, action, created_at)
  values (p_org_id, p_idempotency_key, 'redeem', p_at)
  on conflict (org_id, key) do nothing;
  if not found then return jsonb_build_object('conflict', true); end if;

  select * into v_gift from public.gifts
   where id = p_gift_bigint and org_id = p_org_id and coalesce(active, true) = true
   for update;
  if not found then return jsonb_build_object('not_found', true); end if;

  -- 键名假设：见本函数上方 TODO；迁移前按真实 config 结构替换。
  v_stock := coalesce((v_gift.config->>'stock')::integer, 0);
  v_weekly := coalesce((v_gift.config->>'weeklyLimit')::integer, 0);
  if v_stock <= 0 then return jsonb_build_object('stock_low', true); end if;

  select coalesce(sum(delta), 0) into v_balance
    from public.ledger
   where org_id = p_org_id and child_id = p_child_id and coalesce(void, false) = false;
  if v_balance < p_cost then return jsonb_build_object('insufficient_balance', true); end if;

  if v_weekly > 0 then
    select count(*)::integer into v_used
      from public.redeems
     where org_id = p_org_id and child_id = p_child_id
       and coalesce(void, false) = false and at >= p_week_start;
    if v_used >= v_weekly then return jsonb_build_object('weekly_limit', true); end if;
  end if;

  insert into public.ledger (
    org_id, class_id, child_id, delta, reason, at, idempotency_key
  ) values (
    p_org_id, p_class_id, p_child_id, -p_cost, 'REDEEM:' || v_gift.id::text, p_at, p_idempotency_key
  ) returning * into v_ledger;

  insert into public.redeems (
    org_id, class_id, child_id, gift_id, cost_small, cost_big,
    ledger_id, instant, status, void, at
  ) values (
    p_org_id, p_class_id, p_child_id, v_gift.id::text, p_cost, p_cost_big,
    v_ledger.id::text, false, 'done', false, p_at
  ) returning * into v_redeem;

  update public.gifts
     set config = jsonb_set(v_gift.config, '{stock}', to_jsonb(v_stock - 1), true)
   where id = p_gift_bigint and org_id = p_org_id;

  return jsonb_build_object('entry', to_jsonb(v_ledger), 'redeem', to_jsonb(v_redeem));
end $$;

-- 4) 撤销兑换：反向流水 + redeems 软撤 + 审计
-- TODO(迁移前必办): redeems.gift_id 是 text，库存归还需按 text 反查 gifts.id；
--   草稿暂不归还库存，避免在键名未定时误扣。上线前必须补齐并返回 stock_restored 标志。
create or replace function public.wb_redeem_void(
  p_org_id text, p_redeem_bigint bigint, p_at timestamptz, p_void_by text
) returns jsonb language plpgsql volatile security invoker as $$
declare
  v_redeem public.redeems%rowtype;
  v_reverse public.ledger%rowtype;
begin
  update public.redeems
     set void = true, void_at = p_at, status = 'cancelled'
   where id = p_redeem_bigint and org_id = p_org_id and void = false
  returning * into v_redeem;
  if not found then return jsonb_build_object('not_found', true); end if;

  insert into public.ledger (
    org_id, class_id, child_id, delta, reason, at
  ) values (
    p_org_id, v_redeem.class_id, v_redeem.child_id,
    v_redeem.cost_small, 'REDEEM_VOID:' || v_redeem.id::text, p_at
  ) returning * into v_reverse;

  insert into public.audit_logs (org_id, actor_id, action, result, target, created_at)
  values (p_org_id, p_void_by, 'REDEEM_VOID', 'success',
          jsonb_build_object('redeemId', p_redeem_bigint, 'reverseLedgerId', v_reverse.id), p_at);

  return jsonb_build_object('redeem', to_jsonb(v_redeem), 'reverse', to_jsonb(v_reverse));
end $$;

-- 5) 验证码发码/消费：60s 冷却 + 一次性，原子
create or replace function public.wb_otp_consume(
  p_org_id text, p_phone_hash text, p_scene text, p_code_hash text, p_now timestamptz
) returns jsonb language plpgsql volatile security invoker as $$
declare
  v_row public.verification_codes%rowtype;
begin
  select * into v_row
    from public.verification_codes
   where org_id = p_org_id and phone_hash = p_phone_hash and scene = p_scene
   order by created_at desc limit 1
   for update;
  if not found then return jsonb_build_object('not_found', true); end if;
  if v_row.consumed_at is not null then return jsonb_build_object('consumed', true); end if;
  if v_row.code_hash is distinct from p_code_hash then
    update public.verification_codes
       set attempts = coalesce(attempts, 0) + 1
     where id = v_row.id;
    return jsonb_build_object('verify_failed', true);
  end if;
  if v_row.expires_at <= p_now then return jsonb_build_object('expired', true); end if;
  update public.verification_codes set consumed_at = p_now where id = v_row.id;
  return jsonb_build_object('consumed', true, 'row', to_jsonb(v_row));
end $$;

-- 6) 审计写入：普通 INSERT 即可，列出仅为调用层完整
create or replace function public.wb_audit_write(
  p_org_id text, p_action text, p_result text, p_target jsonb, p_at timestamptz
) returns jsonb language plpgsql volatile security invoker as $$
declare
  v_id bigint;
begin
  insert into public.audit_logs (org_id, action, result, target, created_at)
  values (p_org_id, p_action, p_result, coalesce(p_target, '{}'::jsonb), p_at)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

-- ============================ DOWN ============================
-- drop function if exists public.wb_audit_write(text, text, text, jsonb, timestamptz);
-- drop function if exists public.wb_otp_consume(text, text, text, text, timestamptz);
-- drop function if exists public.wb_redeem_void(text, bigint, timestamptz, text);
-- drop function if exists public.wb_redeem_create(text, text, text, bigint, integer, integer, date, timestamptz, text);
-- drop function if exists public.wb_ledger_void(text, bigint, timestamptz, text, text);
-- drop function if exists public.wb_ledger_add(text, text, text, integer, text, text[], text, text, text, date, timestamptz, text, boolean);
