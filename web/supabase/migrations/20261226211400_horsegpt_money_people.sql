-- Money between people around the horses: co-owners' parts of a bill, crew hours and pay, insurance policies and claims, and what a member owns and owes.
-- Nothing here moves money: it writes down what was agreed and paid. Additive. Undo: supabase/undo/UNDO_20261226211400_horsegpt_money_people.sql

-- ---------- Co-owners' parts ----------
create table if not exists horsegpt.money_shares (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references horsegpt.expenses (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  party_name text not null check (char_length(btrim(party_name)) between 1 and 120),
  share_pct numeric(5,2) not null check (share_pct > 0 and share_pct <= 100),
  amount_cents bigint not null check (amount_cents >= 0),
  status text not null default 'owed' check (status in ('owed', 'said_paid', 'settled', 'waived')),
  settled_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists money_shares_expense_idx on horsegpt.money_shares (expense_id);
create index if not exists money_shares_by_idx on horsegpt.money_shares (created_by, status);
create index if not exists money_shares_user_idx on horsegpt.money_shares (user_id, status) where user_id is not null;
create index if not exists money_shares_animal_idx on horsegpt.money_shares (animal_id);
comment on table horsegpt.money_shares is 'What each co-owner owes on a bill one of them paid, by their share of the horse.';
alter table horsegpt.money_shares enable row level security;
alter table horsegpt.money_shares force row level security;
-- Who runs a part: the member who paid their own bill, or the people with money access when it is a barn's bill.
create or replace function horsegpt.money_share_runs(p_expense uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.expenses e where e.id = p_expense and horsegpt.money_can(e.created_by, e.barn_id, true));
$$;
create policy money_shares_read on horsegpt.money_shares for select to authenticated using (user_id = (select auth.uid()) or horsegpt.money_share_runs(expense_id));
revoke all on horsegpt.money_shares from public, anon, authenticated;
grant select on horsegpt.money_shares to authenticated;
grant select, insert, update, delete on horsegpt.money_shares to service_role;
create trigger money_shares_touch before update on horsegpt.money_shares for each row execute function horsegpt.touch_updated_at();

-- Splits one expense by the ownership shares on its horses that day. The parts always add up to the cent. Running it again redoes parts nobody has settled.
create or replace function horsegpt.money_share_out(p_expense uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.expenses%rowtype; h record; r record; v_cum numeric; v_before bigint; v_upto bigint; n int := 0; v_owners int; v_told text[];
begin
  if not horsegpt.flag_on('money_split_owners') then raise exception 'HG_OFF: splitting with co-owners is switched off' using errcode = '22023'; end if;
  select * into e from horsegpt.expenses where id = p_expense for update;
  if not found or not horsegpt.money_can(e.created_by, e.barn_id, true) then raise exception 'HG_NOT_FOUND: that expense is gone' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.money_shares s where s.expense_id = e.id and s.status in ('settled', 'said_paid')) then
    raise exception 'HG_PARTLY_PAID: somebody already paid their part. Mark it owed again first' using errcode = '22023';
  end if;
  -- A co-owner hears about a part once, and again only when their amount changes.
  v_told := array(select s.user_id || ' ' || s.animal_id || ' ' || s.amount_cents from horsegpt.money_shares s where s.expense_id = e.id and s.user_id is not null);
  delete from horsegpt.money_shares where expense_id = e.id;
  for h in select coalesce(s.animal_id, e.animal_id) animal_id, coalesce(s.amount_cents, e.amount_cents) cents from (select 1) one left join horsegpt.expense_splits s on s.expense_id = e.id loop
    continue when h.animal_id is null or not horsegpt.can_edit_animal(h.animal_id);
    select count(*), sum(t.share_pct) into v_owners, v_cum from horsegpt.animal_ties t
     where t.animal_id = h.animal_id and t.role in ('owner', 'co_owner') and t.status = 'active' and coalesce(t.start_date, e.spent_on) <= e.spent_on and coalesce(t.end_date, e.spent_on) >= e.spent_on and t.share_pct > 0;
    continue when coalesce(v_owners, 0) = 0;
    if v_cum > 100 then raise exception 'HG_OVER_100: the shares on this horse add up to more than 100. Fix them on the horse first' using errcode = '22023'; end if;
    v_cum := 0; v_before := 0;
    for r in select t.party_user_id, t.party_profile_id, t.party_name, t.share_pct, coalesce(t.party_user_id, (select p.owner_id from horsegpt.profiles p where p.id = t.party_profile_id)) uid
               from horsegpt.animal_ties t where t.animal_id = h.animal_id and t.role in ('owner', 'co_owner') and t.status = 'active'
                and coalesce(t.start_date, e.spent_on) <= e.spent_on and coalesce(t.end_date, e.spent_on) >= e.spent_on and t.share_pct > 0 order by t.created_at, t.id loop
      v_cum := v_cum + r.share_pct;
      v_upto := round(h.cents * v_cum / 100);
      if r.uid is distinct from v_me and v_upto > v_before then
        insert into horsegpt.money_shares (expense_id, animal_id, created_by, user_id, party_name, share_pct, amount_cents)
        values (e.id, h.animal_id, v_me, r.uid, left(coalesce(r.party_name, (select p.name from horsegpt.profiles p where p.id = r.party_profile_id), horsegpt.display_name(r.uid), 'Co-owner'), 120), r.share_pct, v_upto - v_before);
        if r.uid is not null and r.uid || ' ' || h.animal_id || ' ' || (v_upto - v_before) <> all (v_told) then
          perform horsegpt.notify(r.uid, 'comments', 'money_share', horsegpt.display_name(v_me) || ' split a ' || e.kind || ' bill with you', 'Your part is $' || to_char((v_upto - v_before) / 100.0, 'FM999,999,990.00'), '/money/shared', v_me, 'expense', e.id);
        end if;
        n := n + 1;
      end if;
      v_before := v_upto;
    end loop;
  end loop;
  if n = 0 then raise exception 'HG_NO_SHARES: this horse has no co-owner with a share. Add them on the horse, under People and roles' using errcode = '22023'; end if;
  return n;
end $$;

-- A cost that came from a health record its owner keeps to themselves, also after that record was taken off. Horse Health keeps the record private;
-- this keeps its words, its vendor and its horse out of what the books show anybody else. The amount and the category stay, so the totals hold.
-- The removed record is found by the cost it lists, whichever horses the cost names now. The index keeps that quick, as this runs once per line;
-- bool_or, not exists, because the planner reads the whole history for an exists.
alter table horsegpt.expenses add column if not exists kept_private boolean not null default false;
create index if not exists care_record_history_costs_idx on horsegpt.care_record_history using gin ((linked -> 'expenses')) with (fastupdate = off) where action = 'removed';
create or replace function horsegpt.money_kept(p_expense uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.expenses e where e.id = p_expense and e.kept_private)
      or exists (select 1 from horsegpt.expenses e join horsegpt.care_records r on r.id = e.care_record_id
                  where e.id = p_expense and horsegpt.health_kept(r.animal_id, r.area_code, r.kind, r.only_me))
      or coalesce((select bool_or(horsegpt.health_kept(h.animal_id, h.area_code, h.before ->> 'kind', (h.before ->> 'only_me')::boolean))
                     from horsegpt.expenses e join horsegpt.care_record_history h on h.action = 'removed'
                    where e.id = p_expense and e.care_record_id is null and h.linked -> 'expenses' ? p_expense::text), false);
$$;
-- A horse or an account that goes takes its health records and their history along. What those kept private is written on the cost itself first.
create or replace function horsegpt.money_keep_quiet(p_animal uuid, p_user uuid)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.expenses x set kept_private = true
   where not x.kept_private and horsegpt.money_kept(x.id) and x.id in (
     select e.id from horsegpt.care_records r join horsegpt.expenses e on e.care_record_id = r.id where r.animal_id = p_animal or r.created_by = p_user
     union select (j #>> '{}')::uuid from horsegpt.care_record_history h, jsonb_array_elements(case when jsonb_typeof(h.linked -> 'expenses') = 'array' then h.linked -> 'expenses' else '[]'::jsonb end) j
            where h.action = 'removed' and (h.animal_id = p_animal or h.written_by = p_user));
$$;
create or replace function horsegpt.money_horse_goes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.money_keep_quiet(old.id, null);
  return old;
end $$;
create trigger animals_money_goes before delete on horsegpt.animals for each row execute function horsegpt.money_horse_goes();

-- What the two sides see: the bill's day, kind and total, the horse and the part. Never the receipt, the notes or the rest of the books.
create or replace function horsegpt.money_shares_list()
returns table (id uuid, expense_id uuid, mine boolean, other_id uuid, other_name text, animal_id uuid, animal_name text, kind text, vendor text, spent_on date, bill_cents bigint, share_pct numeric, amount_cents bigint, status text, settled_on date)
language sql stable security definer set search_path = '' as $$
  select s.id, s.expense_id, s.mine, case when s.mine then s.user_id else s.created_by end,
         case when s.mine then s.party_name else horsegpt.display_name(s.created_by) end,
         s.animal_id, (select coalesce(nullif(btrim(a.barn_name), ''), a.name) from horsegpt.animals a where a.id = s.animal_id), e.kind, case when s.mine or not horsegpt.money_kept(e.id) then e.vendor end, e.spent_on, e.amount_cents, s.share_pct, s.amount_cents, s.status, s.settled_on
    from (select x.*, x.user_id is distinct from (select auth.uid()) mine from horsegpt.money_shares x
           where x.user_id = (select auth.uid()) or horsegpt.money_share_runs(x.expense_id)) s join horsegpt.expenses e on e.id = s.expense_id
   where horsegpt.is_member()
   order by e.spent_on desc, s.created_at desc;
$$;

-- The co-owner can say they paid. Only the side that paid the bill can call it settled, let it go, or say it is still owed.
create or replace function horsegpt.money_share_mark(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.money_shares%rowtype; v_runs boolean;
begin
  select * into s from horsegpt.money_shares where id = p_id for update;
  v_runs := horsegpt.money_share_runs(s.expense_id);
  if s.id is null or not horsegpt.is_member() or not (v_runs or v_me is not distinct from s.user_id) then raise exception 'HG_NOT_FOUND: that part is gone' using errcode = '22023'; end if;
  if v_runs and p_status <> 'said_paid' then
    if p_status not in ('owed', 'settled', 'waived') then raise exception 'HG_BAD_STATUS' using errcode = '22023'; end if;
  elsif v_me is not distinct from s.user_id and (p_status = 'said_paid' and s.status = 'owed' or p_status = 'owed' and s.status = 'said_paid') then null;
  else raise exception 'HG_NOT_YOURS: only the person who paid the bill can do that' using errcode = '42501'; end if;
  update horsegpt.money_shares set status = p_status, settled_on = case when p_status = 'settled' then current_date end where id = p_id;
  if p_status = 'said_paid' then
    perform horsegpt.notify((select horsegpt.money_keeper(s.created_by, e.barn_id) from horsegpt.expenses e where e.id = s.expense_id), 'comments', 'money_share_paid', horsegpt.display_name(v_me) || ' says their part is paid', 'Check that it came in, then mark it settled', '/money/shared', v_me, 'expense', s.expense_id);
  elsif v_runs and p_status = 'settled' and s.user_id is not null then
    perform horsegpt.notify(s.user_id, 'comments', 'money_share_settled', horsegpt.display_name(v_me) || ' marked your part settled', null, '/money/shared', v_me, 'expense', s.expense_id);
  end if;
end $$;

-- ---------- Crew ----------
create table if not exists horsegpt.money_crew (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  worker_type text not null default 'contractor' check (worker_type in ('contractor', 'employee', 'trade')),
  pay_by text not null default 'hour' check (pay_by in ('hour', 'day', 'job', 'month')),
  rate_cents bigint not null default 0 check (rate_cents between 0 and 100000000),
  phone text check (char_length(phone) <= 40),
  notes text check (char_length(notes) <= 1000),
  form_on_file boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists money_crew_by_idx on horsegpt.money_crew (created_by);
create index if not exists money_crew_barn_idx on horsegpt.money_crew (barn_id) where barn_id is not null;
create index if not exists money_crew_user_idx on horsegpt.money_crew (user_id) where user_id is not null;
comment on table horsegpt.money_crew is 'People a member or barn pays for work, with how they are paid. It never holds a tax number.';

create or replace function horsegpt.money_on_team(p_user uuid, p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.barn_can(p_barn, 'money') and horsegpt._barn_access(p_user, p_barn, 'any');
$$;

alter table horsegpt.crewpay_runs add column if not exists crew_id uuid references horsegpt.money_crew (id) on delete cascade;
alter table horsegpt.crewpay_runs add column if not exists barn_id uuid references horsegpt.profiles (id) on delete cascade;
alter table horsegpt.crewpay_runs add column if not exists paid_on date;
alter table horsegpt.crewpay_runs add column if not exists paid_how text check (paid_how in ('cash', 'check', 'card', 'transfer', 'wallet', 'other'));
alter table horsegpt.crewpay_runs add column if not exists expense_id uuid references horsegpt.expenses (id) on delete set null;
create index if not exists crewpay_runs_crew_idx on horsegpt.crewpay_runs (crew_id, paid_on) where crew_id is not null;
create index if not exists crewpay_runs_expense_idx on horsegpt.crewpay_runs (expense_id) where expense_id is not null;
create index if not exists crewpay_runs_barn_idx on horsegpt.crewpay_runs (barn_id) where barn_id is not null;
create policy crewpay_runs_books on horsegpt.crewpay_runs for select to authenticated using (crew_id is not null and horsegpt.money_can(owner_id, barn_id, true));
create policy crewpay_runs_in_barn on horsegpt.crewpay_runs as restrictive for select to authenticated
  using (barn_id is null or horsegpt.money_can(owner_id, barn_id, true) or (select horsegpt.is_admin()));

create table if not exists horsegpt.money_work (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references horsegpt.money_crew (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  worked_on date not null default current_date,
  qty numeric(8,2) not null check (qty > 0 and qty <= 10000),
  rate_cents bigint not null check (rate_cents between 0 and 100000000),
  amount_cents bigint generated always as (round(qty * rate_cents)::bigint) stored,
  what text check (char_length(what) <= 200),
  time_entry_id uuid unique references horsegpt.time_entries (id) on delete set null,
  run_id uuid references horsegpt.crewpay_runs (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists money_work_crew_idx on horsegpt.money_work (crew_id, worked_on desc);
create index if not exists money_work_by_idx on horsegpt.money_work (created_by);
create index if not exists money_work_run_idx on horsegpt.money_work (run_id) where run_id is not null;
comment on table horsegpt.money_work is 'Hours, days or jobs a crew member worked, and the pay run that covered them.';

alter table horsegpt.money_crew enable row level security;
alter table horsegpt.money_crew force row level security;
alter table horsegpt.money_work enable row level security;
alter table horsegpt.money_work force row level security;
create policy money_crew_read on horsegpt.money_crew for select to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy money_crew_add on horsegpt.money_crew for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.money_can(created_by, barn_id, true) and (user_id is null or horsegpt.money_on_team(user_id, barn_id)));
create policy money_crew_change on horsegpt.money_crew for update to authenticated using (horsegpt.money_can(created_by, barn_id, true)) with check (horsegpt.money_can(created_by, barn_id, true));
create policy money_work_read on horsegpt.money_work for select to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy money_work_add on horsegpt.money_work for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy money_work_drop on horsegpt.money_work for delete to authenticated using (run_id is null and exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
revoke all on horsegpt.money_crew, horsegpt.money_work from public, anon, authenticated;
grant select on horsegpt.money_crew, horsegpt.money_work to authenticated;
grant insert (created_by, barn_id, user_id, name, worker_type, pay_by, rate_cents, phone, notes, form_on_file), update (name, worker_type, pay_by, rate_cents, phone, notes, form_on_file, archived_at) on horsegpt.money_crew to authenticated;
grant insert (created_by, crew_id, worked_on, qty, rate_cents, what), delete on horsegpt.money_work to authenticated;
grant select, insert, update, delete on horsegpt.money_crew, horsegpt.money_work to service_role;
create trigger money_crew_touch before update on horsegpt.money_crew for each row execute function horsegpt.touch_updated_at();

-- Writes down that a crew member was paid for all open work up to a day (or a flat amount), with the expense for the books. No money moves.
create or replace function horsegpt.money_crew_pay(p_crew uuid, p_through date, p_paid_on date default current_date, p_paid_how text default 'check', p_flat_cents bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.money_crew%rowtype; v_cents bigint; v_run uuid; v_exp uuid; v_on date := coalesce(p_paid_on, current_date);
begin
  if not horsegpt.flag_on('money_crew') then raise exception 'HG_OFF: crew pay is switched off' using errcode = '22023'; end if;
  select * into c from horsegpt.money_crew where id = p_crew for update;
  if not found or not horsegpt.money_can(c.created_by, c.barn_id, true) then raise exception 'HG_NOT_FOUND: that crew member is gone' using errcode = '22023'; end if;
  if horsegpt.money_locked(v_me, c.barn_id, v_on) then raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023'; end if;
  select coalesce(sum(w.amount_cents), 0) into v_cents from horsegpt.money_work w where w.crew_id = c.id and w.run_id is null and w.worked_on <= p_through;
  v_cents := coalesce(p_flat_cents, v_cents);
  if v_cents <= 0 or v_cents > 2000000000 then raise exception 'HG_NOTHING: there is no unpaid work up to that day' using errcode = '22023'; end if;
  insert into horsegpt.expenses (created_by, barn_id, kind, category_id, amount_cents, spent_on, vendor, notes, paid_how)
  values (v_me, c.barn_id, 'staff', (select k.id from horsegpt.barnledger_categories k where k.category_key = 'staff' and k.owner_id is null), v_cents, v_on, c.name, 'Crew pay through ' || p_through, p_paid_how) returning id into v_exp;
  insert into horsegpt.crewpay_runs (owner_id, worker_id, crew_id, barn_id, amount_cents, status, paid_on, paid_how, expense_id)
  values (c.created_by, c.id, c.id, c.barn_id, v_cents, 'paid', v_on, p_paid_how, v_exp) returning id into v_run;
  update horsegpt.money_work set run_id = v_run where crew_id = c.id and run_id is null and worked_on <= p_through;
  return jsonb_build_object('run_id', v_run, 'expense_id', v_exp, 'amount_cents', v_cents);
end $$;

-- Brings in the hours a crew member clocked at the barn, each stretch once. Only for people paid by the hour or the day.
create or replace function horsegpt.money_crew_clock(p_crew uuid, p_tz text default 'UTC')
returns integer language plpgsql security definer set search_path = '' as $$
declare c horsegpt.money_crew%rowtype; n int;
begin
  select * into c from horsegpt.money_crew where id = p_crew;
  if not found or not horsegpt.money_can(c.created_by, c.barn_id, true) then raise exception 'HG_NOT_FOUND: that crew member is gone' using errcode = '22023'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then raise exception 'HG_BAD_ZONE: that time zone is not known' using errcode = '22023'; end if;
  if c.user_id is null or c.barn_id is null or c.pay_by <> 'hour' then raise exception 'HG_NO_CLOCK: pick the person from the barn team and pay by the hour to bring in clocked hours' using errcode = '22023'; end if;
  insert into horsegpt.money_work (crew_id, created_by, worked_on, qty, rate_cents, what, time_entry_id)
  select c.id, (select auth.uid()), (t.clock_in at time zone p_tz)::date, round((extract(epoch from t.clock_out - t.clock_in) / 3600)::numeric, 2), c.rate_cents, left(coalesce(nullif(btrim(t.note), ''), 'Clocked hours'), 200), t.id
    from horsegpt.time_entries t where t.barn_id = c.barn_id and t.user_id = c.user_id and t.clock_out is not null and round((extract(epoch from t.clock_out - t.clock_in) / 3600)::numeric, 2) > 0
  on conflict (time_entry_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function horsegpt.money_crew_unpay(p_run uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.crewpay_runs%rowtype;
begin
  select * into r from horsegpt.crewpay_runs where id = p_run and crew_id is not null for update;
  if not found or not horsegpt.money_can(r.owner_id, r.barn_id, true) then raise exception 'HG_NOT_FOUND: that payment is gone' using errcode = '22023'; end if;
  if horsegpt.money_locked(r.owner_id, r.barn_id, r.paid_on) then raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023'; end if;
  delete from horsegpt.crewpay_runs where id = r.id;
  delete from horsegpt.expenses where id = r.expense_id;
end $$;

-- The cost of a pay run goes only when the pay itself is taken back, so the two never disagree.
create or replace function horsegpt.money_crew_cost_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or pg_trigger_depth() > 1 then return old; end if;
  if exists (select 1 from horsegpt.crewpay_runs r where r.expense_id = old.id) then
    raise exception 'HG_CREW_PAY: this is crew pay. Take the payment back on the Crew page' using errcode = '22023';
  end if;
  return old;
end $$;
create trigger expenses_crew_pay before delete on horsegpt.expenses for each row execute function horsegpt.money_crew_cost_guard();

-- ---------- Insurance ----------
alter table horsegpt.stablecover_policies add column if not exists barn_id uuid references horsegpt.profiles (id) on delete cascade;
alter table horsegpt.stablecover_policies add column if not exists kind text not null default 'other' check (kind in ('mortality', 'medical', 'liability', 'property', 'trailer', 'other'));
alter table horsegpt.stablecover_policies add column if not exists company text check (char_length(company) <= 120);
alter table horsegpt.stablecover_policies add column if not exists policy_no text check (char_length(policy_no) <= 60);
alter table horsegpt.stablecover_policies add column if not exists agent text check (char_length(agent) <= 160);
alter table horsegpt.stablecover_policies add column if not exists claim_phone text check (char_length(claim_phone) <= 40);
alter table horsegpt.stablecover_policies add column if not exists covers_cents bigint check (covers_cents between 0 and 100000000000);
alter table horsegpt.stablecover_policies add column if not exists deductible_cents bigint check (deductible_cents between 0 and 100000000000);
alter table horsegpt.stablecover_policies add column if not exists premium_cents bigint check (premium_cents between 0 and 100000000000);
alter table horsegpt.stablecover_policies add column if not exists starts_on date;
alter table horsegpt.stablecover_policies add column if not exists ends_on date;
alter table horsegpt.stablecover_policies add column if not exists notes text check (char_length(notes) <= 1000);
alter table horsegpt.stablecover_policies add column if not exists updated_at timestamptz not null default now();
create index if not exists stablecover_policies_barn_idx on horsegpt.stablecover_policies (barn_id) where barn_id is not null;
create policy stablecover_policies_books on horsegpt.stablecover_policies for select to authenticated using (barn_id is not null and horsegpt.money_can(owner_id, barn_id, true));
create policy stablecover_policies_in_barn on horsegpt.stablecover_policies as restrictive for select to authenticated
  using (barn_id is null or horsegpt.money_can(owner_id, barn_id, true) or (select horsegpt.is_admin()));

create table if not exists horsegpt.money_claims (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references horsegpt.stablecover_policies (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  happened_on date not null,
  what text not null check (char_length(btrim(what)) between 1 and 500),
  asked_cents bigint check (asked_cents between 0 and 100000000000),
  paid_cents bigint check (paid_cents between 0 and 100000000000),
  status text not null default 'open' check (status in ('open', 'paid', 'denied', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists money_claims_policy_idx on horsegpt.money_claims (policy_id, happened_on desc);
create index if not exists money_claims_by_idx on horsegpt.money_claims (created_by);
comment on table horsegpt.money_claims is 'Claims a member made on an insurance policy and how they went.';
alter table horsegpt.money_bills add constraint money_bills_policy_fk foreign key (policy_id) references horsegpt.stablecover_policies (id) on delete set null;
create index if not exists money_bills_policy_idx on horsegpt.money_bills (policy_id) where policy_id is not null;

-- The day a policy ends, on the calendar: private for a member's own, for the barn's money people when it is a barn's (without the horse, which more people can see).
create or replace function horsegpt.money_policy_calendar(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.stablecover_policies%rowtype; v_ev uuid;
begin
  select * into o from horsegpt.stablecover_policies where id = p_id;
  delete from horsegpt.calendar_events where source_table = 'stablecover_policies' and source_id = p_id and status = 'open';
  if o.ends_on is null or o.status <> 'bound' or o.ends_on < current_date then return; end if;
  o.owner_id := horsegpt.money_keeper(o.owner_id, o.barn_id);
  insert into horsegpt.calendar_events (created_by, barn_id, animal_id, area_code, kind, title, starts_at, all_day, visibility, source_table, source_id)
  values (o.owner_id, o.barn_id, case when o.barn_id is null then o.horse_uuid end, 'money', 'insurance_ends', left('Insurance ends: ' || coalesce(o.company, o.kind), 200), o.ends_on::timestamp at time zone 'UTC', true,
          case when o.barn_id is null then 'private' else 'shared' end, 'stablecover_policies', p_id) returning id into v_ev;
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before) values (v_ev, o.owner_id, horsegpt.setting_int('money_policy_remind_days') * 1440) on conflict do nothing;
end $$;

create or replace function horsegpt.money_policy_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_id; v_barn uuid := nullif(p ->> 'barn_id', '')::uuid; v_horse uuid := nullif(p ->> 'animal_id', '')::uuid; o horsegpt.stablecover_policies%rowtype;
begin
  if not horsegpt.flag_on('money_policies') then raise exception 'HG_OFF: insurance is switched off' using errcode = '22023'; end if;
  if (p ->> 'ends_on')::date < (p ->> 'starts_on')::date then raise exception 'HG_BAD_DATES: the policy ends before it starts' using errcode = '22023'; end if;
  if v_id is null then
    if not horsegpt.money_can(v_me, v_barn, true) then raise exception 'HG_NOT_ALLOWED: needs money access' using errcode = '42501'; end if;
    insert into horsegpt.stablecover_policies (owner_id, barn_id, status) values (v_me, v_barn, 'bound') returning id into v_id;
  else
    select * into o from horsegpt.stablecover_policies where id = v_id for update;
    if not found or not horsegpt.money_can(o.owner_id, o.barn_id, true) then raise exception 'HG_NOT_FOUND: that policy is gone' using errcode = '22023'; end if;
  end if;
  if not horsegpt.money_horse_ok(v_horse, coalesce(o.barn_id, v_barn)) then raise exception 'HG_NOT_FOUND: that horse is not yours to pick' using errcode = '42501'; end if;
  update horsegpt.stablecover_policies set horse_uuid = v_horse, kind = coalesce(p ->> 'kind', 'other'), company = nullif(btrim(p ->> 'company'), ''), policy_no = nullif(btrim(p ->> 'policy_no'), ''),
    agent = nullif(btrim(p ->> 'agent'), ''), claim_phone = nullif(btrim(p ->> 'claim_phone'), ''), covers_cents = (p ->> 'covers_cents')::bigint, deductible_cents = (p ->> 'deductible_cents')::bigint,
    premium_cents = (p ->> 'premium_cents')::bigint, starts_on = nullif(p ->> 'starts_on', '')::date, ends_on = nullif(p ->> 'ends_on', '')::date, notes = nullif(btrim(p ->> 'notes'), ''),
    status = coalesce(p ->> 'status', 'bound'), updated_at = now() where id = v_id;
  perform horsegpt.money_policy_calendar(v_id);
  return v_id;
end $$;

create or replace function horsegpt.money_policy_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.stablecover_policies s where s.id = p_id and horsegpt.money_can(s.owner_id, s.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that policy is gone' using errcode = '22023'; end if;
  delete from horsegpt.calendar_events where source_table = 'stablecover_policies' and source_id = p_id and status = 'open';
end $$;

-- ---------- What you own and owe ----------
create table if not exists horsegpt.money_assets (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  side text not null check (side in ('own', 'owe')),
  kind text not null check (kind in ('horse', 'land', 'building', 'vehicle', 'equipment', 'feed', 'cash', 'other_own', 'mortgage', 'loan', 'card', 'other_owe')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  value_cents bigint not null check (value_cents between 0 and 100000000000),
  cost_cents bigint check (cost_cents between 0 and 100000000000),
  bought_on date,
  payment_cents bigint check (payment_cents between 0 and 100000000000),
  rate_pct numeric(5,2) check (rate_pct between 0 and 100),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((side = 'owe') = (kind in ('mortgage', 'loan', 'card', 'other_owe')))
);
create index if not exists money_assets_by_idx on horsegpt.money_assets (created_by);
create index if not exists money_assets_barn_idx on horsegpt.money_assets (barn_id) where barn_id is not null;
create index if not exists money_assets_animal_idx on horsegpt.money_assets (animal_id) where animal_id is not null;
comment on table horsegpt.money_assets is 'What a member or barn owns and owes, at values they typed, for the lender packet.';

alter table horsegpt.money_claims enable row level security;
alter table horsegpt.money_claims force row level security;
alter table horsegpt.money_assets enable row level security;
alter table horsegpt.money_assets force row level security;
create policy money_claims_read on horsegpt.money_claims for select to authenticated using (exists (select 1 from horsegpt.stablecover_policies s where s.id = policy_id and horsegpt.money_can(s.owner_id, s.barn_id, true)));
create policy money_claims_add on horsegpt.money_claims for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.stablecover_policies s where s.id = policy_id and horsegpt.money_can(s.owner_id, s.barn_id, true)));
create policy money_claims_change on horsegpt.money_claims for update to authenticated using (exists (select 1 from horsegpt.stablecover_policies s where s.id = policy_id and horsegpt.money_can(s.owner_id, s.barn_id, true)));
create policy money_claims_drop on horsegpt.money_claims for delete to authenticated using (exists (select 1 from horsegpt.stablecover_policies s where s.id = policy_id and horsegpt.money_can(s.owner_id, s.barn_id, true)));
create policy money_assets_read on horsegpt.money_assets for select to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy money_assets_add on horsegpt.money_assets for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.money_can(created_by, barn_id, true) and horsegpt.money_horse_ok(animal_id, barn_id));
create policy money_assets_change on horsegpt.money_assets for update to authenticated using (horsegpt.money_can(created_by, barn_id, true)) with check (horsegpt.money_can(created_by, barn_id, true) and horsegpt.money_horse_ok(animal_id, barn_id));
create policy money_assets_drop on horsegpt.money_assets for delete to authenticated using (horsegpt.money_can(created_by, barn_id, true));
revoke all on horsegpt.money_claims, horsegpt.money_assets from public, anon, authenticated;
grant select, delete on horsegpt.money_claims, horsegpt.money_assets to authenticated;
grant insert (created_by, policy_id, happened_on, what, asked_cents, paid_cents, status), update (happened_on, what, asked_cents, paid_cents, status) on horsegpt.money_claims to authenticated;
grant insert (created_by, barn_id, side, kind, name, animal_id, value_cents, cost_cents, bought_on, payment_cents, rate_pct, notes), update (side, kind, name, animal_id, value_cents, cost_cents, bought_on, payment_cents, rate_pct, notes) on horsegpt.money_assets to authenticated;
grant select, insert, update, delete on horsegpt.money_claims, horsegpt.money_assets to service_role;
create trigger money_claims_touch before update on horsegpt.money_claims for each row execute function horsegpt.touch_updated_at();
create trigger money_assets_touch before update on horsegpt.money_assets for each row execute function horsegpt.touch_updated_at();

-- ---------- When a person leaves a barn ----------
-- Someone who loses money access also stops being reminded of the barn's bills and policies; the barn's owner is reminded instead.
create or replace function horsegpt.money_barn_reminders()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null or horsegpt._barn_access(new.user_id, new.barn_id, 'money') then return null; end if;
  update horsegpt.care_notifications n set status = 'cancelled' from horsegpt.calendar_events e
   where n.event_id = e.id and n.user_id = new.user_id and n.status in ('pending', 'due') and e.barn_id = new.barn_id and e.source_table in ('money_bills', 'stablecover_policies');
  with gone as (
    delete from horsegpt.event_reminders r using horsegpt.calendar_events e
     where e.id = r.event_id and r.user_id = new.user_id and e.barn_id = new.barn_id and e.source_table in ('money_bills', 'stablecover_policies') and e.status = 'open'
    returning r.event_id, r.minutes_before, r.channel)
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel)
  select g.event_id, p.owner_id, g.minutes_before, g.channel from gone g join horsegpt.profiles p on p.id = new.barn_id
  on conflict do nothing;
  return null;
end $$;
create trigger barn_members_money_reminders after update of removed_at, role, can_see_money, acts_for_owner on horsegpt.barn_members for each row execute function horsegpt.money_barn_reminders();

-- These three tables keep who typed a row for good. While an account is being deleted, a barn's row goes to the barn's owner instead.
create or replace function horsegpt.money_handover_row()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.created_by := coalesce((select p.owner_id from horsegpt.profiles p where p.id = new.barn_id), new.created_by);
  return new;
end $$;
create trigger expenses_zz_handover before update on horsegpt.expenses for each row when (current_setting('horsegpt.money_handover', true) = 'on') execute function horsegpt.money_handover_row();
create trigger client_invoices_zz_handover before update on horsegpt.client_invoices for each row when (current_setting('horsegpt.money_handover', true) = 'on') execute function horsegpt.money_handover_row();
create trigger calendar_events_zz_handover before update on horsegpt.calendar_events for each row when (current_setting('horsegpt.money_handover', true) = 'on') execute function horsegpt.money_handover_row();

-- A member's account is deleted: what they typed in a barn's books stays with the barn, now under its owner. Their own books go with them.
-- Not handed over: their share links to the books (a share ends with the person who gave it). When the barn's owner is going too, the barn and its books go.
create or replace function horsegpt.money_barn_handover()
returns trigger language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  perform horsegpt.money_keep_quiet(null, old.id);
  perform set_config('horsegpt.money_handover', 'on', true);
  for b in select p.id, p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id
            where p.owner_id <> old.id and p.id in (
              select x.barn_id from horsegpt.expenses x where x.created_by = old.id union select x.barn_id from horsegpt.client_invoices x where x.created_by = old.id
              union select x.barn_id from horsegpt.calendar_events x where x.created_by = old.id and x.source_table in ('money_bills', 'stablecover_policies', 'client_invoices')
              union select x.barn_uuid from horsegpt.barnledger_entries x where x.owner_id = old.id union select x.barn_id from horsegpt.barnledger_categories x where x.owner_id = old.id
              union select x.barn_id from horsegpt.money_locks x where x.created_by = old.id union select x.barn_id from horsegpt.money_bills x where x.created_by = old.id
              union select x.barn_id from horsegpt.money_budgets x where x.created_by = old.id union select x.barn_id from horsegpt.money_goals x where x.created_by = old.id
              union select g.barn_id from horsegpt.money_goal_adds x join horsegpt.money_goals g on g.id = x.goal_id where x.created_by = old.id
              union select x.barn_id from horsegpt.money_clients x where x.created_by = old.id
              union select i.barn_id from horsegpt.invoice_payments x join horsegpt.client_invoices i on i.id = x.invoice_id where x.created_by = old.id
              union select i.barn_id from horsegpt.invoice_links x join horsegpt.client_invoices i on i.id = x.invoice_id where x.created_by = old.id
              union select e.barn_id from horsegpt.money_shares x join horsegpt.expenses e on e.id = x.expense_id where x.created_by = old.id
              union select x.barn_id from horsegpt.money_crew x where x.created_by = old.id
              union select c.barn_id from horsegpt.money_work x join horsegpt.money_crew c on c.id = x.crew_id where x.created_by = old.id
              union select x.barn_id from horsegpt.crewpay_runs x where x.owner_id = old.id union select x.barn_id from horsegpt.stablecover_policies x where x.owner_id = old.id
              union select s.barn_id from horsegpt.money_claims x join horsegpt.stablecover_policies s on s.id = x.policy_id where x.created_by = old.id
              union select x.barn_id from horsegpt.money_assets x where x.created_by = old.id) loop
    -- The owner may have put the same cost in themselves: the row stays, and only its pointer to where it came from goes.
    update horsegpt.expenses x set source_table = null, source_id = null where x.created_by = old.id and x.barn_id = b.id and x.source_id is not null
       and exists (select 1 from horsegpt.expenses y where y.created_by = b.owner_id and y.source_table = x.source_table and y.source_id = x.source_id);
    update horsegpt.barnledger_entries x set source_table = null, source_id = null where x.owner_id = old.id and x.barn_uuid = b.id and x.source_id is not null
       and exists (select 1 from horsegpt.barnledger_entries y where y.owner_id = b.owner_id and y.source_table = x.source_table and y.source_id = x.source_id);
    update horsegpt.expenses x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id;
    update horsegpt.client_invoices x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id;
    update horsegpt.calendar_events x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id and x.source_table in ('money_bills', 'stablecover_policies', 'client_invoices');
    insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel)
    select r.event_id, b.owner_id, r.minutes_before, r.channel from horsegpt.event_reminders r join horsegpt.calendar_events e on e.id = r.event_id
     where r.user_id = old.id and e.barn_id = b.id and e.source_table in ('money_bills', 'stablecover_policies') and e.status = 'open' on conflict do nothing;
    update horsegpt.barnledger_entries x set owner_id = b.owner_id where x.owner_id = old.id and x.barn_uuid = b.id;
    update horsegpt.barnledger_categories x set owner_id = b.owner_id where x.owner_id = old.id and x.barn_id = b.id;
    update horsegpt.money_locks x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id;
    update horsegpt.money_bills x set created_by = b.owner_id, old_key = null where x.created_by = old.id and x.barn_id = b.id;
    update horsegpt.money_budgets x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id;
    update horsegpt.money_goals x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id;
    update horsegpt.money_goal_adds x set created_by = b.owner_id from horsegpt.money_goals g where g.id = x.goal_id and x.created_by = old.id and g.barn_id = b.id;
    update horsegpt.money_clients x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id;
    update horsegpt.invoice_payments x set created_by = b.owner_id from horsegpt.client_invoices i where i.id = x.invoice_id and x.created_by = old.id and i.barn_id = b.id;
    update horsegpt.invoice_links x set created_by = b.owner_id from horsegpt.client_invoices i where i.id = x.invoice_id and x.created_by = old.id and i.barn_id = b.id;
    -- The owner's own part of a bill they now carry is not owed to anybody.
    delete from horsegpt.money_shares x using horsegpt.expenses e where e.id = x.expense_id and x.created_by = old.id and e.barn_id = b.id and x.user_id = b.owner_id;
    update horsegpt.money_shares x set created_by = b.owner_id from horsegpt.expenses e where e.id = x.expense_id and x.created_by = old.id and e.barn_id = b.id;
    update horsegpt.money_crew x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id;
    update horsegpt.money_work x set created_by = b.owner_id from horsegpt.money_crew c where c.id = x.crew_id and x.created_by = old.id and c.barn_id = b.id;
    update horsegpt.crewpay_runs x set owner_id = b.owner_id where x.owner_id = old.id and x.barn_id = b.id;
    update horsegpt.stablecover_policies x set owner_id = b.owner_id where x.owner_id = old.id and x.barn_id = b.id;
    update horsegpt.money_claims x set created_by = b.owner_id from horsegpt.stablecover_policies s where s.id = x.policy_id and x.created_by = old.id and s.barn_id = b.id;
    update horsegpt.money_assets x set created_by = b.owner_id where x.created_by = old.id and x.barn_id = b.id;
  end loop;
  perform set_config('horsegpt.money_handover', '', true);
  return old;
end $$;
create trigger horsegpt_money_handover before delete on auth.users for each row execute function horsegpt.money_barn_handover();

revoke all on function horsegpt.money_share_runs(uuid), horsegpt.money_kept(uuid), horsegpt.money_keep_quiet(uuid, uuid), horsegpt.money_horse_goes(), horsegpt.money_policy_calendar(uuid), horsegpt.money_barn_reminders(), horsegpt.money_handover_row(), horsegpt.money_barn_handover(), horsegpt.money_share_out(uuid), horsegpt.money_shares_list(), horsegpt.money_share_mark(uuid, text), horsegpt.money_crew_pay(uuid, date, date, text, bigint), horsegpt.money_crew_unpay(uuid), horsegpt.money_crew_cost_guard(), horsegpt.money_crew_clock(uuid, text), horsegpt.money_on_team(uuid, uuid),
  horsegpt.money_policy_save(uuid, jsonb), horsegpt.money_policy_drop(uuid) from public, anon, authenticated;
grant execute on function horsegpt.money_share_runs(uuid), horsegpt.money_share_out(uuid), horsegpt.money_shares_list(), horsegpt.money_share_mark(uuid, text), horsegpt.money_crew_pay(uuid, date, date, text, bigint), horsegpt.money_crew_unpay(uuid), horsegpt.money_crew_clock(uuid, text), horsegpt.money_on_team(uuid, uuid),
  horsegpt.money_policy_save(uuid, jsonb), horsegpt.money_policy_drop(uuid) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('money_shares', 'id', '{id}', 'financial_ledger_entry', 'money_share', null, null, 'created_by', 'belongs_to', true, true, 'A co-owner''s part of a bill, made a node when first looked up'),
  ('money_crew', 'id', '{id}', 'financial_ledger_entry', 'money_crew', null, null, 'created_by', 'belongs_to', true, true, 'A person paid for work, made a node when first looked up'),
  ('money_work', 'id', '{id}', 'financial_ledger_entry', 'money_work', null, null, 'created_by', 'belongs_to', true, true, 'Work a crew member did, made a node when first looked up'),
  ('money_claims', 'id', '{id}', 'contract_legal_waiver', 'money_claim', null, null, 'created_by', 'belongs_to', true, true, 'An insurance claim, made a node when first looked up'),
  ('money_assets', 'id', '{id}', 'financial_ledger_entry', 'money_asset', null, null, 'created_by', 'belongs_to', true, true, 'Something owned or owed, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger money_shares_node after delete on horsegpt.money_shares for each row execute function core.sync_node_trigger();
create trigger money_crew_node after delete on horsegpt.money_crew for each row execute function core.sync_node_trigger();
create trigger money_work_node after delete on horsegpt.money_work for each row execute function core.sync_node_trigger();
create trigger money_claims_node after delete on horsegpt.money_claims for each row execute function core.sync_node_trigger();
create trigger money_assets_node after delete on horsegpt.money_assets for each row execute function core.sync_node_trigger();
