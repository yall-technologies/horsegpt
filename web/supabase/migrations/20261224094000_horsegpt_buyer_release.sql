-- A sale can't pay the seller until the buyer says the horse and its checks are good. Changes no member data.
-- Before this, a seller could settle a paid order alone, with no word from the buyer.
-- The rule sits on the order itself, so every way of settling a sale has to pass it.
-- Undo: web/supabase/undo/UNDO_20261224094000_horsegpt_buyer_release.sql

alter table horsegpt.tradingpost_orders
  add column if not exists released_at timestamptz,
  add column if not exists released_by uuid,
  add column if not exists problem_at timestamptz,
  add column if not exists problem_by uuid,
  add column if not exists problem_reason text check (length(problem_reason) <= 1000);
comment on column horsegpt.tradingpost_orders.released_at is 'When the buyer (or an admin after a problem) let the seller be paid. Empty: not yet.';
comment on column horsegpt.tradingpost_orders.problem_at is 'When the buyer or seller reported a problem. While it is set, the sale is frozen until an admin decides.';

create or replace function horsegpt.tradingpost_settle_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from 'settled' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'settled' then return new; end if;
  if new.problem_at is not null then
    raise exception 'HG_FROZEN: a problem is open on this order' using errcode = '22023';
  end if;
  if new.released_at is null then
    raise exception 'HG_NOT_RELEASED: the buyer has not released this order' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists tradingpost_settle_guard on horsegpt.tradingpost_orders;
create trigger tradingpost_settle_guard before insert or update of status on horsegpt.tradingpost_orders
  for each row execute function horsegpt.tradingpost_settle_guard();

-- The order, locked, if the caller is part of it and it is still paid and unsettled. Anyone else is told it doesn't exist.
create or replace function horsegpt.tradingpost_open_order(p_order uuid)
returns horsegpt.tradingpost_orders language plpgsql security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype; v_me uuid := (select auth.uid());
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null or v_me is null or not (v_me in (o.buyer_id, o.seller_id) or horsegpt.is_admin()) then
    raise exception 'HG_NOT_FOUND: order' using errcode = '22023';
  end if;
  if o.status <> 'paid' then
    raise exception 'HG_NOT_PAID: this order is not waiting on a release' using errcode = '22023';
  end if;
  return o;
end $$;

create or replace function horsegpt.tradingpost_release(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype; v_me uuid := (select auth.uid());
begin
  o := horsegpt.tradingpost_open_order(p_order);
  if v_me <> o.buyer_id then
    raise exception 'HG_BUYER_ONLY: only the buyer releases the sale' using errcode = '42501';
  end if;
  if o.problem_at is not null then
    raise exception 'HG_FROZEN: a problem is open on this order' using errcode = '22023';
  end if;
  if o.released_at is not null then return; end if;
  update horsegpt.tradingpost_orders set released_at = now(), released_by = v_me where id = p_order;
  perform horsegpt.audit_write('market.order_release', 'tradingpost_order', p_order::text, null, null, null);
  perform horsegpt.notify(o.seller_id, 'account', 'order_released', 'The buyer released your sale',
    'You can settle it now.', '/market/mine', v_me, 'tradingpost_order', p_order);
end $$;

create or replace function horsegpt.tradingpost_problem(p_order uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype; v_me uuid := (select auth.uid()); v_reason text := btrim(coalesce(p_reason, ''));
begin
  o := horsegpt.tradingpost_open_order(p_order);
  if v_me not in (o.buyer_id, o.seller_id) then
    raise exception 'HG_PARTY_ONLY: only the buyer or seller reports a problem' using errcode = '42501';
  end if;
  if v_reason = '' or length(v_reason) > 1000 then
    raise exception 'HG_REASON: say what is wrong in up to 1000 characters' using errcode = '22023';
  end if;
  if o.problem_at is not null then
    raise exception 'HG_FROZEN: a problem is already open on this order' using errcode = '22023';
  end if;
  update horsegpt.tradingpost_orders set problem_at = now(), problem_by = v_me, problem_reason = v_reason where id = p_order;
  perform horsegpt.audit_write('market.order_problem', 'tradingpost_order', p_order::text, null, null, v_reason);
  perform horsegpt.notify(case when v_me = o.buyer_id then o.seller_id else o.buyer_id end, 'account', 'order_problem',
    'A problem was reported on your sale', 'Nothing is paid out until it is sorted.', '/market/mine', v_me, 'tradingpost_order', p_order);
end $$;

-- An admin ends a problem: release the sale to the seller, or hand it back to the buyer to release. Refunds go through the money ledger.
create or replace function horsegpt.tradingpost_decide(p_order uuid, p_release boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype; v_me uuid := (select auth.uid()); v_who uuid;
begin
  if not horsegpt.is_admin() then
    raise exception 'HG_ADMIN_ONLY' using errcode = '42501';
  end if;
  o := horsegpt.tradingpost_open_order(p_order);
  if v_me in (o.buyer_id, o.seller_id) then
    raise exception 'HG_OWN_ORDER: another admin decides your own sale' using errcode = '42501';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then
    raise exception 'HG_REASON: write why' using errcode = '22023';
  end if;
  update horsegpt.tradingpost_orders set problem_at = null, problem_by = null, problem_reason = null,
    released_at = case when p_release then now() end, released_by = case when p_release then v_me end where id = p_order;
  perform horsegpt.audit_write('market.order_decide', 'tradingpost_order', p_order::text,
    jsonb_build_object('problem', o.problem_reason, 'released_at', o.released_at), jsonb_build_object('released', coalesce(p_release, false)), p_reason);
  foreach v_who in array array[o.buyer_id, o.seller_id] loop
    perform horsegpt.notify(v_who, 'account', 'order_decided', 'A decision was made on your sale',
      case when p_release then 'The sale was released to the seller.' else 'It is back with the buyer to release.' end,
      '/market/mine', v_me, 'tradingpost_order', p_order);
  end loop;
end $$;

revoke all on function horsegpt.tradingpost_settle_guard() from public, anon, authenticated;
revoke all on function horsegpt.tradingpost_open_order(uuid) from public, anon, authenticated;
revoke all on function horsegpt.tradingpost_release(uuid) from public, anon;
revoke all on function horsegpt.tradingpost_problem(uuid, text) from public, anon;
revoke all on function horsegpt.tradingpost_decide(uuid, boolean, text) from public, anon;
grant execute on function horsegpt.tradingpost_release(uuid) to authenticated;
grant execute on function horsegpt.tradingpost_problem(uuid, text) to authenticated;
grant execute on function horsegpt.tradingpost_decide(uuid, boolean, text) to authenticated;
