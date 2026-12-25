-- Undoes 20261224122000. An under-13's earnings stop naming their parent. The payee columns stay, so no record is lost.
drop trigger if exists affiliate_ledger_payee on horsegpt.affiliate_ledger;
drop trigger if exists creator_earnings_payee on horsegpt.creator_earnings;
drop trigger if exists learn_affiliate_earnings_payee on horsegpt.learn_affiliate_earnings;
drop trigger if exists guardian_links_payee on horsegpt_lockbox.guardian_links;
drop policy if exists affiliate_ledger_payee_read on horsegpt.affiliate_ledger;
drop policy if exists creator_earnings_payee_read on horsegpt.creator_earnings;
drop policy if exists learn_affiliate_earnings_payee_read on horsegpt.learn_affiliate_earnings;

create or replace function horsegpt.lane4_release_payout(p_owner uuid, p_payout uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_need integer;
declare v_sigs integer;
declare v_ofac text;
begin
  if not horsegpt.lane4_gate2_ready(p_owner) then
    return 'held';
  end if;
  -- The newest screen decides, whoever it names: an older clear one can't hide it.
  select case when s.owner_id = p_owner then s.ofac_status end into v_ofac from horsegpt.payout_screens s
   where s.payout_id = p_payout order by s.created_at desc, s.ofac_status = 'clear' limit 1;
  if v_ofac is distinct from 'clear' then return 'held'; end if;
  v_need := coalesce(horsegpt.commerce_rule_int('payout_dual_key_count'), 2);
  select count(*) into v_sigs from horsegpt.payout_signatures where payout_id = p_payout;
  if v_sigs < v_need then return 'held'; end if;
  update horsegpt.affiliate_gate2 set stage = 'released' where owner_id = p_owner;
  update horsegpt.affiliate_ledger set status = 'payable'
   where recipient_id = p_owner and status = 'held' and hold_until <= now();
  return 'released';
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."svc_learn_affiliate_mark_paid_out"("p_ids" "uuid"[], "p_payout_id" "text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_n int;
begin
  if char_length(coalesce(p_payout_id, '')) < 3 then raise exception 'Payout id required' using errcode = '22023'; end if;
  update horsegpt.learn_affiliate_earnings set payout_id = p_payout_id, paid_out_at = now()
  where id = any (p_ids) and payout_id is null and available_on <= current_date and not test_mode;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."svc_learn_mark_paid_out"("p_ids" "uuid"[], "p_payout_id" "text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_n int;
begin
  if char_length(coalesce(p_payout_id, '')) < 3 then raise exception 'Payout id required' using errcode = '22023'; end if;
  update horsegpt.creator_earnings set payout_id = p_payout_id, paid_out_at = now()
  where id = any (p_ids) and payout_id is null and available_on <= current_date and not test_mode;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

CREATE OR REPLACE FUNCTION horsegpt.learn_my_affiliate_summary()
 RETURNS TABLE(sales integer, earned_cents bigint, pending_cents bigint, available_cents bigint, paid_out_cents bigint, pool_bps integer, tier_bps jsonb, payout_route text, test_only boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select count(*) filter (where x.entry_kind = 'sale')::int,
         coalesce(sum(x.amount_cents), 0),
         coalesce(sum(x.amount_cents) filter (where x.payout_id is null and x.available_on > current_date), 0),
         coalesce(sum(x.amount_cents) filter (where x.payout_id is null and x.available_on <= current_date), 0),
         coalesce(sum(x.amount_cents) filter (where x.payout_id is not null), 0),
         coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'learn_affiliate_pool_bps'), 2000),
         coalesce((select s.value from horsegpt.system_settings s where s.key = 'learn_affiliate_tier_bps'), '[4000, 3000, 2000, 1000]'::jsonb),
         case when horsegpt.learn_age_group((select auth.uid())) = 'under_13' then 'parent' else 'member' end,
         coalesce(bool_and(x.test_mode), true)
  from horsegpt.learn_affiliate_earnings x
  where x.affiliate_id = (select auth.uid()) and horsegpt.is_member();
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
         case when horsegpt.learn_age_group((select auth.uid())) = 'under_13' then 'parent' else 'member' end,
         coalesce(bool_and(e.test_mode), true)
  from horsegpt.creator_earnings e
  where e.creator_id = (select auth.uid()) and horsegpt.is_member();
$function$
;

CREATE OR REPLACE FUNCTION "horsegpt"."learn_age_group"("p_user" "uuid") RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select case when horsegpt.is_minor_account(p_user) and horsegpt.member_age_group(p_user) <> '13_17' then 'under_13'
              else horsegpt.member_age_group(p_user) end;
$$;

drop function if exists horsegpt.set_payee();
drop function if exists horsegpt.payout_person(uuid);
drop function if exists horsegpt.parent_paid(uuid);
drop function if exists horsegpt.refresh_payee();
delete from horsegpt.setting_definitions where key = 'parent_paid_under_age';
delete from horsegpt.system_settings where key = 'parent_paid_under_age';
