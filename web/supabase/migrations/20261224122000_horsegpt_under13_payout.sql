-- Money earned by a child under 13 is owed to their linked parent, by name, everywhere earnings are kept (Kinnon rule 17).
-- Learn already marked such earnings "parent" but never said which parent, and marketplace commissions didn't look at age.
-- With no approved parent linked, the money waits; it is never marked payable or paid. Teens are still paid directly.
-- Undo: web/supabase/undo/UNDO_20261224122000_horsegpt_under13_payout.sql

-- A child's birthday decides: "not 18 yet" alone used to read as 13 to 17, so Learn could mark an under-13's money as paid to them.
create or replace function horsegpt.learn_age_group(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when horsegpt.is_under_13_account(p_user)
                or (horsegpt.is_minor_account(p_user) and horsegpt.member_age_group(p_user) <> '13_17') then 'under_13'
              else horsegpt.member_age_group(p_user) end;
$$;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('parent_paid_under_age', '13'::jsonb, false, true, 'What a rider younger than this earns goes to their linked parent. From this age they are paid themselves. 13 is the lowest. A change counts for money not sent yet.', 'integer', 13, 18, null, false, 'Parent is paid for riders under', 'Payouts', 'years old')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value),
       s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key = 'parent_paid_under_age'
on conflict (key) do nothing;

-- Is a parent paid what this member earns? Always under 13, and up to the age set in Admin.
create or replace function horsegpt.parent_paid(p_earner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.learn_age_group(p_earner) = 'under_13', false)
      or (a.age >= 18 and horsegpt.is_minor_account(p_earner))
      or exists (select 1 from horsegpt.accounts x where x.user_id = p_earner and x.adult_on > current_date + make_interval(years => 18 - a.age))
    from (select horsegpt.setting_int('parent_paid_under_age', 13) as age) a;
$$;
revoke all on function horsegpt.parent_paid(uuid) from public, anon, authenticated;

create or replace function horsegpt.payout_person(p_earner uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case
    when not horsegpt.parent_paid(p_earner) then p_earner
    else (select lp.user_id
            from horsegpt_lockbox.guardian_links g
            join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link
            join horsegpt_lockbox.links lm on lm.link_id = g.minor_link
           where lm.user_id = p_earner and g.approved_at is not null and g.ended_at is null
             and horsegpt.account_active(lp.user_id) and not horsegpt.is_minor_account(lp.user_id)
           order by g.approved_at, g.id limit 1)
  end;
$$;
comment on function horsegpt.payout_person(uuid) is 'Who is paid what this member earned: the member, or their first approved parent when parent_paid says so. Null: no parent linked yet.';
revoke all on function horsegpt.payout_person(uuid) from public, anon, authenticated;

alter table horsegpt.affiliate_ledger add column if not exists payee_id uuid;
alter table horsegpt.creator_earnings add column if not exists payee_id uuid;
alter table horsegpt.learn_affiliate_earnings add column if not exists payee_id uuid;
comment on column horsegpt.affiliate_ledger.payee_id is 'Who is paid. Set by the database from the earner''s age and linked parent. Empty: waiting for a parent.';
comment on column horsegpt.creator_earnings.payee_id is 'Who is paid. Set by the database from the earner''s age and linked parent. Empty: waiting for a parent.';
comment on column horsegpt.learn_affiliate_earnings.payee_id is 'Who is paid. Set by the database from the earner''s age and linked parent. Empty: waiting for a parent.';
create index if not exists idx_affiliate_ledger_payee on horsegpt.affiliate_ledger (payee_id, status);
create index if not exists idx_creator_earnings_payee on horsegpt.creator_earnings (payee_id);
create index if not exists idx_learn_affiliate_earnings_payee on horsegpt.learn_affiliate_earnings (payee_id);

-- The one argument is the table's column that names the earner.
create or replace function horsegpt.set_payee()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.payee_id := horsegpt.payout_person((to_jsonb(new) ->> tg_argv[0])::uuid);
  if tg_argv[1] = 'route' then new.payout_route := case when horsegpt.parent_paid((to_jsonb(new) ->> tg_argv[0])::uuid) then 'parent' else 'member' end; end if;
  return new;
end $$;
revoke all on function horsegpt.set_payee() from public, anon, authenticated;
create trigger affiliate_ledger_payee before insert on horsegpt.affiliate_ledger
  for each row execute function horsegpt.set_payee('recipient_id');
create trigger creator_earnings_payee before insert on horsegpt.creator_earnings
  for each row execute function horsegpt.set_payee('creator_id', 'route');
create trigger learn_affiliate_earnings_payee before insert on horsegpt.learn_affiliate_earnings
  for each row execute function horsegpt.set_payee('affiliate_id', 'route');

-- The earnings page says who is paid, by the same rule.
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
         case when horsegpt.parent_paid((select auth.uid())) then 'parent' else 'member' end,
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
         case when horsegpt.parent_paid((select auth.uid())) then 'parent' else 'member' end,
         coalesce(bool_and(e.test_mode), true)
  from horsegpt.creator_earnings e
  where e.creator_id = (select auth.uid()) and horsegpt.is_member();
$function$
;

-- Earnings kept before today get a payee too, the same way.
update horsegpt.affiliate_ledger set payee_id = horsegpt.payout_person(recipient_id) where payee_id is null and status in ('held', 'payable');
update horsegpt.creator_earnings set payee_id = horsegpt.payout_person(creator_id) where payee_id is null and paid_out_at is null;
update horsegpt.learn_affiliate_earnings set payee_id = horsegpt.payout_person(affiliate_id) where payee_id is null and paid_out_at is null;

-- Money not sent yet follows the parent link: when a link is approved or ends, who is owed is worked out again. A share that was
-- cleared for the earlier parent goes back to held, because the checks on it were that parent's own.
create or replace function horsegpt.refresh_payee()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_child uuid := horsegpt.user_of_link(new.minor_link); v_payee uuid;
begin
  if v_child is null then return new; end if;
  v_payee := horsegpt.payout_person(v_child);
  update horsegpt.affiliate_ledger set payee_id = v_payee, status = 'held'
   where recipient_id = v_child and status in ('held', 'payable') and payee_id is distinct from v_payee;
  update horsegpt.creator_earnings set payee_id = v_payee where creator_id = v_child and paid_out_at is null and payee_id is distinct from v_payee;
  update horsegpt.learn_affiliate_earnings set payee_id = v_payee where affiliate_id = v_child and paid_out_at is null and payee_id is distinct from v_payee;
  return new;
end $$;
revoke all on function horsegpt.refresh_payee() from public, anon, authenticated;
create trigger guardian_links_payee after insert or update of approved_at, ended_at, guardian_link, minor_link on horsegpt_lockbox.guardian_links
  for each row execute function horsegpt.refresh_payee();

-- The person being paid can see what they are being paid for.
create policy affiliate_ledger_payee_read on horsegpt.affiliate_ledger for select to authenticated using (payee_id = (select auth.uid()));
create policy creator_earnings_payee_read on horsegpt.creator_earnings for select to authenticated using (payee_id = (select auth.uid()));
create policy learn_affiliate_earnings_payee_read on horsegpt.learn_affiliate_earnings for select to authenticated using (payee_id = (select auth.uid()));

-- Releasing pays what is owed to p_owner, not what p_owner earned. The checks on the payout are the payee's own.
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
  -- A birthday or a parent's closed account since the sale changes who is owed; so the children linked to p_owner are looked at too.
  update horsegpt.affiliate_ledger set payee_id = horsegpt.payout_person(recipient_id)
   where status = 'held' and (payee_id is null or p_owner in (recipient_id, payee_id) or recipient_id in (
     select horsegpt.user_of_link(g.minor_link) from horsegpt_lockbox.guardian_links g join horsegpt_lockbox.links l on l.link_id = g.guardian_link
      where l.user_id = p_owner and g.minor_link is not null and g.approved_at is not null and g.ended_at is null));
  update horsegpt.affiliate_gate2 set stage = 'released' where owner_id = p_owner;
  update horsegpt.affiliate_ledger set status = 'payable'
   where payee_id = p_owner and status = 'held' and hold_until <= now();
  return 'released';
end $$;

create or replace function horsegpt.svc_learn_affiliate_mark_paid_out(p_ids uuid[], p_payout_id text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if char_length(coalesce(p_payout_id, '')) < 3 then raise exception 'Payout id required' using errcode = '22023'; end if;
  update horsegpt.learn_affiliate_earnings set payee_id = horsegpt.payout_person(affiliate_id) where id = any (p_ids) and payout_id is null;
  update horsegpt.learn_affiliate_earnings set payout_id = p_payout_id, paid_out_at = now()
  where id = any (p_ids) and payout_id is null and available_on <= current_date and not test_mode and payee_id is not null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.svc_learn_mark_paid_out(p_ids uuid[], p_payout_id text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if char_length(coalesce(p_payout_id, '')) < 3 then raise exception 'Payout id required' using errcode = '22023'; end if;
  update horsegpt.creator_earnings set payee_id = horsegpt.payout_person(creator_id) where id = any (p_ids) and payout_id is null;
  update horsegpt.creator_earnings set payout_id = p_payout_id, paid_out_at = now()
  where id = any (p_ids) and payout_id is null and available_on <= current_date and not test_mode and payee_id is not null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
