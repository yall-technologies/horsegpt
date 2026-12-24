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

CREATE OR REPLACE FUNCTION "horsegpt"."learn_age_group"("p_user" "uuid") RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select case when horsegpt.is_minor_account(p_user) and horsegpt.member_age_group(p_user) <> '13_17' then 'under_13'
              else horsegpt.member_age_group(p_user) end;
$$;

drop function if exists horsegpt.set_payee();
drop function if exists horsegpt.payout_person(uuid);
drop function if exists horsegpt.refresh_payee();
