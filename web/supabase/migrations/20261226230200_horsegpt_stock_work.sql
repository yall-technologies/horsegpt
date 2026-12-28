-- Cattle and stock: use at events and for a whole herd, care with due dates and hold times, saved care lists, weights, breeding and births, head checks and costs.
-- Additive. Undo: supabase/undo/UNDO_20261226230200_horsegpt_stock_work.sql

alter table horsegpt.stock_use_log
  add column if not exists herd_id uuid references horsegpt.stock_herds (id) on delete set null,
  add column if not exists event_id uuid references horsegpt.events (id) on delete set null,
  add column if not exists event_name text check (char_length(event_name) <= 160),
  add column if not exists logged_by uuid references auth.users (id) on delete set null,
  add column if not exists batch_id uuid;
create unique index if not exists stock_use_log_batch_idx on horsegpt.stock_use_log (batch_id, stock_id) where batch_id is not null;
create index if not exists stock_use_log_herd_idx on horsegpt.stock_use_log (herd_id) where herd_id is not null;
create index if not exists stock_use_log_event_idx on horsegpt.stock_use_log (event_id) where event_id is not null;
create index if not exists stock_use_log_by_idx on horsegpt.stock_use_log (logged_by) where logged_by is not null;
alter table horsegpt.stock_health_notes
  add column if not exists logged_by uuid references auth.users (id) on delete set null,
  add column if not exists batch_id uuid;
create unique index if not exists stock_health_notes_batch_idx on horsegpt.stock_health_notes (batch_id, stock_id) where batch_id is not null;
create index if not exists stock_health_notes_by_idx on horsegpt.stock_health_notes (logged_by) where logged_by is not null;

create table if not exists horsegpt.stock_care (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (char_length(btrim(kind)) between 1 and 60),
  product text check (char_length(product) <= 120),
  dose text check (char_length(dose) <= 60),
  lot_number text check (char_length(lot_number) <= 60),
  given_by text check (char_length(given_by) <= 120),
  given_on date not null,
  next_due_on date,
  hold_until date,
  notes text check (char_length(notes) <= 1000),
  closed_at timestamptz,
  settled_at timestamptz,
  calendar_event_id uuid references horsegpt.calendar_events (id) on delete set null,
  logged_by uuid references auth.users (id) on delete set null,
  batch_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (batch_id, stock_id),
  check (next_due_on is null or next_due_on > given_on),
  check (hold_until is null or hold_until >= given_on)
);
create index if not exists stock_care_stock_idx on horsegpt.stock_care (stock_id, given_on desc);
create index if not exists stock_care_owner_idx on horsegpt.stock_care (owner_id, next_due_on) where closed_at is null and next_due_on is not null;
create index if not exists stock_care_hold_idx on horsegpt.stock_care (stock_id, hold_until) where hold_until is not null;
create index if not exists stock_care_calendar_idx on horsegpt.stock_care (calendar_event_id) where calendar_event_id is not null;
create index if not exists stock_care_by_idx on horsegpt.stock_care (logged_by);
comment on table horsegpt.stock_care is 'Shots, worming, vet visits and other care for stock, with the next due date and the day the animal is clear to sell. closed_at: the same care was given again since. settled_at: when that ticked its reminder off, so taking the newer care back can open it again.';

create table if not exists horsegpt.stock_care_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  steps jsonb not null check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) between 1 and 20 and pg_column_size(steps) <= 8000),
  created_at timestamptz not null default now()
);
create unique index if not exists stock_care_lists_name_idx on horsegpt.stock_care_lists (owner_id, lower(btrim(name)));
comment on table horsegpt.stock_care_lists is 'Care a member saved once, like branding day shots, to log for a whole herd in one tap.';

create table if not exists horsegpt.stock_weights (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  weighed_on date not null,
  weight_lb integer not null check (weight_lb between 1 and 4000),
  body_score numeric(2,1) check (body_score between 1 and 9),
  was_lb integer,
  logged_by uuid references auth.users (id) on delete set null,
  batch_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (batch_id, stock_id)
);
create index if not exists stock_weights_stock_idx on horsegpt.stock_weights (stock_id, weighed_on desc);
create index if not exists stock_weights_owner_idx on horsegpt.stock_weights (owner_id);
create index if not exists stock_weights_by_idx on horsegpt.stock_weights (logged_by);
comment on table horsegpt.stock_weights is 'Each time an animal was weighed, so its gain a day can be worked out. was_lb: what the animal showed before, to put back if this weight is taken off.';

create table if not exists horsegpt.stock_breeding (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  step text not null check (step in ('bred', 'check', 'birth', 'loss')),
  on_date date not null,
  sire_id uuid references horsegpt.stock_animals (id) on delete set null,
  sire_name text check (char_length(sire_name) <= 80),
  carrying boolean,
  due_on date,
  ease text check (ease in ('easy', 'helped', 'hard', 'vet')),
  calf_id uuid references horsegpt.stock_animals (id) on delete set null,
  notes text check (char_length(notes) <= 1000),
  logged_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((step = 'check') = (carrying is not null))
);
create index if not exists stock_breeding_stock_idx on horsegpt.stock_breeding (stock_id, on_date desc);
create index if not exists stock_breeding_owner_idx on horsegpt.stock_breeding (owner_id, due_on);
create index if not exists stock_breeding_sire_idx on horsegpt.stock_breeding (sire_id) where sire_id is not null;
create index if not exists stock_breeding_calf_idx on horsegpt.stock_breeding (calf_id) where calf_id is not null;
create index if not exists stock_breeding_by_idx on horsegpt.stock_breeding (logged_by);
comment on table horsegpt.stock_breeding is 'Breeding, pregnancy checks, births and losses for one mother.';

create table if not exists horsegpt.stock_checks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  herd_id uuid not null references horsegpt.stock_herds (id) on delete cascade,
  checked_on date not null,
  seen uuid[] not null default '{}' check (cardinality(seen) <= 10000),
  missing uuid[] not null default '{}' check (cardinality(missing) <= 10000),
  problems uuid[] not null default '{}' check (cardinality(problems) <= 10000),
  notes text check (char_length(notes) <= 1000),
  checked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists stock_checks_herd_idx on horsegpt.stock_checks (herd_id, checked_on desc);
create index if not exists stock_checks_owner_idx on horsegpt.stock_checks (owner_id);
create index if not exists stock_checks_by_idx on horsegpt.stock_checks (checked_by);
comment on table horsegpt.stock_checks is 'A round of checking a herd: who was seen, who was missing and who had a problem.';

create table if not exists horsegpt.stock_costs (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references horsegpt.stock_animals (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  expense_id uuid references horsegpt.expenses (id) on delete cascade,
  listing_id uuid references horsegpt.listings (id) on delete set null,
  money_in boolean not null default false,
  kind text not null check (char_length(btrim(kind)) between 1 and 60),
  cents bigint not null check (cents between 0 and 100000000000),
  on_date date not null,
  notes text check (char_length(notes) <= 300),
  logged_by uuid references auth.users (id) on delete set null,
  batch_id uuid not null,
  created_at timestamptz not null default now(),
  unique (batch_id, stock_id)
);
create index if not exists stock_costs_stock_idx on horsegpt.stock_costs (stock_id, on_date desc);
create index if not exists stock_costs_owner_idx on horsegpt.stock_costs (owner_id);
create index if not exists stock_costs_expense_idx on horsegpt.stock_costs (expense_id) where expense_id is not null;
create index if not exists stock_costs_listing_idx on horsegpt.stock_costs (listing_id) where listing_id is not null;
create index if not exists stock_costs_by_idx on horsegpt.stock_costs (logged_by);
comment on table horsegpt.stock_costs is 'Each animal''s share of a cost, and what it sold for. The cost itself is one line in Money, so it is never counted twice.';

alter table horsegpt.stock_care enable row level security;
alter table horsegpt.stock_care force row level security;
alter table horsegpt.stock_care_lists enable row level security;
alter table horsegpt.stock_care_lists force row level security;
alter table horsegpt.stock_weights enable row level security;
alter table horsegpt.stock_weights force row level security;
alter table horsegpt.stock_breeding enable row level security;
alter table horsegpt.stock_breeding force row level security;
alter table horsegpt.stock_checks enable row level security;
alter table horsegpt.stock_checks force row level security;
alter table horsegpt.stock_costs enable row level security;
alter table horsegpt.stock_costs force row level security;
create policy stock_care_see on horsegpt.stock_care for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_can(stock_id, 'health'));
create policy stock_care_lists_mine on horsegpt.stock_care_lists for select to authenticated using (owner_id = (select auth.uid()));
create policy stock_weights_see on horsegpt.stock_weights for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_can(stock_id, 'see'));
create policy stock_breeding_see on horsegpt.stock_breeding for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_can(stock_id, 'see'));
create policy stock_checks_see on horsegpt.stock_checks for select to authenticated
  using (owner_id = (select auth.uid()) or exists (select 1 from horsegpt.stock_herds h where h.id = herd_id and horsegpt.stock_right(h.owner_id, h.barn_id, 'see')));
create policy stock_costs_see on horsegpt.stock_costs for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_can(stock_id, 'money'));
revoke all on horsegpt.stock_care, horsegpt.stock_care_lists, horsegpt.stock_weights, horsegpt.stock_breeding, horsegpt.stock_checks, horsegpt.stock_costs from public, anon, authenticated;
grant select on horsegpt.stock_care, horsegpt.stock_care_lists, horsegpt.stock_weights, horsegpt.stock_breeding, horsegpt.stock_checks, horsegpt.stock_costs to authenticated;
grant select, insert, update, delete on horsegpt.stock_care, horsegpt.stock_care_lists, horsegpt.stock_weights, horsegpt.stock_breeding, horsegpt.stock_checks, horsegpt.stock_costs to service_role;

-- The animals a tap is about: the ones named, or everyone in the herd still in use or resting. Only those the member has the right to.
create or replace function horsegpt.stock_picked(p_ids uuid[], p_herd uuid, p_need text)
returns uuid[] language plpgsql stable security definer set search_path = '' as $$
declare v uuid[]; v_max integer := horsegpt.setting_int('stock_batch_max');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if cardinality(coalesce(p_ids, '{}')) > v_max then raise exception 'HG_TOO_MANY: % animals', v_max using errcode = '54000'; end if;
  if cardinality(coalesce(p_ids, '{}')) > 0 then
    select array_agg(s.id) into v from horsegpt.stock_animals s where s.id = any (p_ids) and horsegpt.stock_right(s.owner_id, s.barn_id, p_need);
  else
    select array_agg(s.id) into v from horsegpt.stock_herd_animals m join horsegpt.stock_animals s on s.id = m.stock_id
     where m.herd_id = p_herd and s.status in ('active', 'resting') and horsegpt.stock_right(s.owner_id, s.barn_id, p_need);
  end if;
  if v is null then raise exception 'HG_NO_STOCK' using errcode = '22023'; end if;
  if cardinality(v) > v_max then raise exception 'HG_TOO_MANY: % animals', v_max using errcode = '54000'; end if;
  return v;
end $$;

-- Every log below takes p_ref, made on the phone. The same p_ref twice saves once, so a line sent again after a lost signal is not doubled.
create or replace function horsegpt.stock_use_add(p_ids uuid[], p_herd uuid, p jsonb, p_ref uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[] := horsegpt.stock_picked(p_ids, p_herd, 'log'); v_n integer; v_event uuid := nullif(p ->> 'event_id', '')::uuid;
begin
  if (p ->> 'used_on')::date > current_date + 1 then raise exception 'HG_BAD_DAY' using errcode = '22023'; end if;
  if v_event is not null and not horsegpt.can_view_event(v_event) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  insert into horsegpt.stock_use_log (stock_id, owner_id, used_on, runs, what, notes, herd_id, event_id, event_name, logged_by, batch_id)
  select s.id, s.owner_id, (p ->> 'used_on')::date, (p ->> 'runs')::integer, nullif(btrim(p ->> 'what'), ''), nullif(btrim(p ->> 'notes'), ''),
         (select h.id from horsegpt.stock_herds h where h.id = p_herd and h.owner_id = s.owner_id), v_event,
         coalesce((select e.name from horsegpt.events e where e.id = v_event), nullif(btrim(p ->> 'event_name'), '')), (select auth.uid()), p_ref
    from horsegpt.stock_animals s where s.id = any (v_ids)
  on conflict (batch_id, stock_id) where batch_id is not null do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.stock_note_add(p_ids uuid[], p_on date, p_note text, p_ref uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[] := horsegpt.stock_picked(p_ids, null, 'log'); v_n integer;
begin
  insert into horsegpt.stock_health_notes (stock_id, owner_id, noted_on, note, logged_by, batch_id)
  select s.id, s.owner_id, p_on, btrim(p_note), (select auth.uid()), p_ref from horsegpt.stock_animals s where s.id = any (v_ids)
  on conflict (batch_id, stock_id) where batch_id is not null do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Words a reminder by the animals still waiting on it: a tag for one, the herd's name and a count for more.
create or replace function horsegpt.stock_care_label(p_event uuid)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.calendar_events e
     set title = left(x.kind || ': ' || case when x.n = 1 then 'tag ' || x.tag else coalesce((select h.name from horsegpt.stock_herds h where h.id = e.source_id), 'stock') || ', ' || x.n || ' head' end, 200),
         source_id = coalesce((select h.id from horsegpt.stock_herds h where h.id = e.source_id), x.first_id)
    from (select min(c.kind) kind, count(*) n, min(s.tag) tag, (array_agg(s.id order by s.tag))[1] first_id
            from horsegpt.stock_care c join horsegpt.stock_animals s on s.id = c.stock_id where c.calendar_event_id = p_event and c.closed_at is null) x
   where e.id = p_event and x.n > 0;
$$;

-- Keeps open reminders where the animal is. Once an animal or its owner leaves a barn, its part of the reminder goes from the barn's calendar to the owner's own.
-- When it comes to a barn, the reminder goes there if the owner may see health there. A new line is made because a calendar line keeps whoever made it.
create or replace function horsegpt.stock_care_rehome(p_stock uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare g record; v_event uuid;
begin
  for g in
    select c.batch_id, s.owner_id, e.id old_event, h.home, array_agg(c.id) ids
      from horsegpt.stock_care c join horsegpt.stock_animals s on s.id = c.stock_id
      join horsegpt.calendar_events e on e.id = c.calendar_event_id and e.source_table = 'stock_care' and e.status = 'open'
     cross join lateral (select case when horsegpt.flag_on('stock_team') and horsegpt._barn_access(s.owner_id, s.barn_id, 'team')
            and (e.barn_id = s.barn_id or horsegpt._barn_access(s.owner_id, s.barn_id, 'health')) then s.barn_id end home) h
     where c.stock_id = any (p_stock) and c.closed_at is null and e.barn_id is distinct from h.home and exists (select 1 from auth.users u where u.id = s.owner_id)
     group by c.batch_id, s.owner_id, e.id, h.home
  loop
    -- Animals logged together share one line wherever they go together.
    select e.id into v_event from horsegpt.stock_care c join horsegpt.calendar_events e on e.id = c.calendar_event_id
     where c.batch_id = g.batch_id and e.source_table = 'stock_care' and e.status = 'open' and e.barn_id is not distinct from g.home and (g.home is not null or e.created_by = g.owner_id) limit 1;
    if v_event is null then
      insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, notes, starts_at, all_day, tz, source_table, source_id)
      select g.owner_id, g.home, e.area_code, e.kind, e.title, e.notes, e.starts_at, e.all_day, e.tz, e.source_table, e.source_id from horsegpt.calendar_events e where e.id = g.old_event returning id into v_event;
    end if;
    update horsegpt.stock_care c set calendar_event_id = v_event where c.id = any (g.ids);
    perform horsegpt.stock_care_label(v_event);
    perform horsegpt.stock_care_label(g.old_event);
    perform horsegpt.stock_care_settle(null, array[g.old_event]);
  end loop;
end $$;
-- An animal changes barns, its owner joins or leaves a barn's team, or a barn's owner blocks them.
create or replace function horsegpt.stock_care_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'stock_animals' then
    perform horsegpt.stock_care_rehome(array[new.id]);
  elsif tg_table_name = 'barn_members' then
    perform horsegpt.stock_care_rehome(array(select s.id from horsegpt.stock_animals s where s.owner_id = new.user_id and s.barn_id = new.barn_id));
  else
    perform horsegpt.stock_care_rehome(array(select s.id from horsegpt.stock_animals s join horsegpt.profiles p on p.id = s.barn_id where s.owner_id = new.blocked and p.owner_id = new.blocker));
  end if;
  return null;
end $$;
create trigger stock_animals_care_follow after update of barn_id on horsegpt.stock_animals for each row when (old.barn_id is distinct from new.barn_id) execute function horsegpt.stock_care_follow();
create trigger barn_members_care_follow after insert or update of accepted_at, removed_at, role, can_see_health, acts_for_owner on horsegpt.barn_members for each row execute function horsegpt.stock_care_follow();
create trigger blocks_care_follow after insert on horsegpt.blocks for each row execute function horsegpt.stock_care_follow();

-- Puts care and its reminders right for these animals. Care is closed while the same kind was given again after it, and open otherwise. A reminder with no care left
-- is cancelled, one with nobody waiting is ticked off, and one ticked off here opens again when somebody waits again. One a person ticked off stays ticked off.
create or replace function horsegpt.stock_care_settle(p_stock uuid[], p_events uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid[];
begin
  with want as (
    select c.id, exists (select 1 from horsegpt.stock_care d where d.stock_id = c.stock_id and lower(btrim(d.kind)) = lower(btrim(c.kind)) and (d.given_on, d.created_at) > (c.given_on, c.created_at)) again
      from horsegpt.stock_care c where c.stock_id = any (p_stock)
  ), moved as (
    update horsegpt.stock_care c set closed_at = case when w.again then now() end from want w where w.id = c.id and (c.closed_at is not null) <> w.again returning c.calendar_event_id)
  select array_agg(distinct m.calendar_event_id) into v from moved m where m.calendar_event_id is not null;
  v := coalesce(v, '{}') || coalesce(p_events, '{}');
  update horsegpt.calendar_events e set status = 'cancelled'
   where e.id = any (v) and e.source_table = 'stock_care' and e.status = 'open' and not exists (select 1 from horsegpt.stock_care c where c.calendar_event_id = e.id);
  with done as (
    update horsegpt.calendar_events e set status = 'done', done_at = now(), done_by = (select auth.uid())
     where e.id = any (v) and e.source_table = 'stock_care' and e.status = 'open' and not exists (select 1 from horsegpt.stock_care c where c.calendar_event_id = e.id and c.closed_at is null) returning e.id, e.done_at)
  update horsegpt.stock_care c set settled_at = d.done_at from done d where c.calendar_event_id = d.id;
  with back as (
    update horsegpt.calendar_events e set status = 'open', done_at = null, done_by = null
     where e.id = any (v) and e.source_table = 'stock_care' and e.status = 'done' and exists (select 1 from horsegpt.stock_care c where c.calendar_event_id = e.id and c.closed_at is null and c.settled_at = e.done_at) returning e.id)
  update horsegpt.stock_care c set settled_at = null from back b where c.calendar_event_id = b.id;
  perform horsegpt.stock_care_rehome(p_stock);
end $$;

-- Logs one kind of care for the animals. A next due date puts one line on the calendar for all of them at one barn, under health, so only those who may see health read it.
-- The same kind given again closes the older one.
create or replace function horsegpt.stock_care_add(p_ids uuid[], p_herd uuid, p jsonb, p_ref uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[] := horsegpt.stock_picked(p_ids, p_herd, 'log'); v_me uuid := (select auth.uid()); v_n integer; v_kind text := btrim(p ->> 'kind');
  v_on date := (p ->> 'given_on')::date; v_due date := nullif(p ->> 'next_due_on', '')::date; v_tz text := coalesce(nullif(p ->> 'tz', ''), 'America/Chicago'); v_event uuid; g record;
begin
  if exists (select 1 from horsegpt.stock_care c where c.batch_id = p_ref) then return 0; end if;
  if v_on > current_date + 1 then raise exception 'HG_BAD_DAY' using errcode = '22023'; end if;
  insert into horsegpt.stock_care (stock_id, owner_id, kind, product, dose, lot_number, given_by, given_on, next_due_on, hold_until, notes, logged_by, batch_id)
  select s.id, s.owner_id, v_kind, nullif(btrim(p ->> 'product'), ''), nullif(btrim(p ->> 'dose'), ''), nullif(btrim(p ->> 'lot_number'), ''), nullif(btrim(p ->> 'given_by'), ''), v_on, v_due,
         v_on + nullif(p ->> 'hold_days', '')::integer, nullif(btrim(p ->> 'notes'), ''), v_me, p_ref
    from horsegpt.stock_animals s where s.id = any (v_ids);
  get diagnostics v_n = row_count;
  perform horsegpt.stock_care_settle(v_ids, null);
  if v_due is null then return v_n; end if;
  -- The barn's calendar, whoever logged it. An owner who may not see health there gets it on their own.
  for g in
    select x.barn, array_agg(x.id) ids from (
      select s.id, case when horsegpt.flag_on('stock_team') and (s.owner_id <> v_me or horsegpt.barn_can(s.barn_id, 'health')) then s.barn_id end barn
        from horsegpt.stock_animals s join horsegpt.stock_care c on c.stock_id = s.id and c.batch_id = p_ref and c.closed_at is null) x group by x.barn
  loop
    insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, notes, starts_at, all_day, tz, source_table, source_id)
    values (v_me, g.barn, 'health', 'stock_care', v_kind, nullif(btrim(p ->> 'product'), ''), v_due::timestamp at time zone v_tz, true, v_tz, 'stock_care', p_herd) returning id into v_event;
    update horsegpt.stock_care c set calendar_event_id = v_event where c.batch_id = p_ref and c.stock_id = any (g.ids);
    perform horsegpt.stock_care_label(v_event);
  end loop;
  return v_n;
end $$;

create or replace function horsegpt.stock_care_list_save(p_name text, p_steps jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.stock_care_lists l where l.owner_id = v_me) >= horsegpt.setting_int('stock_own_list_max') then
    raise exception 'HG_LIST_FULL: % lists', horsegpt.setting_int('stock_own_list_max') using errcode = '54000';
  end if;
  insert into horsegpt.stock_care_lists (owner_id, name, steps) values (v_me, btrim(p_name), p_steps)
  on conflict (owner_id, lower(btrim(name))) do update set steps = excluded.steps returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.stock_care_list_remove(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.stock_care_lists where id = p_id and owner_id = (select auth.uid());
$$;

-- p_rows: [{"id": animal, "lb": 612, "score": 5.5}]. The newest weight also shows on the animal.
create or replace function horsegpt.stock_weight_add(p_rows jsonb, p_on date, p_ref uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_n integer;
begin
  if p_on > current_date + 1 then raise exception 'HG_BAD_DAY' using errcode = '22023'; end if;
  select array_agg((x ->> 'id')::uuid) into v_ids from jsonb_array_elements(p_rows) x;
  if v_ids is null then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  v_ids := horsegpt.stock_picked(v_ids, null, 'log');
  insert into horsegpt.stock_weights (stock_id, owner_id, weighed_on, weight_lb, body_score, was_lb, logged_by, batch_id)
  select s.id, s.owner_id, p_on, (x ->> 'lb')::integer, nullif(x ->> 'score', '')::numeric, s.weight_lb, (select auth.uid()), p_ref
    from jsonb_array_elements(p_rows) x join horsegpt.stock_animals s on s.id = (x ->> 'id')::uuid where s.id = any (v_ids)
  on conflict (batch_id, stock_id) do nothing;
  get diagnostics v_n = row_count;
  if v_n > 0 then
    update horsegpt.stock_animals s set weight_lb = w.weight_lb
      from (select distinct on (k.stock_id) k.stock_id, k.weight_lb, k.batch_id from horsegpt.stock_weights k where k.stock_id = any (v_ids) order by k.stock_id, k.weighed_on desc, k.created_at desc) w
     where s.id = w.stock_id and w.batch_id = p_ref;
  end if;
  return v_n;
end $$;
-- Takes one weight off and puts back what the animal would show had it never been logged. It walks the later weights in the order they were logged:
-- before_with and before_without are what the animal showed with this weight and shows without it. A weight typed on the animal since then stops the walk and is left alone.
create or replace function horsegpt.stock_weight_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare g horsegpt.stock_weights%rowtype; k record; before_with integer; before_without integer;
begin
  select * into g from horsegpt.stock_weights w where w.id = p_id;
  if not found then return; end if;
  delete from horsegpt.stock_weights w where w.id = p_id;
  before_without := g.was_lb;
  before_with := case when exists (select 1 from horsegpt.stock_weights o where o.stock_id = g.stock_id and o.created_at < g.created_at and o.weighed_on > g.weighed_on) then g.was_lb else g.weight_lb end;
  for k in
    select w.*, not exists (select 1 from horsegpt.stock_weights o where o.stock_id = w.stock_id and o.created_at < w.created_at and o.weighed_on > w.weighed_on) newest
      from horsegpt.stock_weights w where w.stock_id = g.stock_id and w.created_at > g.created_at order by w.created_at
  loop
    if k.was_lb is distinct from before_with then return; end if;
    update horsegpt.stock_weights w set was_lb = before_without where w.id = k.id;
    if k.newest and g.weighed_on <= k.weighed_on then before_with := k.weight_lb; end if;
    if k.newest then before_without := k.weight_lb; end if;
  end loop;
  update horsegpt.stock_animals s set weight_lb = before_without where s.id = g.stock_id and s.weight_lb is not distinct from before_with;
end $$;

-- ---------- Breeding ----------
create or replace function horsegpt.stock_due_date(p_kind text, p_on date)
returns date language sql stable security definer set search_path = '' as $$
  select p_on + nullif(btrim(split_part(x, '=', 2)), '')::integer
    from regexp_split_to_table(horsegpt.setting('stock_gestation_days') #>> '{}', ';') x
   where lower(btrim(split_part(x, '=', 1))) = lower(btrim(p_kind)) and btrim(split_part(x, '=', 2)) ~ '^[0-9]{1,4}$' limit 1;
$$;

-- One step for one mother. A birth with a tag adds the young one to the list with its mother and father named.
create or replace function horsegpt.stock_breeding_add(p_stock uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s horsegpt.stock_animals%rowtype; v_id uuid; v_calf uuid; v_step text := p ->> 'step'; v_on date := (p ->> 'on_date')::date; v_due date := nullif(p ->> 'due_on', '')::date; v_sire uuid := nullif(p ->> 'sire_id', '')::uuid; v_sire_name text := nullif(btrim(p ->> 'sire_name'), '');
begin
  select * into s from horsegpt.stock_animals x where x.id = p_stock;
  if not found or not horsegpt.stock_right(s.owner_id, s.barn_id, 'log') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if v_on > current_date + 1 then raise exception 'HG_BAD_DAY' using errcode = '22023'; end if;
  if v_sire is not null and (v_sire = p_stock or not exists (select 1 from horsegpt.stock_animals x where x.id = v_sire and x.owner_id = s.owner_id)) then raise exception 'HG_BAD_PARENT' using errcode = '22023'; end if;
  if v_step = 'bred' and v_due is null then v_due := horsegpt.stock_due_date(coalesce(case when s.kind = 'other' then s.kind_other end, s.kind), v_on); end if;
  if v_step = 'birth' and v_sire is null and v_sire_name is null then
    select b.sire_id, b.sire_name into v_sire, v_sire_name from horsegpt.stock_breeding b where b.stock_id = p_stock and b.step = 'bred' and b.on_date < v_on order by b.on_date desc limit 1;
  end if;
  if v_step = 'birth' and nullif(btrim(p ->> 'calf_tag'), '') is not null then
    insert into horsegpt.stock_animals (owner_id, barn_id, tag, kind, kind_other, sex, born_on, color, weight_lb, breed, dam_id, sire_id, sire_name, max_runs_per_day)
    values (s.owner_id, s.barn_id, btrim(p ->> 'calf_tag'), s.kind, s.kind_other, nullif(p ->> 'calf_sex', ''), v_on, nullif(btrim(p ->> 'calf_color'), ''), nullif(p ->> 'calf_weight', '')::integer, s.breed, p_stock, v_sire, v_sire_name,
            horsegpt.setting_int('stock_max_runs')) returning id into v_calf;
    if nullif(p ->> 'calf_weight', '') is not null then
      insert into horsegpt.stock_weights (stock_id, owner_id, weighed_on, weight_lb, logged_by, batch_id) values (v_calf, s.owner_id, v_on, (p ->> 'calf_weight')::integer, (select auth.uid()), gen_random_uuid());
    end if;
  end if;
  insert into horsegpt.stock_breeding (stock_id, owner_id, step, on_date, sire_id, sire_name, carrying, due_on, ease, calf_id, notes, logged_by)
  values (p_stock, s.owner_id, v_step, v_on, v_sire, v_sire_name, case when v_step = 'check' then (p ->> 'carrying')::boolean end, case when v_step in ('bred', 'check') then v_due end,
          case when v_step = 'birth' then nullif(p ->> 'ease', '') end, v_calf, nullif(btrim(p ->> 'notes'), ''), (select auth.uid())) returning id into v_id;
  return v_id;
end $$;

-- ---------- Head checks ----------
create or replace function horsegpt.stock_check_add(p_herd uuid, p_seen uuid[], p_problems jsonb, p_on date, p_notes text, p_ref uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare h horsegpt.stock_herds%rowtype; v_all uuid[]; v_seen uuid[]; v_bad uuid[]; x jsonb;
begin
  select * into h from horsegpt.stock_herds g where g.id = p_herd;
  if not found or not horsegpt.stock_right(h.owner_id, h.barn_id, 'log') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.stock_checks c where c.id = p_ref) then return p_ref; end if;
  v_all := horsegpt.stock_picked('{}', p_herd, 'log');
  select coalesce(array_agg(a), '{}') into v_bad from unnest(v_all) a where a in (select (e ->> 'id')::uuid from jsonb_array_elements(p_problems) e);
  select coalesce(array_agg(a), '{}') into v_seen from unnest(v_all) a where a = any (p_seen) or a = any (v_bad);
  insert into horsegpt.stock_checks (id, owner_id, herd_id, checked_on, seen, missing, problems, notes, checked_by)
  values (p_ref, h.owner_id, p_herd, p_on, v_seen, array(select a from unnest(v_all) a where a <> all (v_seen)), v_bad, nullif(btrim(p_notes), ''), (select auth.uid()));
  for x in select * from jsonb_array_elements(p_problems) loop
    if (x ->> 'id')::uuid = any (v_bad) then perform horsegpt.stock_note_add(array[(x ->> 'id')::uuid], p_on, coalesce(nullif(btrim(x ->> 'note'), ''), 'Problem seen on a check'), p_ref); end if;
  end loop;
  return p_ref;
end $$;

-- ---------- Costs ----------
-- One bill for the animals: one line in Money, and each animal's equal share here. Odd cents go to the first animals, so the shares add up to the bill.
create or replace function horsegpt.stock_cost_add(p_ids uuid[], p_herd uuid, p jsonb, p_ref uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_cents bigint := (p ->> 'cents')::bigint; v_kind text := btrim(p ->> 'kind'); v_expense uuid; v_n integer; v_barn uuid; v_barns integer; v_what text;
begin
  select c.expense_id into v_expense from horsegpt.stock_costs c where c.batch_id = p_ref limit 1;
  if found then return v_expense; end if;
  v_ids := horsegpt.stock_picked(p_ids, p_herd, 'money'); v_n := cardinality(v_ids);
  if cardinality(coalesce(p_ids, '{}')) > v_n then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  select (array_agg(s.barn_id))[1], count(distinct coalesce(s.barn_id::text, ''))::integer, case when v_n = 1 then 'Tag ' || min(s.tag) else v_n || ' head of stock' end into v_barn, v_barns, v_what from horsegpt.stock_animals s where s.id = any (v_ids);
  if v_barns > 1 or not horsegpt.barn_can(v_barn, 'money') then v_barn := null; end if;
  v_what := coalesce((select h.name || ', ' || v_n || ' head' from horsegpt.stock_herds h where h.id = p_herd and cardinality(coalesce(p_ids, '{}')) = 0), v_what);
  insert into horsegpt.expenses (created_by, barn_id, kind, amount_cents, spent_on, vendor, notes)
  values ((select auth.uid()), v_barn, case lower(v_kind) when 'feed' then 'feed' when 'vet' then 'vet' when 'medicine' then 'vet' when 'hauling' then 'hauling' when 'labor' then 'staff' else 'other' end,
          v_cents, (p ->> 'on_date')::date, nullif(btrim(p ->> 'vendor'), ''), left(v_kind || ': ' || v_what || coalesce('. ' || nullif(btrim(p ->> 'notes'), ''), ''), 1000)) returning id into v_expense;
  insert into horsegpt.stock_costs (stock_id, owner_id, expense_id, kind, cents, on_date, notes, logged_by, batch_id)
  select s.id, s.owner_id, v_expense, v_kind, v_cents / v_n + case when row_number() over (order by s.tag, s.id) <= v_cents % v_n then 1 else 0 end, (p ->> 'on_date')::date, nullif(btrim(p ->> 'notes'), ''), (select auth.uid()), p_ref
    from horsegpt.stock_animals s where s.id = any (v_ids);
  return v_expense;
end $$;

-- ---------- Undo ----------
-- Takes back one tap: everything logged with that p_ref, by the person who logged it while they are still on the team, or someone who can edit the stock.
create or replace function horsegpt.stock_undo(p_ref uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n integer := 0; k integer; v_events uuid[]; v_stock uuid[]; v_weights uuid[]; w uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from horsegpt.stock_use_log u where u.batch_id = p_ref and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit')); get diagnostics k = row_count; v_n := v_n + k;
  delete from horsegpt.stock_health_notes u where u.batch_id = p_ref and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit')); get diagnostics k = row_count; v_n := v_n + k;
  with gone as (delete from horsegpt.stock_care u where u.batch_id = p_ref and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit')) returning u.stock_id, u.calendar_event_id)
  select array_agg(g.stock_id), array_agg(distinct g.calendar_event_id) filter (where g.calendar_event_id is not null), count(*)::integer into v_stock, v_events, k from gone g; v_n := v_n + k;
  perform horsegpt.stock_care_settle(v_stock, v_events);
  select array_agg(u.id) into v_weights from horsegpt.stock_weights u where u.batch_id = p_ref and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit'));
  foreach w in array coalesce(v_weights, '{}') loop perform horsegpt.stock_weight_drop(w); v_n := v_n + 1; end loop;
  delete from horsegpt.expenses e where e.id in (select c.expense_id from horsegpt.stock_costs c where c.batch_id = p_ref and horsegpt.stock_can(c.stock_id, 'money') and (c.logged_by = v_me or horsegpt.stock_can(c.stock_id, 'edit'))); get diagnostics k = row_count; v_n := v_n + k;
  delete from horsegpt.stock_animals s where s.import_ref = p_ref and horsegpt.stock_right(s.owner_id, s.barn_id, 'edit')
     and not exists (select 1 from horsegpt.stock_use_log u where u.stock_id = s.id) and not exists (select 1 from horsegpt.stock_care c where c.stock_id = s.id)
     and not exists (select 1 from horsegpt.stock_costs c where c.stock_id = s.id) and not exists (select 1 from horsegpt.stock_weights w where w.stock_id = s.id); get diagnostics k = row_count; v_n := v_n + k;
  return v_n;
end $$;

-- Takes one line off one animal's record. A sale price needs the money right too.
create or replace function horsegpt.stock_line_remove(p_table text, p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_event uuid; v_stock uuid; v_n integer := 0;
begin
  if p_table = 'use' then delete from horsegpt.stock_use_log u where u.id = p_id and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit'));
  elsif p_table = 'health' then delete from horsegpt.stock_health_notes u where u.id = p_id and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit'));
  elsif p_table = 'breeding' then delete from horsegpt.stock_breeding u where u.id = p_id and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit'));
  elsif p_table = 'sale' then delete from horsegpt.stock_costs u where u.id = p_id and u.money_in and horsegpt.stock_can(u.stock_id, 'money') and horsegpt.stock_can(u.stock_id, 'edit');
  elsif p_table = 'care' then
    delete from horsegpt.stock_care u where u.id = p_id and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit')) returning u.stock_id, u.calendar_event_id into v_stock, v_event;
    get diagnostics v_n = row_count;
    perform horsegpt.stock_care_settle(array[v_stock], array[v_event]);
    return v_n > 0;
  elsif p_table = 'weight' then
    if not exists (select 1 from horsegpt.stock_weights u where u.id = p_id and ((u.logged_by = v_me and horsegpt.stock_can(u.stock_id, 'log')) or horsegpt.stock_can(u.stock_id, 'edit'))) then return false; end if;
    perform horsegpt.stock_weight_drop(p_id);
    return true;
  else raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

-- Takes an animal off for good. Only its owner can, and its reminders go with it.
create or replace function horsegpt.stock_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_events uuid[];
begin
  select array_agg(distinct c.calendar_event_id) into v_events from horsegpt.stock_care c join horsegpt.stock_animals s on s.id = c.stock_id where s.id = p_id and s.owner_id = (select auth.uid()) and c.calendar_event_id is not null;
  delete from horsegpt.stock_animals s where s.id = p_id and s.owner_id = (select auth.uid());
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  perform horsegpt.stock_care_settle(null, v_events);
  return true;
end $$;

-- ---------- Due ----------
-- Care due within the days given, and any reminder ticked off on Today left out.
create or replace function horsegpt.stock_care_due(p_days integer)
returns table (id uuid, stock_id uuid, tag text, kind text, product text, next_due_on date) language sql stable security definer set search_path = '' as $$
  select c.id, c.stock_id, s.tag, c.kind, c.product, c.next_due_on
    from horsegpt.stock_care c join horsegpt.stock_animals s on s.id = c.stock_id left join horsegpt.calendar_events e on e.id = c.calendar_event_id
   where c.closed_at is null and c.next_due_on <= current_date + p_days and s.status in ('active', 'resting') and coalesce(e.status, 'open') = 'open'
     and horsegpt.stock_right(s.owner_id, s.barn_id, 'health')
   order by c.next_due_on, s.tag limit 2000;
$$;

revoke all on function horsegpt.stock_picked(uuid[], uuid, text), horsegpt.stock_use_add(uuid[], uuid, jsonb, uuid), horsegpt.stock_note_add(uuid[], date, text, uuid), horsegpt.stock_care_settle(uuid[], uuid[]), horsegpt.stock_care_label(uuid), horsegpt.stock_care_rehome(uuid[]), horsegpt.stock_care_follow(), horsegpt.stock_weight_drop(uuid),
  horsegpt.stock_care_add(uuid[], uuid, jsonb, uuid), horsegpt.stock_care_list_save(text, jsonb), horsegpt.stock_care_list_remove(uuid), horsegpt.stock_weight_add(jsonb, date, uuid),
  horsegpt.stock_due_date(text, date), horsegpt.stock_breeding_add(uuid, jsonb), horsegpt.stock_check_add(uuid, uuid[], jsonb, date, text, uuid), horsegpt.stock_cost_add(uuid[], uuid, jsonb, uuid),
  horsegpt.stock_undo(uuid), horsegpt.stock_delete(uuid), horsegpt.stock_line_remove(text, uuid), horsegpt.stock_care_due(integer) from public, anon, authenticated;
grant execute on function horsegpt.stock_use_add(uuid[], uuid, jsonb, uuid), horsegpt.stock_note_add(uuid[], date, text, uuid),
  horsegpt.stock_care_add(uuid[], uuid, jsonb, uuid), horsegpt.stock_care_list_save(text, jsonb), horsegpt.stock_care_list_remove(uuid), horsegpt.stock_weight_add(jsonb, date, uuid),
  horsegpt.stock_breeding_add(uuid, jsonb), horsegpt.stock_check_add(uuid, uuid[], jsonb, date, text, uuid), horsegpt.stock_cost_add(uuid[], uuid, jsonb, uuid),
  horsegpt.stock_undo(uuid), horsegpt.stock_delete(uuid), horsegpt.stock_line_remove(text, uuid), horsegpt.stock_care_due(integer) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('stock_care', 'id', '{id}', 'health_compliance_cert', 'stock_care', null, null, 'owner_id', 'owned_by', true, true, 'Care given to stock, made a node when first looked up'),
  ('stock_care_lists', 'id', '{id}', 'document_artifact', 'stock_care_list', null, null, 'owner_id', 'owned_by', true, true, 'A saved list of care, made a node when first looked up'),
  ('stock_weights', 'id', '{id}', 'document_artifact', 'stock_weight', null, null, 'owner_id', 'owned_by', true, true, 'A weight of one animal, made a node when first looked up'),
  ('stock_breeding', 'id', '{id}', 'breeding_event', 'stock_breeding', null, null, 'owner_id', 'owned_by', true, true, 'A breeding, check or birth, made a node when first looked up'),
  ('stock_checks', 'id', '{id}', 'herd_or_lot', 'stock_check', null, null, 'owner_id', 'owned_by', true, true, 'A round of checking a herd, made a node when first looked up'),
  ('stock_costs', 'id', '{id}', 'document_artifact', 'stock_cost', null, null, 'owner_id', 'owned_by', true, true, 'One animal''s share of a cost or sale, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger stock_care_node after delete on horsegpt.stock_care for each row execute function core.sync_node_trigger();
create trigger stock_care_lists_node after delete on horsegpt.stock_care_lists for each row execute function core.sync_node_trigger();
create trigger stock_weights_node after delete on horsegpt.stock_weights for each row execute function core.sync_node_trigger();
create trigger stock_breeding_node after delete on horsegpt.stock_breeding for each row execute function core.sync_node_trigger();
create trigger stock_checks_node after delete on horsegpt.stock_checks for each row execute function core.sync_node_trigger();
create trigger stock_costs_node after delete on horsegpt.stock_costs for each row execute function core.sync_node_trigger();
