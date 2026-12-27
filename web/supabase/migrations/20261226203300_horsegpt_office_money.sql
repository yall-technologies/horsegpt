-- Paying riders and closing the books: one check per person across classes, what is claimed or voided, a settlement that balances to the cent, and who was paid enough for tax paperwork.
-- Records only. No money moves in the app. Additive. Undo: supabase/undo/UNDO_20261226203300_horsegpt_office_money.sql

create table if not exists horsegpt.payout_checks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  payee_key text not null check (char_length(payee_key) between 1 and 200),
  payee_name text not null check (char_length(btrim(payee_name)) between 1 and 120),
  payee_profile_id uuid references horsegpt.profiles (id) on delete set null,
  amount_cents bigint not null check (amount_cents > 0),
  method text not null default 'check' check (method in ('check', 'cash', 'other')),
  check_no text check (char_length(check_no) <= 30),
  status text not null default 'paid' check (status in ('paid', 'claimed', 'void')),
  paid_at timestamptz not null default now(),
  claimed_at timestamptz,
  void_at timestamptz,
  void_reason text check (char_length(void_reason) <= 300),
  client_uuid uuid unique,
  recorded_by uuid references auth.users (id) on delete set null default auth.uid()
);
create index if not exists payout_checks_event_idx on horsegpt.payout_checks (event_id, payee_key);
create unique index if not exists payout_checks_no_idx on horsegpt.payout_checks (event_id, check_no) where check_no is not null and status <> 'void';
comment on table horsegpt.payout_checks is 'Prize money the office handed over: to whom, how much, how, and whether it was cashed. A record only.';
alter table horsegpt.payout_checks enable row level security;
alter table horsegpt.payout_checks force row level security;
create policy payout_checks_read on horsegpt.payout_checks for select to authenticated
  using (((select auth.uid()) is not null and horsegpt.can_run_event(event_id)) or (payee_profile_id is not null and horsegpt.owns_profile(payee_profile_id)));
revoke all on horsegpt.payout_checks from public, anon, authenticated;
grant select on horsegpt.payout_checks to authenticated;
grant select, insert, update, delete on horsegpt.payout_checks to service_role;

create or replace function horsegpt.payee_key(p_profile uuid, p_name text)
returns text language sql immutable set search_path = '' as $$ select coalesce(p_profile::text, nullif(lower(btrim(p_name)), '')); $$;

-- What each person won across the event's official results, what they were handed, and what is left. A corrected result changes what is left, never what was paid.
create or replace function horsegpt.payouts_due(p_event uuid)
returns table (payee_key text, payee_name text, payee_profile_id uuid, won_cents bigint, paid_cents bigint, due_cents bigint, lines jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  return query
    with won as (
      select coalesce(horsegpt.payee_key(rp.payee_profile_id, rp.payee_name), 'unnamed:' || rp.id::text) k, rp.payee_name nm, rp.payee_profile_id pid, rp.amount_cents amt,
             jsonb_build_object('payout', rp.id, 'role', rp.payee_role, 'class', c.name, 'division', r.division, 'place', r.place, 'horse', r.horse_name, 'cents', rp.amount_cents, 'rework', c.needs_rework) line
        from horsegpt.result_payouts rp join horsegpt.results r on r.id = rp.result_id join horsegpt.classes c on c.id = r.class_id
       where r.event_id = p_event and r.status in ('official', 'corrected') and rp.amount_cents > 0),
    w as (select k, max(nm) nm, min(pid::text)::uuid pid, sum(amt) amt, jsonb_agg(line order by line ->> 'class', line ->> 'place') lines from won group by k),
    p as (select x.payee_key k, max(x.payee_name) nm, min(x.payee_profile_id::text)::uuid pid, sum(x.amount_cents) amt from horsegpt.payout_checks x where x.event_id = p_event and x.status <> 'void' group by x.payee_key)
    select coalesce(w.k, p.k), coalesce(w.nm, p.nm), coalesce(w.pid, p.pid), coalesce(w.amt, 0)::bigint, coalesce(p.amt, 0)::bigint, (coalesce(w.amt, 0) - coalesce(p.amt, 0))::bigint, coalesce(w.lines, '[]'::jsonb)
      from w full join p on p.k = w.k order by 6 desc, 2;
end $$;

create or replace function horsegpt.payout_pay(p_event uuid, p_payee text, p_cents bigint, p_method text, p_check_no text default null, p_client uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare d record; v_id uuid;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('payouts:' || p_event::text, 0)); -- one payment at a time, so a double tap finds the first
  if p_client is not null then
    select x.id into v_id from horsegpt.payout_checks x where x.client_uuid = p_client and x.event_id = p_event;
    if v_id is not null then return v_id; end if;
  end if;
  select * into d from horsegpt.payouts_due(p_event) x where x.payee_key = p_payee;
  if not found or d.payee_name is null then raise exception 'HG_NO_NAME: type who gets this money first' using errcode = '22023'; end if;
  if d.lines @> '[{"rework": true}]' then raise exception 'HG_REWORK: a class changed. Work out its placings again first' using errcode = '22023'; end if;
  if p_cents is null or p_cents <= 0 or p_cents > d.due_cents then raise exception 'HG_TOO_MUCH: % cents are left to pay', d.due_cents using errcode = '22023'; end if;
  insert into horsegpt.payout_checks (event_id, payee_key, payee_name, payee_profile_id, amount_cents, method, check_no, status, claimed_at, client_uuid)
  values (p_event, p_payee, d.payee_name, d.payee_profile_id, p_cents, p_method, nullif(btrim(p_check_no), ''), case when p_method = 'cash' then 'claimed' else 'paid' end, case when p_method = 'cash' then now() end, p_client) returning id into v_id;
  insert into horsegpt.office_ledger (event_id, kind, amount_cents, payer_name, note, device_id) values (p_event, 'payout', - p_cents, left(d.payee_name, 120), left('Prize money, ' || p_method || coalesce(' ' || nullif(btrim(p_check_no), ''), ''), 500), 'payouts');
  return v_id;
end $$;

create or replace function horsegpt.payout_check_set(p_check uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare x horsegpt.payout_checks%rowtype;
begin
  select * into x from horsegpt.payout_checks where id = p_check for update;
  if not found or not horsegpt.can_run_event(x.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if x.status = 'void' then raise exception 'HG_VOID: that one is already voided' using errcode = '22023'; end if;
  if p_status not in ('paid', 'claimed', 'void') then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  update horsegpt.payout_checks set status = p_status, claimed_at = case when p_status = 'claimed' then now() end, void_at = case when p_status = 'void' then now() end, void_reason = case when p_status = 'void' then nullif(left(btrim(p_reason), 300), '') end where id = p_check;
  if p_status = 'void' then
    insert into horsegpt.office_ledger (event_id, kind, amount_cents, payer_name, note, device_id) values (x.event_id, 'correction', x.amount_cents, x.payee_name, left('Voided prize money' || coalesce(' ' || x.check_no, '') || coalesce(': ' || nullif(btrim(p_reason), ''), ''), 500), 'payouts');
  end if;
end $$;

-- Fix one saved result. The old row stays as history, and who is paid follows the fix.
-- A new rider name is a spelling fix, made everywhere in this show, with what they were already paid. "same_rider" false: someone else rode, so the old rider's page is not tied to it.
create or replace function horsegpt.result_correct(p_result uuid, p_changes jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r horsegpt.results%rowtype; v_id uuid; v_out boolean; v_other boolean; v_money bigint; v_old text; v_new text;
begin
  select * into r from horsegpt.results where id = p_result for update;
  if not found or not horsegpt.can_run_event(r.event_id) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if r.status not in ('unofficial', 'official', 'corrected') then raise exception 'HG_BAD_STATUS: this row is closed' using errcode = '22023'; end if;
  v_out := p_changes ->> 'no_time_code' is not null;
  v_new := nullif(btrim(p_changes ->> 'rider_name'), '');
  v_other := v_new is not null and p_changes ->> 'same_rider' = 'false';
  v_money := case when p_changes ? 'money_cents' then (p_changes ->> 'money_cents')::bigint when v_out then 0 else r.money_cents end;
  update horsegpt.results set status = 'superseded', client_uuid = null where id = p_result;
  insert into horsegpt.results (event_id, class_id, upload_id, data_source_id, entry_id, division, go_round, place, tie_count, time_seconds,
    time_text, score, points, money_cents, no_time_code, back_number, run_order, horse_name, animal_id, registry_horse_id, rider_name,
    rider_profile_id, owner_name, status, rider_opt_in, corrected_from, recorded_by)
  values (r.event_id, r.class_id, r.upload_id, r.data_source_id, r.entry_id,
    case when p_changes ? 'division' then p_changes ->> 'division' when v_out then null else r.division end,
    r.go_round,
    case when p_changes ? 'place' then (p_changes ->> 'place')::int when v_out then null else r.place end,
    case when p_changes ? 'tie_count' then (p_changes ->> 'tie_count')::int when v_out then 1 else r.tie_count end,
    case when p_changes ? 'time_seconds' then (p_changes ->> 'time_seconds')::numeric else r.time_seconds end,
    case when p_changes ? 'time_text' then p_changes ->> 'time_text' else r.time_text end,
    case when p_changes ? 'score' then (p_changes ->> 'score')::numeric else r.score end,
    case when p_changes ? 'points' then (p_changes ->> 'points')::numeric else r.points end,
    v_money,
    case when p_changes ? 'no_time_code' then p_changes ->> 'no_time_code' else r.no_time_code end,
    r.back_number, r.run_order,
    case when p_changes ? 'horse_name' then p_changes ->> 'horse_name' else r.horse_name end,
    r.animal_id, r.registry_horse_id, coalesce(v_new, r.rider_name),
    case when not v_other then r.rider_profile_id end, r.owner_name, 'corrected', case when not v_other then r.rider_opt_in else false end, r.id, (select auth.uid()))
  returning id into v_id;
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, payee_profile_id, amount_cents)
  select v_id, rp.payee_role, rp.payee_name, rp.payee_profile_id, case when r.money_cents > 0 then floor(rp.amount_cents * v_money / r.money_cents) else 0 end
    from horsegpt.result_payouts rp where rp.result_id = p_result and rp.payee_role <> 'rider';
  if v_new is not null and not v_other then
    v_old := horsegpt.payee_key(null, r.rider_name);
    update horsegpt.entries n set rider_name = v_new where n.event_id = r.event_id
       and case when r.rider_profile_id is null then n.rider_profile_id is null and horsegpt.payee_key(null, n.rider_name) = v_old else n.rider_profile_id = r.rider_profile_id end;
    update horsegpt.result_payouts rp set payee_name = v_new from horsegpt.results x where x.id = rp.result_id and x.event_id = r.event_id and x.status in ('unofficial', 'official', 'corrected')
       and case when r.rider_profile_id is null then rp.payee_profile_id is null and horsegpt.payee_key(null, rp.payee_name) = v_old else rp.payee_profile_id = r.rider_profile_id end;
    update horsegpt.payout_checks k set payee_name = v_new, payee_key = horsegpt.payee_key(r.rider_profile_id, v_new)
     where k.event_id = r.event_id and k.payee_key = coalesce(r.rider_profile_id::text, v_old);
    update horsegpt.results x set rider_name = v_new where x.event_id = r.event_id and x.status in ('unofficial', 'official', 'corrected')
       and case when r.rider_profile_id is null then x.rider_profile_id is null and horsegpt.payee_key(null, x.rider_name) = v_old else x.rider_profile_id = r.rider_profile_id end;
    perform horsegpt.audit_write('rider_name_fix', 'result', v_id::text, jsonb_build_object('rider_name', r.rider_name), jsonb_build_object('rider_name', v_new), null);
  elsif v_new is not null and r.entry_id is not null then
    update horsegpt.entries n set rider_name = v_new, rider_profile_id = null where n.id = r.entry_id;
    perform horsegpt.class_flag_rework(r.class_id, false);
  end if;
  if p_changes ? 'horse_name' and r.entry_id is not null then
    update horsegpt.entries n set horse_name = p_changes ->> 'horse_name' where n.id = r.entry_id;
    perform horsegpt.class_flag_rework(r.class_id, false);
  end if;
  perform horsegpt.class_payouts_sync(r.class_id, v_id);
  if r.upload_id is null and p_changes ?| array['time_seconds', 'no_time_code', 'score'] then perform horsegpt.class_flag_rework(r.class_id); end if;
  return v_id;
end $$;

-- The settlement: what came in, what went out, what is still open. Every line is a sum of saved rows.
create or replace function horsegpt.event_settlement(p_event uuid)
returns table (line text, amount_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_fees bigint; v_extras bigint; v_added bigint; v_purses bigint; v_won bigint; v_in bigint; v_card bigint; v_paid bigint; v_refunds bigint; v_expenses bigint; v_fixes bigint; v_unclaimed bigint; v_open int;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  select coalesce(sum(n.fee_cents), 0) into v_fees from horsegpt.entries n where n.event_id = p_event and n.status not in ('scratched', 'cancelled');
  select coalesce((select sum(x.qty * x.price_cents) from horsegpt.entry_extras x where x.event_id = p_event), 0)
       + coalesce((select sum(b.qty * x.price_cents * case when x.per_night then greatest(1, b.depart_on - b.arrive_on) else 1 end) from horsegpt.stall_bookings b join horsegpt.event_extras x on x.id = b.event_extra_id where b.event_id = p_event and b.status <> 'cancelled'), 0) into v_extras;
  select coalesce(sum(c.added_money_cents), 0), coalesce(sum(horsegpt.class_pays(c.id)), 0), count(*) filter (where c.status <> 'final' or c.needs_rework) into v_added, v_purses, v_open from horsegpt.classes c where c.event_id = p_event;
  select coalesce(sum(rp.amount_cents), 0) into v_won from horsegpt.result_payouts rp join horsegpt.results r on r.id = rp.result_id where r.event_id = p_event and r.status in ('official', 'corrected');
  select coalesce(sum(l.amount_cents) filter (where l.kind in ('cash_in', 'check_in', 'card_external')), 0), coalesce(sum(- l.amount_cents) filter (where l.kind = 'payout'), 0), coalesce(sum(- l.amount_cents) filter (where l.kind = 'refund'), 0),
         coalesce(sum(- l.amount_cents) filter (where l.kind = 'expense'), 0), coalesce(sum(l.amount_cents) filter (where l.kind in ('correction', 'other')), 0) into v_in, v_paid, v_refunds, v_expenses, v_fixes from horsegpt.office_ledger l where l.event_id = p_event;
  select coalesce(sum(p.amount_cents), 0) into v_card from horsegpt.event_payments p where p.event_id = p_event and p.status = 'paid';
  select coalesce(sum(k.amount_cents), 0) into v_unclaimed from horsegpt.payout_checks k where k.event_id = p_event and k.status = 'paid' and k.paid_at < now() - make_interval(days => horsegpt.setting_int('producer_unclaimed_days'));
  return query select * from (values
    ('fees', v_fees), ('extras', v_extras), ('added', v_added), ('purses', v_purses), ('won', v_won), ('purse_gap', v_purses - v_won), ('open_classes', v_open::bigint),
    ('taken', v_in), ('card', v_card), ('refunds', v_refunds), ('expenses', v_expenses), ('corrections', v_fixes), ('paid', v_paid),
    ('left_to_collect', v_fees + v_extras - (v_in + v_card - v_refunds)), ('left_to_pay', v_won - coalesce((select sum(k.amount_cents) from horsegpt.payout_checks k where k.event_id = p_event and k.status <> 'void'), 0)::bigint), ('unclaimed', v_unclaimed),
    ('in_hand', v_in + v_card - v_paid - v_refunds - v_expenses + v_fixes), ('office_keeps', v_fees + v_extras - (v_purses - v_added) - v_expenses)) t(line, amount_cents);
end $$;

-- Everyone a producer paid in a year, across the events they run, and whether they passed the tax-paperwork line. No tax numbers are kept here.
create or replace function horsegpt.payout_tax_list(p_year integer)
returns table (payee_name text, payee_profile_id uuid, paid_cents bigint, checks integer, shows integer, over boolean)
language sql stable security definer set search_path = '' as $$
  select max(k.payee_name), min(k.payee_profile_id::text)::uuid, sum(k.amount_cents)::bigint, count(*)::int, count(distinct k.event_id)::int, sum(k.amount_cents) >= horsegpt.setting_int('producer_tax_dollars') * 100
    from horsegpt.payout_checks k join horsegpt.events e on e.id = k.event_id
   where k.status <> 'void' and extract(year from k.paid_at at time zone coalesce(e.timezone, 'UTC')) = p_year and (e.owner_id = (select auth.uid()) or exists (select 1 from horsegpt.event_staff s where s.event_id = e.id and s.user_id = (select auth.uid()) and s.role = 'secretary'))
     and horsegpt.is_member()
   group by k.payee_key order by 3 desc, 1;
$$;

-- The reports count each named rider once, walk-ups too, and show the purse a class really pays.
create or replace function horsegpt.producer_event_report(p_event uuid)
returns table (class_id uuid, class_name text, entries integer, scratched integer, riders integer, fees_cents bigint, purse_cents bigint, paid_out_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  return query
    select c.id, c.name,
           (select count(*)::int from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           (select count(*)::int from horsegpt.entries en where en.class_id = c.id and en.status = 'scratched'),
           (select count(distinct horsegpt.entry_rider_key(en.rider_profile_id, en.rider_name, en.entrant_id))::int from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           (select coalesce(sum(en.fee_cents), 0)::bigint from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           horsegpt.class_pays(c.id),
           (select coalesce(sum(r.money_cents), 0)::bigint from horsegpt.results r where r.class_id = c.id and r.status in ('official', 'corrected'))
    from horsegpt.classes c where c.event_id = p_event order by c.sort, c.name;
end $$;
create or replace function horsegpt.producer_season_report(p_year integer)
returns table (event_id uuid, event_name text, starts_on date, entries integer, riders integer, fees_cents bigint, paid_out_cents bigint)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.starts_on,
         (select count(*)::int from horsegpt.entries en where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select count(distinct horsegpt.entry_rider_key(en.rider_profile_id, en.rider_name, en.entrant_id))::int from horsegpt.entries en where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select coalesce(sum(en.fee_cents), 0)::bigint from horsegpt.entries en where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select coalesce(sum(r.money_cents), 0)::bigint from horsegpt.results r where r.event_id = e.id and r.status in ('official', 'corrected'))
  from horsegpt.events e
  where extract(year from e.starts_on) = p_year and horsegpt.can_run_event(e.id)
  order by e.starts_on;
$$;

revoke all on function horsegpt.payee_key(uuid, text), horsegpt.payouts_due(uuid), horsegpt.payout_pay(uuid, text, bigint, text, text, uuid), horsegpt.payout_check_set(uuid, text, text), horsegpt.event_settlement(uuid), horsegpt.payout_tax_list(integer) from public, anon, authenticated;
grant execute on function horsegpt.payouts_due(uuid), horsegpt.payout_pay(uuid, text, bigint, text, text, uuid), horsegpt.payout_check_set(uuid, text, text), horsegpt.event_settlement(uuid), horsegpt.payout_tax_list(integer) to authenticated;
insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('payout_checks', 'id', '{id}', 'event_show', 'payout_check', null, null, 'recorded_by', 'belongs_to', true, true, 'Prize money handed over, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger payout_checks_node after delete on horsegpt.payout_checks for each row execute function core.sync_node_trigger();
