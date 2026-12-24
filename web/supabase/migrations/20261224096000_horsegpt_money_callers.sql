-- Money functions now act only for the person calling them, or for an admin. Changes no member data.
-- They took anyone's id from any signed-in member: read their barn books and tax totals, add to their 1099 total,
-- ask to release their payout, or name an inviter for them.
-- Undo: web/supabase/undo/UNDO_20261224096000_horsegpt_money_callers.sql

create or replace function horsegpt.is_self_or_admin(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  -- No signed-in member means the server itself: signed-out visitors can't run any function that asks this.
  select coalesce((select auth.uid()) is null or p_owner = (select auth.uid()) or horsegpt.is_admin(), false);
$$;
revoke all on function horsegpt.is_self_or_admin(uuid) from public, anon, authenticated;

create or replace function horsegpt.lane4_barn_pnl(p_owner uuid, p_from date, p_to date)
returns table(horse_uuid uuid, income_cents bigint, expense_cents bigint)
language sql stable security definer set search_path = '' as $$
  select e.horse_uuid,
         coalesce(sum(case when c.kind = 'income' then e.amount_cents else 0 end), 0),
         coalesce(sum(case when c.kind = 'expense' then e.amount_cents else 0 end), 0)
    from horsegpt.barnledger_entries e
    join horsegpt.barnledger_categories c on c.category_key = e.category_key
   where e.owner_id = p_owner and horsegpt.is_self_or_admin(p_owner)
     and e.occurred_on between p_from and p_to
   group by e.horse_uuid;
$$;

create or replace function horsegpt.lane4_tax_package(p_owner uuid, p_year integer)
returns table(category_key text, amount_cents bigint, disclaimer text)
language sql stable security definer set search_path = '' as $$
  select e.category_key, coalesce(sum(e.amount_cents), 0),
         'tax helper is not tax advice'::text
    from horsegpt.barnledger_entries e
   where e.owner_id = p_owner and horsegpt.is_self_or_admin(p_owner)
     and extract(year from e.occurred_on) = p_year
   group by e.category_key;
$$;

-- Every sale's totals: an admin's view only.
create or replace function horsegpt.lane4_reconcile_ledger()
returns table(tx_id uuid, debit_cents bigint, credit_cents bigint, balanced boolean)
language plpgsql volatile security definer set search_path = '' as $$
begin
  SET LOCAL statement_timeout = '5000';
  return query
    select e.tx_id, coalesce(sum(e.debit_cents), 0), coalesce(sum(e.credit_cents), 0),
           coalesce(sum(e.debit_cents), 0) = coalesce(sum(e.credit_cents), 0)
      from horsegpt.ledger_entries e
     where horsegpt.is_self_or_admin(null)
     group by e.tx_id;
end $$;

-- A member can only add themselves, under the person who really invited them.
create or replace function horsegpt.lane4_bind_downline(p_yalls uuid, p_inviter uuid, p_kind text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if horsegpt.lane4_self_referral(p_yalls, p_inviter) then
    raise exception 'HG_SELF_REFERRAL' using errcode = '22023';
  end if;
  if not horsegpt.is_self_or_admin(p_yalls) then
    raise exception 'HG_FORBIDDEN: only your own invite' using errcode = '42501';
  end if;
  if p_inviter is not null and (select auth.uid()) is not null and not horsegpt.is_admin()
     and not exists (select 1 from horsegpt.accounts a where a.user_id = p_yalls and a.invited_by = p_inviter) then
    raise exception 'HG_FORBIDDEN: that is not who invited you' using errcode = '42501';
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
  if not horsegpt.is_self_or_admin(p_owner) then return false; end if;
  select * into g from horsegpt.affiliate_gate2 where owner_id = p_owner;
  if g.id is null then return false; end if;
  if g.agreement_signed_at is null or g.agreement_version is null then return false; end if;
  if not g.lockbox_tax or not g.kyc_kyb or not g.ofac_clear or not g.admin_qualified then return false; end if;
  if g.hold_until is not null and g.hold_until > now() then return false; end if;
  return true;
end $$;

-- What was paid is counted by the server or an admin. A member can only start their own year at zero, as the wallet page does.
create or replace function horsegpt.lane4_track_1099(p_owner uuid, p_cents integer)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_year integer := extract(year from now())::integer;
declare v_threshold integer;
declare v_paid integer;
begin
  if not horsegpt.is_self_or_admin(p_owner)
     or (p_cents is distinct from 0 and not horsegpt.is_self_or_admin(null)) then
    raise exception 'HG_FORBIDDEN: tax totals' using errcode = '42501';
  end if;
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

-- lane4_release_payout asks lane4_gate2_ready first, so it now answers 'held' for anyone else's payout.

-- Whether a member agreed to be contacted by a business. No screen asks it; the server still can.
revoke execute on function horsegpt.lane1_crm_contact_allowed(uuid, uuid) from authenticated;
