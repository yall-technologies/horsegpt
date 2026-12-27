-- Undo of 20261226153000_horsegpt_seller_signup.sql. Put the older web version back first.
-- Saved Stripe accounts stay on pay_accounts. What Stripe last said about them, and who opened them, goes. So do accounts that
-- were set aside: read stripe_past first if any seller has one (their ids are also in the audit log).
create or replace function horsegpt.shop_order_place(p_shop uuid, p_lines jsonb, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.shops%rowtype; b record; v_id uuid; v_ship boolean := coalesce((p ->> 'ship')::boolean, false); v_max integer := horsegpt.setting_int('shop_orders_per_day', 30); v_minor boolean := horsegpt.is_minor_account(v_me); v_card boolean := coalesce((p ->> 'card')::boolean, false); v_no integer;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_shops') then raise exception 'HG_OFF: shops' using errcode = '22023'; end if;
  if v_card and not horsegpt.flag_on('market_card_pay') then raise exception 'HG_OFF: card payments' using errcode = '22023'; end if;
  if v_minor and not horsegpt.flag_on('market_minors') then raise exception 'HG_ADULTS_ONLY: a parent can do this from their own account' using errcode = '42501'; end if;
  if horsegpt.shop_is_mine(p_shop) then raise exception 'HG_OWN_LISTING: this is your own shop' using errcode = '22023'; end if;
  select * into b from horsegpt.shop_basket(p_shop, p_lines, p ->> 'code', v_ship);
  select * into s from horsegpt.shops where id = p_shop for update;
  if not s.open then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if not v_ship and not s.pickup then raise exception 'HG_NO_PICKUP: this shop only ships' using errcode = '22023'; end if;
  if v_ship and char_length(btrim(coalesce(p ->> 'ship_to', ''))) < 10 then raise exception 'HG_NO_ADDRESS: write the address to send it to' using errcode = '22023'; end if;
  if horsegpt.market_num(p ->> 'seen_cents') <> b.total_cents then raise exception 'HG_PRICE_MOVED: the price changed since you opened this' using errcode = '22023'; end if;
  if btrim(coalesce(p ->> 'note', '')) <> '' and horsegpt.market_quiet_me(v_me, s.owner_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if b.total_cents < 1 then v_card := false; end if;
  if (select count(*) from horsegpt.shop_orders o where o.buyer_id = v_me and o.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % orders a day', v_max using errcode = '54000'; end if;
  update horsegpt.shops set next_no = next_no + 1 where id = p_shop returning next_no - 1 into v_no;
  insert into horsegpt.shop_orders (shop_id, number, buyer_id, kind, status, pay_how, pickup, ship_to, note, items_cents, off_cents, ship_cents, total_cents, code_id)
  values (p_shop, v_no, v_me, 'online', case when v_minor then 'waiting_parent' else 'new' end, case when v_card then 'card' else 'direct' end, not v_ship, case when v_ship then left(btrim(p ->> 'ship_to'), 500) end, nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''), b.items_cents, b.off_cents, b.ship_cents, b.total_cents, b.code_id) returning id into v_id;
  perform horsegpt.shop_add_lines(v_id, p_lines);
  if v_minor then
    if horsegpt.market_tell_parents(v_me, 'Your child wants to order from ' || s.name || '. Say yes or no', '/market/parent', v_id) = 0 then raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501'; end if;
  else perform horsegpt.shop_order_start(v_id); end if;
  return v_id;
end $$;
create or replace function horsegpt.shop_order_parent(p_order uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype;
begin
  select * into o from horsegpt.shop_orders where id = p_order for update;
  if o.id is null or horsegpt.guardian_teen_link(o.buyer_id) is null then raise exception 'HG_NOT_PARENT: only a linked parent can answer this' using errcode = '42501'; end if;
  if o.status <> 'waiting_parent' then raise exception 'HG_ANSWERED: this was already answered' using errcode = '22023'; end if;
  if p_yes and not exists (select 1 from horsegpt.shops s where s.id = o.shop_id and s.open and horsegpt.flag_on('market_shops') and horsegpt.account_active(s.owner_id)
       and not exists (select 1 from horsegpt.blocks b where (b.blocker = o.buyer_id and b.blocked = s.owner_id) or (b.blocker = s.owner_id and b.blocked = o.buyer_id))) then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if p_yes then perform horsegpt.shop_order_start(p_order); else update horsegpt.shop_orders set status = 'cancelled' where id = p_order; end if;
  perform horsegpt.audit_write('market.parent_answer', 'shop_order', p_order::text, null, jsonb_build_object('yes', p_yes), null);
  perform horsegpt.notify(o.buyer_id, 'account', 'market_parent', case when p_yes then 'Your parent said yes. Your order is in' else 'Your parent said no to your order' end, null, '/shop/orders', (select auth.uid()), 'shop_order', p_order);
end $$;
create or replace function horsegpt.svc_seller_account_known(p_account text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from horsegpt.pay_accounts a where a.stripe_account_id = p_account) then return true; end if;
  perform horsegpt.tell_staff('webhook_failed', 'seller-' || p_account, 'A payment notice for a seller we don''t know',
    'Stripe account ' || p_account || ' isn''t on our books, so its notices are not counted.', '/admin/dlq');
  return false;
end $$;
drop trigger if exists pay_accounts_kept on horsegpt.pay_accounts;
drop function if exists horsegpt.guard_seller_account(), horsegpt.shop_takes_cards(uuid), horsegpt.bill_takes_cards(uuid), horsegpt.sale_takes_cards(text, uuid), horsegpt.seller_signup_view(uuid), horsegpt.seller_signup_ask(),
  horsegpt.seller_signup_open(uuid, boolean), horsegpt.svc_seller_account(uuid, uuid), horsegpt.svc_seller_status(text, uuid, uuid, text, text[], timestamptz, timestamptz, text),
  horsegpt.svc_seller_save(uuid, text, uuid), horsegpt.svc_seller_opened(uuid), horsegpt.admin_seller_view(uuid), horsegpt.admin_seller_start_over(uuid, text), horsegpt.seller_stuck(uuid), horsegpt.seller_of(uuid), horsegpt.seller_cleared(uuid),
  horsegpt.seller_holder_ok(uuid, uuid), horsegpt.seller_row_of(text);
drop index if exists horsegpt.pay_accounts_stripe_once, horsegpt.pay_accounts_stripe_past;
alter table horsegpt.pay_accounts drop column if exists stripe_state, drop column if exists stripe_needs, drop column if exists stripe_due_at, drop column if exists stripe_asked_at,
  drop column if exists parent_asked_at, drop column if exists opened_by, drop column if exists opened_at, drop column if exists stripe_past, drop column if exists opens_on, drop column if exists opens;
delete from horsegpt.setting_definitions where key in ('seller_opens_per_day', 'seller_recheck_seconds', 'seller_ask_parent_hours', 'seller_country');
delete from horsegpt.system_settings where key in ('seller_opens_per_day', 'seller_recheck_seconds', 'seller_ask_parent_hours', 'seller_country');
delete from horsegpt.feature_flags where key = 'seller_signup';
