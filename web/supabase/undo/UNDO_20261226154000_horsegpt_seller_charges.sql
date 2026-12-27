-- Undo of 20261226154000_horsegpt_seller_charges.sql. Switch seller_signup off and put the older web version back first.
-- Which seller each card page paid goes with the table, so if any page was paid, save horsegpt.seller_charges first. Sales that
-- were paid to a creator's own account stay marked as paid out, so nobody pays them twice.
drop trigger if exists feature_flags_seller_ready on horsegpt.feature_flags;
drop trigger if exists system_settings_seller_answers on horsegpt.system_settings;
CREATE OR REPLACE FUNCTION horsegpt.cash_earnings(p_user uuid)
 RETURNS TABLE(id uuid, cents integer, what text, state text, at timestamp with time zone, ready_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select a.id, a.amount_cents, 'Someone you invited paid for something',
         case when a.status = 'paid' then 'paid' when a.status = 'payable' or a.hold_until <= now() then 'ready' else 'waiting' end, a.created_at, a.hold_until::date
    from horsegpt.affiliate_ledger a where a.payee_id = p_user and a.status in ('held', 'payable', 'paid')
  union all
  select e.id, e.net_cents, e.item_title,
         case when e.paid_out_at is not null then 'paid' when e.available_on <= current_date then 'ready' else 'waiting' end, e.created_at, e.available_on
    from horsegpt.creator_earnings e where e.payee_id = p_user and not e.test_mode
  union all
  select l.id, l.amount_cents, 'Someone you invited paid for something',
         case when l.paid_out_at is not null then 'paid' when l.available_on <= current_date then 'ready' else 'waiting' end, l.created_at, l.available_on
    from horsegpt.learn_affiliate_earnings l where l.payee_id = p_user and not l.test_mode;
$function$
;
CREATE OR REPLACE FUNCTION horsegpt.learn_add_earning(p_creator uuid, p_entry text, p_source text, p_purchase uuid, p_membership uuid, p_buyer uuid, p_title text, p_gross integer, p_ref text, p_test boolean, p_fee_bps integer DEFAULT NULL::integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_bps int := coalesce(p_fee_bps, horsegpt.learn_fee_bps()); v_fee int; v_age text; v_hold int; v_n int;
begin
  v_fee := round(p_gross::numeric * v_bps / 10000)::int;
  v_age := horsegpt.learn_age_group(p_creator);
  v_hold := coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'learn_earnings_hold_days'), 14);
  insert into horsegpt.creator_earnings (creator_id, entry_kind, source_kind, purchase_id, membership_id, buyer_id, item_title,
    gross_cents, platform_fee_bps, platform_fee_cents, net_cents, creator_age_group, payout_route, available_on, test_mode, stripe_ref)
  values (p_creator, p_entry, p_source, p_purchase, p_membership, p_buyer, p_title, p_gross, v_bps, v_fee, p_gross - v_fee,
    v_age, case when v_age = 'under_13' then 'parent' else 'member' end,
    case when p_entry = 'sale' then current_date + v_hold else current_date end, coalesce(p_test, true), p_ref)
  on conflict (stripe_ref) do nothing;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $function$
;
CREATE OR REPLACE FUNCTION horsegpt.learn_my_earnings(p_limit integer DEFAULT 100)
 RETURNS TABLE(id uuid, entry_kind text, source_kind text, item_title text, gross_cents integer, platform_fee_cents integer, net_cents integer, available_on date, status text, test_mode boolean, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select e.id, e.entry_kind, e.source_kind, e.item_title, e.gross_cents, e.platform_fee_cents, e.net_cents, e.available_on,
         case when e.payout_id is not null then 'paid_out' when e.available_on <= current_date then 'available' else 'pending' end,
         e.test_mode, e.created_at
  from horsegpt.creator_earnings e
  where e.creator_id = (select auth.uid()) and horsegpt.is_member()
  order by e.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
$function$
;
CREATE OR REPLACE FUNCTION horsegpt.learn_my_earnings_summary()
 RETURNS TABLE(sales integer, gross_cents bigint, fee_cents bigint, net_cents bigint, pending_cents bigint, available_cents bigint, paid_out_cents bigint, members integer, fee_bps integer, hold_days integer, payout_route text, test_only boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select count(*) filter (where e.entry_kind = 'sale')::int,
         coalesce(sum(e.gross_cents), 0), coalesce(sum(e.platform_fee_cents), 0), coalesce(sum(e.net_cents), 0),
         coalesce(sum(e.net_cents) filter (where e.payout_id is null and e.available_on > current_date), 0),
         coalesce(sum(e.net_cents) filter (where e.payout_id is null and e.available_on <= current_date), 0),
         coalesce(sum(e.net_cents) filter (where e.payout_id is not null), 0),
         (select count(*)::int from horsegpt.learn_memberships m where m.creator_id = (select auth.uid()) and m.status in ('active', 'past_due')),
         horsegpt.learn_fee_bps(),
         coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'learn_earnings_hold_days'), 14),
         case when horsegpt.parent_paid((select auth.uid())) then 'parent' else 'member' end,
         coalesce(bool_and(e.test_mode), true)
  from horsegpt.creator_earnings e
  where e.creator_id = (select auth.uid()) and horsegpt.is_member();
$function$
;
drop function if exists horsegpt.svc_seller_charge_open(text, uuid, uuid, integer), horsegpt.svc_seller_charge_saved(uuid, text), horsegpt.svc_seller_charge_closed(uuid), horsegpt.svc_seller_charges_to_close(integer, uuid[]),
  horsegpt.svc_seller_charge_paid(uuid, text, integer, text, text, text), horsegpt.svc_seller_wait_set(text, integer), horsegpt.seller_charge_view(horsegpt.seller_charges), horsegpt.seller_charge_good(horsegpt.seller_charges),
  horsegpt.seller_of_sale(text, uuid), horsegpt.guard_seller_switch(), horsegpt.guard_seller_answers(), horsegpt.seller_switch_problem(), horsegpt.seller_parts_missing(), horsegpt.seller_answer(text);
drop index if exists horsegpt.creator_earnings_seller_charge;
alter table horsegpt.creator_earnings drop column if exists seller_charge_id, drop column if exists card_cost_cents;
alter table horsegpt.pay_accounts drop column if exists payout_wait_on, drop column if exists payout_wait_days;
delete from core.node_sources where home_table = 'seller_charges';
drop table if exists horsegpt.seller_charges;
delete from horsegpt.setting_definitions where key in ('seller_costs_paid_by', 'seller_creator_wait', 'seller_card_fee_bps', 'seller_card_fee_cents', 'seller_checkout_minutes');
delete from horsegpt.system_settings where key in ('seller_costs_paid_by', 'seller_creator_wait', 'seller_card_fee_bps', 'seller_card_fee_cents', 'seller_checkout_minutes');
