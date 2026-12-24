-- Undoes 20261223086500. Puts the money functions back as they were, open to any signed-in member again.
create or replace function horsegpt.lane4_barn_pnl(p_owner uuid, p_from date, p_to date)
returns table (horse_uuid uuid, income_cents bigint, expense_cents bigint)
language sql stable security definer set search_path = '' as $$
  select e.horse_uuid,
         coalesce(sum(case when c.kind = 'income' then e.amount_cents else 0 end), 0),
         coalesce(sum(case when c.kind = 'expense' then e.amount_cents else 0 end), 0)
    from horsegpt.barnledger_entries e
    join horsegpt.barnledger_categories c on c.category_key = e.category_key
   where e.owner_id = p_owner
     and e.occurred_on between p_from and p_to
   group by e.horse_uuid;
$$;

create or replace function horsegpt.lane4_tax_package(p_owner uuid, p_year integer)
returns table (category_key text, amount_cents bigint, disclaimer text)
language sql stable security definer set search_path = '' as $$
  select e.category_key, coalesce(sum(e.amount_cents), 0),
         'tax helper is not tax advice'::text
    from horsegpt.barnledger_entries e
   where e.owner_id = p_owner
     and extract(year from e.occurred_on) = p_year
   group by e.category_key;
$$;

create or replace function horsegpt.lane4_reconcile_ledger()
returns table (tx_id uuid, debit_cents bigint, credit_cents bigint, balanced boolean)
language plpgsql volatile security definer set search_path = '' as $$
begin
  SET LOCAL statement_timeout = '5000';
  return query
    select e.tx_id, coalesce(sum(e.debit_cents), 0), coalesce(sum(e.credit_cents), 0),
           coalesce(sum(e.debit_cents), 0) = coalesce(sum(e.credit_cents), 0)
      from horsegpt.ledger_entries e
     group by e.tx_id;
end $$;

create or replace function horsegpt.lane4_bind_downline(p_yalls uuid, p_inviter uuid, p_kind text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if horsegpt.lane4_self_referral(p_yalls, p_inviter) then
    raise exception 'HG_SELF_REFERRAL' using errcode = '22023';
  end if;
  insert into horsegpt.affiliate_downline (member_identity_id, inviter_identity_id, node_kind)
  values (p_yalls, p_inviter, p_kind)
  on conflict (member_identity_id) do nothing
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.lane4_gate2_ready(p_owner uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare g horsegpt.affiliate_gate2%rowtype;
begin
  SET LOCAL statement_timeout = '5000';
  select * into g from horsegpt.affiliate_gate2 where owner_id = p_owner;
  if g.id is null then return false; end if;
  if g.agreement_signed_at is null or g.agreement_version is null then return false; end if;
  if not g.lockbox_tax or not g.kyc_kyb or not g.ofac_clear or not g.admin_qualified then return false; end if;
  if g.hold_until is not null and g.hold_until > now() then return false; end if;
  return true;
end $$;

create or replace function horsegpt.lane4_track_1099(p_owner uuid, p_cents integer)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_year integer := extract(year from now())::integer;
declare v_threshold integer;
declare v_paid integer;
begin
  v_threshold := coalesce(horsegpt.commerce_rule_int('nec_1099_threshold_cents'), 200000);
  insert into horsegpt.affiliate_tax_year (user_id, tax_year, paid_cents, threshold_cents, status)
  values (p_owner, v_year, p_cents, v_threshold, 'under')
  on conflict (user_id, tax_year) do update
    set paid_cents = horsegpt.affiliate_tax_year.paid_cents + excluded.paid_cents,
        threshold_cents = v_threshold;
  select paid_cents into v_paid from horsegpt.affiliate_tax_year
   where user_id = p_owner and tax_year = v_year;
  update horsegpt.affiliate_tax_year
     set status = case when v_paid >= v_threshold then 'over' else 'under' end
   where user_id = p_owner and tax_year = v_year;
  return case when v_paid >= v_threshold then 'over' else 'under' end;
end $$;

CREATE OR REPLACE FUNCTION horsegpt.lane4_release_payout(p_owner uuid, p_payout uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_need integer;
declare v_sigs integer;
declare v_ofac text;
begin
  if not horsegpt.lane4_gate2_ready(p_owner) then
    return 'held';
  end if;
  select s.ofac_status into v_ofac from horsegpt.payout_screens s
   where s.payout_id = p_payout order by s.created_at desc limit 1;
  if v_ofac is distinct from 'clear' then return 'held'; end if;
  v_need := coalesce(horsegpt.commerce_rule_int('payout_dual_key_count'), 2);
  select count(*) into v_sigs from horsegpt.payout_signatures where payout_id = p_payout;
  if v_sigs < v_need then return 'held'; end if;
  update horsegpt.affiliate_gate2 set stage = 'released' where owner_id = p_owner;
  update horsegpt.affiliate_ledger set status = 'payable'
   where recipient_id = p_owner and status = 'held' and hold_until <= now();
  return 'released';
end $function$;

grant execute on function horsegpt.lane1_crm_contact_allowed(uuid, uuid) to authenticated;
grant execute on function horsegpt.lane4_require_idempotency(text, text, uuid) to authenticated;
grant execute on function horsegpt.lane4_coowner_splits(uuid, date) to authenticated;
grant execute on function horsegpt.lane4_share_verified_records(uuid, uuid) to authenticated;
drop function if exists horsegpt.is_self_or_admin(uuid);
