-- Bills to pay with due dates on the calendar, budgets, and savings goals. Copies the repeating bills and budgets members already saved; the old copies stay where they are.
-- Additive. Undo: supabase/undo/UNDO_20261226211200_horsegpt_money_plan.sql

create table if not exists horsegpt.money_bills (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  series_id uuid not null default gen_random_uuid(),
  payee text not null check (char_length(btrim(payee)) between 1 and 120),
  category_id uuid references horsegpt.barnledger_categories (id) on delete set null,
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  due_on date not null,
  repeats text not null default 'none' check (repeats in ('none', 'weekly', 'biweekly', 'monthly', 'quarterly', 'twice_a_year', 'yearly')),
  due_day smallint not null default 1 check (due_day between 1 and 31),
  repeat_until date,
  remind_days smallint not null default 2 check (remind_days between 0 and 30),
  autopay boolean not null default false,
  notes text check (char_length(notes) <= 1000),
  status text not null default 'open' check (status in ('open', 'paid', 'skipped')),
  paid_on date,
  expense_id uuid references horsegpt.expenses (id) on delete set null,
  policy_id uuid,
  old_key text check (char_length(old_key) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists money_bills_owner_idx on horsegpt.money_bills (created_by, status, due_on);
create index if not exists money_bills_barn_idx on horsegpt.money_bills (barn_id, status, due_on) where barn_id is not null;
create index if not exists money_bills_series_idx on horsegpt.money_bills (series_id);
create index if not exists money_bills_category_idx on horsegpt.money_bills (category_id) where category_id is not null;
create index if not exists money_bills_expense_idx on horsegpt.money_bills (expense_id) where expense_id is not null;
create unique index if not exists money_bills_old_once on horsegpt.money_bills (created_by, old_key) where old_key is not null;
comment on table horsegpt.money_bills is 'Bills a member or barn has to pay. Paying one writes the expense and, when it repeats, the next bill.';

create table if not exists horsegpt.money_bill_horses (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references horsegpt.money_bills (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  unique (bill_id, animal_id)
);
create index if not exists money_bill_horses_animal_idx on horsegpt.money_bill_horses (animal_id);
comment on table horsegpt.money_bill_horses is 'The horses a bill is for. Paying it splits the cost equally between them.';

create table if not exists horsegpt.money_budgets (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  category_id uuid references horsegpt.barnledger_categories (id) on delete cascade,
  period text not null default 'month' check (period in ('month', 'year')),
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists money_budgets_once on horsegpt.money_budgets (coalesce(barn_id, created_by), coalesce(animal_id, '00000000-0000-0000-0000-000000000000'), coalesce(category_id, '00000000-0000-0000-0000-000000000000'), period);
create index if not exists money_budgets_owner_idx on horsegpt.money_budgets (created_by);
create index if not exists money_budgets_barn_idx on horsegpt.money_budgets (barn_id) where barn_id is not null;
create index if not exists money_budgets_animal_idx on horsegpt.money_budgets (animal_id) where animal_id is not null;
create index if not exists money_budgets_category_idx on horsegpt.money_budgets (category_id) where category_id is not null;
comment on table horsegpt.money_budgets is 'The most a member or barn wants to spend in a month or year: in all, on one category, on one horse, or both.';

create table if not exists horsegpt.money_goals (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  target_cents bigint not null check (target_cents between 1 and 100000000000),
  by_on date,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists money_goals_owner_idx on horsegpt.money_goals (created_by);
create index if not exists money_goals_barn_idx on horsegpt.money_goals (barn_id) where barn_id is not null;
create index if not exists money_goals_animal_idx on horsegpt.money_goals (animal_id) where animal_id is not null;
comment on table horsegpt.money_goals is 'Something a member or barn is saving for, like a trailer or a futurity.';

create table if not exists horsegpt.money_goal_adds (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references horsegpt.money_goals (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount_cents bigint not null check (amount_cents <> 0 and amount_cents between -100000000000 and 100000000000),
  added_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists money_goal_adds_goal_idx on horsegpt.money_goal_adds (goal_id, added_on);
create index if not exists money_goal_adds_by_idx on horsegpt.money_goal_adds (created_by);
comment on table horsegpt.money_goal_adds is 'Money set aside for a goal, or taken back out. It is a note: no money moves.';

alter table horsegpt.money_bills enable row level security;
alter table horsegpt.money_bills force row level security;
alter table horsegpt.money_bill_horses enable row level security;
alter table horsegpt.money_bill_horses force row level security;
alter table horsegpt.money_budgets enable row level security;
alter table horsegpt.money_budgets force row level security;
alter table horsegpt.money_goals enable row level security;
alter table horsegpt.money_goals force row level security;
alter table horsegpt.money_goal_adds enable row level security;
alter table horsegpt.money_goal_adds force row level security;
create policy money_bills_read on horsegpt.money_bills for select to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy money_bill_horses_read on horsegpt.money_bill_horses for select to authenticated using (exists (select 1 from horsegpt.money_bills b where b.id = bill_id));
create policy money_budgets_read on horsegpt.money_budgets for select to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy money_budgets_add on horsegpt.money_budgets for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.money_can(created_by, barn_id, true) and horsegpt.money_horse_ok(animal_id, barn_id));
create policy money_budgets_change on horsegpt.money_budgets for update to authenticated using (horsegpt.money_can(created_by, barn_id, true)) with check (horsegpt.money_can(created_by, barn_id, true));
create policy money_budgets_drop on horsegpt.money_budgets for delete to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy money_goals_read on horsegpt.money_goals for select to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy money_goals_add on horsegpt.money_goals for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.money_can(created_by, barn_id, true) and horsegpt.money_horse_ok(animal_id, barn_id));
create policy money_goals_change on horsegpt.money_goals for update to authenticated using (horsegpt.money_can(created_by, barn_id, true)) with check (horsegpt.money_can(created_by, barn_id, true) and horsegpt.money_horse_ok(animal_id, barn_id));
create policy money_goals_drop on horsegpt.money_goals for delete to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy money_goal_adds_read on horsegpt.money_goal_adds for select to authenticated using (exists (select 1 from horsegpt.money_goals g where g.id = goal_id));
create policy money_goal_adds_add on horsegpt.money_goal_adds for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.money_goals g where g.id = goal_id));
create policy money_goal_adds_drop on horsegpt.money_goal_adds for delete to authenticated using (exists (select 1 from horsegpt.money_goals g where g.id = goal_id));
revoke all on horsegpt.money_bills, horsegpt.money_bill_horses, horsegpt.money_budgets, horsegpt.money_goals, horsegpt.money_goal_adds from public, anon, authenticated;
grant select on horsegpt.money_bills, horsegpt.money_bill_horses, horsegpt.money_budgets, horsegpt.money_goals, horsegpt.money_goal_adds to authenticated;
grant insert (created_by, barn_id, animal_id, category_id, period, amount_cents), update (amount_cents), delete on horsegpt.money_budgets to authenticated;
grant insert (created_by, barn_id, animal_id, name, target_cents, by_on), update (name, target_cents, by_on, done_at, animal_id), delete on horsegpt.money_goals to authenticated;
grant insert (created_by, goal_id, amount_cents, added_on), delete on horsegpt.money_goal_adds to authenticated;
grant select, insert, update, delete on horsegpt.money_bills, horsegpt.money_bill_horses, horsegpt.money_budgets, horsegpt.money_goals, horsegpt.money_goal_adds to service_role;
create trigger money_bills_touch before update on horsegpt.money_bills for each row execute function horsegpt.touch_updated_at();
create trigger money_budgets_touch before update on horsegpt.money_budgets for each row execute function horsegpt.touch_updated_at();
create trigger money_bills_category before insert or update of category_id, barn_id on horsegpt.money_bills for each row execute function horsegpt.money_category_guard();
create trigger money_budgets_category before insert or update of category_id, barn_id on horsegpt.money_budgets for each row execute function horsegpt.money_category_guard();
create trigger money_goals_touch before update on horsegpt.money_goals for each row execute function horsegpt.touch_updated_at();

-- ---------- Bills ----------
-- The due day after this one. A bill due on the 31st falls on the last day of a short month and goes back to the 31st after it.
create or replace function horsegpt.money_next_due(p_due date, p_repeats text, p_day integer)
returns date language sql immutable set search_path = '' as $$
  select case p_repeats when 'weekly' then p_due + 7 when 'biweekly' then p_due + 14
    else (select m + least(p_day, extract(day from (m + interval '1 month' - interval '1 day'))::int) - 1
            from (select (date_trunc('month', p_due) + make_interval(months => case p_repeats when 'monthly' then 1 when 'quarterly' then 3 when 'twice_a_year' then 6 when 'yearly' then 12 end))::date m) x
           where p_repeats in ('monthly', 'quarterly', 'twice_a_year', 'yearly')) end;
$$;

-- The bill's due date on the calendar: private for a member's own bill. A barn's bill shows to the people who have money access at that barn, and only while they have it.
create or replace function horsegpt.money_bill_calendar(p_bill uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare b horsegpt.money_bills%rowtype; v_ev uuid;
begin
  select * into b from horsegpt.money_bills where id = p_bill;
  delete from horsegpt.calendar_events where source_table = 'money_bills' and source_id = p_bill and status = 'open';
  if b.id is null or b.status <> 'open' then return; end if;
  b.created_by := horsegpt.money_keeper(b.created_by, b.barn_id);
  insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, visibility, source_table, source_id)
  values (b.created_by, b.barn_id, 'money', 'bill_due', left('Bill due: ' || b.payee, 200), b.due_on::timestamp at time zone 'UTC', true, case when b.barn_id is null then 'private' else 'shared' end, 'money_bills', b.id) returning id into v_ev;
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before) values (v_ev, b.created_by, b.remind_days * 1440) on conflict do nothing;
end $$;

create or replace function horsegpt.money_bill_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_barn uuid := nullif(p ->> 'barn_id', '')::uuid; v_id uuid := p_id; v_due date := (p ->> 'due_on')::date; b horsegpt.money_bills%rowtype;
  v_horses uuid[] := array(select x::uuid from jsonb_array_elements_text(coalesce(p -> 'horses', '[]'::jsonb)) x);
begin
  if not horsegpt.flag_on('money_bills') then raise exception 'HG_OFF: bills are switched off' using errcode = '22023'; end if;
  if v_id is null then
    if not horsegpt.money_can(v_me, v_barn, true) then raise exception 'HG_NOT_ALLOWED: bills need money access' using errcode = '42501'; end if;
  else
    select * into b from horsegpt.money_bills where id = v_id for update;
    if not found or not horsegpt.money_can(b.created_by, b.barn_id, true) then raise exception 'HG_NOT_FOUND: that bill is gone' using errcode = '22023'; end if;
    v_barn := b.barn_id;
    if b.status <> 'open' then raise exception 'HG_NOT_OPEN: that bill is already done' using errcode = '22023'; end if;
  end if;
  if exists (select 1 from unnest(v_horses) h where not horsegpt.money_horse_ok(h, v_barn)) then raise exception 'HG_NOT_FOUND: one of those horses is not yours to pick' using errcode = '42501'; end if;
  if v_id is null then
    insert into horsegpt.money_bills (created_by, barn_id, payee, category_id, amount_cents, due_on, repeats, due_day, repeat_until, remind_days, autopay, notes, old_key)
    values (v_me, v_barn, btrim(p ->> 'payee'), nullif(p ->> 'category_id', '')::uuid, (p ->> 'amount_cents')::bigint, v_due, coalesce(p ->> 'repeats', 'none'), extract(day from v_due)::int,
            nullif(p ->> 'repeat_until', '')::date, coalesce((p ->> 'remind_days')::int, horsegpt.setting_int('money_bill_remind_days')), coalesce((p ->> 'autopay')::boolean, false), nullif(btrim(p ->> 'notes'), ''), p ->> 'old_key')
    on conflict (created_by, old_key) where old_key is not null do nothing returning id into v_id;
    if v_id is null then select m.id into v_id from horsegpt.money_bills m where m.created_by = v_me and m.old_key = p ->> 'old_key'; return v_id; end if;
  else
    update horsegpt.money_bills set payee = btrim(p ->> 'payee'), category_id = nullif(p ->> 'category_id', '')::uuid, amount_cents = (p ->> 'amount_cents')::bigint, due_on = v_due,
      repeats = coalesce(p ->> 'repeats', 'none'), due_day = case when v_due = due_on then due_day else extract(day from v_due)::int end, repeat_until = nullif(p ->> 'repeat_until', '')::date,
      remind_days = coalesce((p ->> 'remind_days')::int, remind_days), autopay = coalesce((p ->> 'autopay')::boolean, false), notes = nullif(btrim(p ->> 'notes'), '') where id = v_id;
    delete from horsegpt.money_bill_horses where bill_id = v_id;
  end if;
  insert into horsegpt.money_bill_horses (bill_id, animal_id) select v_id, h from unnest(v_horses) h on conflict do nothing;
  perform horsegpt.money_bill_calendar(v_id);
  return v_id;
end $$;

-- Closes a bill: paid writes the expense (split equally between its horses), skipped writes nothing. A repeating bill makes its next one. Safe to press twice.
create or replace function horsegpt.money_bill_done(p_id uuid, p_paid boolean, p_paid_on date default current_date, p_amount_cents bigint default null, p_paid_how text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.money_bills%rowtype; v_exp uuid; v_next uuid; v_due date; v_cents bigint; v_horses uuid[]; v_n int;
begin
  select * into b from horsegpt.money_bills where id = p_id for update;
  if not found or not horsegpt.money_can(b.created_by, b.barn_id, true) then raise exception 'HG_NOT_FOUND: that bill is gone' using errcode = '22023'; end if;
  if b.status <> 'open' then return jsonb_build_object('already', true, 'expense_id', b.expense_id); end if;
  v_cents := coalesce(p_amount_cents, b.amount_cents);
  v_horses := array(select h.animal_id from horsegpt.money_bill_horses h where h.bill_id = b.id order by h.animal_id);
  v_n := cardinality(v_horses);
  if p_paid then
    if horsegpt.money_locked(b.created_by, b.barn_id, coalesce(p_paid_on, current_date)) then raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023'; end if;
    insert into horsegpt.expenses (created_by, barn_id, animal_id, kind, category_id, amount_cents, spent_on, vendor, notes, paid_how, source_table, source_id)
    values (b.created_by, b.barn_id, case when v_n = 1 then v_horses[1] end, coalesce((select c.base_kind from horsegpt.barnledger_categories c where c.id = b.category_id), 'other'),
            b.category_id, v_cents, coalesce(p_paid_on, current_date), b.payee, b.notes, p_paid_how, 'money_bills', b.id) returning id into v_exp;
    if v_n > 1 then
      insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents)
      select v_exp, h, v_cents / v_n + case when i <= v_cents % v_n then 1 else 0 end from unnest(v_horses) with ordinality u (h, i);
    end if;
  end if;
  update horsegpt.money_bills set status = case when p_paid then 'paid' else 'skipped' end, paid_on = case when p_paid then coalesce(p_paid_on, current_date) end, expense_id = v_exp where id = b.id;
  update horsegpt.calendar_events set status = case when p_paid then 'done' else 'skipped' end, done_at = now(), done_by = v_me where source_table = 'money_bills' and source_id = b.id and status = 'open';
  v_due := horsegpt.money_next_due(b.due_on, b.repeats, b.due_day);
  if v_due is not null and (b.repeat_until is null or v_due <= b.repeat_until) then
    insert into horsegpt.money_bills (created_by, barn_id, series_id, payee, category_id, amount_cents, due_on, repeats, due_day, repeat_until, remind_days, autopay, notes, policy_id)
    values (b.created_by, b.barn_id, b.series_id, b.payee, b.category_id, b.amount_cents, v_due, b.repeats, b.due_day, b.repeat_until, b.remind_days, b.autopay, b.notes, b.policy_id) returning id into v_next;
    insert into horsegpt.money_bill_horses (bill_id, animal_id) select v_next, h from unnest(v_horses) h;
    perform horsegpt.money_bill_calendar(v_next);
  end if;
  return jsonb_build_object('already', false, 'expense_id', v_exp, 'next_id', v_next, 'next_due', case when v_next is not null then v_due end);
end $$;

-- Takes back "paid" or "skipped": the expense it wrote and the next bill it made go, as long as nobody touched that next bill.
create or replace function horsegpt.money_bill_reopen(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare b horsegpt.money_bills%rowtype; n uuid;
begin
  select * into b from horsegpt.money_bills where id = p_id for update;
  if not found or not horsegpt.money_can(b.created_by, b.barn_id, true) then raise exception 'HG_NOT_FOUND: that bill is gone' using errcode = '22023'; end if;
  if b.status = 'open' then return; end if;
  if b.expense_id is not null and horsegpt.money_locked(b.created_by, b.barn_id, b.paid_on) then raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.money_bills x where x.series_id = b.series_id and x.due_on > b.due_on and x.status <> 'open') then
    raise exception 'HG_LATER_DONE: a later bill in this set is already done. Open that one first' using errcode = '22023';
  end if;
  for n in select x.id from horsegpt.money_bills x where x.series_id = b.series_id and x.due_on > b.due_on and x.status = 'open' loop
    delete from horsegpt.calendar_events where source_table = 'money_bills' and source_id = n;
    delete from horsegpt.money_bills where id = n;
  end loop;
  delete from horsegpt.expenses where id = b.expense_id;
  update horsegpt.money_bills set status = 'open', paid_on = null, expense_id = null where id = b.id;
  delete from horsegpt.calendar_events where source_table = 'money_bills' and source_id = b.id;
  perform horsegpt.money_bill_calendar(b.id);
end $$;

create or replace function horsegpt.money_bill_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.money_bills b where b.id = p_id and horsegpt.money_can(b.created_by, b.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that bill is gone' using errcode = '22023'; end if;
  delete from horsegpt.calendar_events where source_table = 'money_bills' and source_id = p_id and status = 'open';
end $$;

revoke all on function horsegpt.money_next_due(date, text, integer), horsegpt.money_bill_calendar(uuid), horsegpt.money_bill_save(uuid, jsonb), horsegpt.money_bill_done(uuid, boolean, date, bigint, text),
  horsegpt.money_bill_reopen(uuid), horsegpt.money_bill_drop(uuid) from public, anon, authenticated;
grant execute on function horsegpt.money_bill_save(uuid, jsonb), horsegpt.money_bill_done(uuid, boolean, date, bigint, text), horsegpt.money_bill_reopen(uuid), horsegpt.money_bill_drop(uuid) to authenticated;

-- ---------- What members already saved ----------
insert into horsegpt.money_budgets (created_by, category_id, period, amount_cents)
select s.user_id, c.id, 'month', (b.value #>> '{}')::numeric::bigint
  from horsegpt.member_settings s cross join lateral jsonb_each(s.budgets) b
  join horsegpt.barnledger_categories c on c.owner_id is null and c.kind = 'expense' and c.category_key = case b.key when 'board' then 'board_paid' else b.key end
 where jsonb_typeof(s.budgets) = 'object' and jsonb_typeof(b.value) = 'number' and (b.value #>> '{}')::numeric between 1 and 100000000000
on conflict do nothing;
with old as (
  select s.user_id, r.value v, make_date(extract(year from current_date)::int, extract(month from current_date)::int, 1) m
    from horsegpt.member_settings s cross join lateral jsonb_array_elements(s.recurring_bills) r
   where jsonb_typeof(s.recurring_bills) = 'array' and r.value ->> 'cents' ~ '^[1-9][0-9]{0,10}$' and r.value ->> 'day' ~ '^([1-9]|[12][0-9]|3[01])$' and btrim(coalesce(r.value ->> 'label', '')) <> ''),
due as (
  select o.user_id, o.v, (o.v ->> 'day')::int d, x.made, horsegpt.money_next_due(case when x.made then o.m else (o.m - interval '1 month')::date end, 'monthly', (o.v ->> 'day')::int) due_on
    from old o cross join lateral (select exists (select 1 from horsegpt.expenses e where e.created_by = o.user_id and e.notes like '%recurring:' || (o.v ->> 'id') || ':' || to_char(o.m, 'YYYY-MM') || '%') made) x)
insert into horsegpt.money_bills (created_by, payee, category_id, amount_cents, due_on, repeats, due_day, notes, old_key)
select d.user_id, left(coalesce(nullif(btrim(d.v ->> 'vendor'), ''), btrim(d.v ->> 'label')), 120),
       (select c.id from horsegpt.barnledger_categories c where c.owner_id is null and c.kind = 'expense' and c.category_key = case d.v ->> 'kind' when 'board' then 'board_paid' else d.v ->> 'kind' end),
       (d.v ->> 'cents')::bigint, d.due_on, 'monthly', d.d, left(btrim(d.v ->> 'label'), 1000), left(d.v ->> 'id', 60)
  from due d
on conflict do nothing;
insert into horsegpt.money_bill_horses (bill_id, animal_id)
select b.id, a.id from horsegpt.money_bills b join horsegpt.member_settings s on s.user_id = b.created_by
  cross join lateral jsonb_array_elements(s.recurring_bills) r cross join lateral jsonb_array_elements_text(coalesce(r.value -> 'horses', '[]'::jsonb)) h
  join horsegpt.animals a on a.id::text = h
 where b.old_key = left(r.value ->> 'id', 60)
on conflict do nothing;
select horsegpt.money_bill_calendar(b.id) from horsegpt.money_bills b where b.old_key is not null and b.status = 'open';

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('money_bills', 'id', '{id}', 'financial_ledger_entry', 'money_bill', null, null, 'created_by', 'belongs_to', true, true, 'A bill to pay, made a node when first looked up'),
  ('money_bill_horses', 'id', '{id}', 'financial_ledger_entry', 'money_bill_horse', null, null, null, 'belongs_to', true, true, 'A horse a bill is for, made a node when first looked up'),
  ('money_budgets', 'id', '{id}', 'financial_ledger_entry', 'money_budget', null, null, 'created_by', 'belongs_to', true, true, 'A budget, made a node when first looked up'),
  ('money_goals', 'id', '{id}', 'financial_ledger_entry', 'money_goal', null, null, 'created_by', 'belongs_to', true, true, 'A savings goal, made a node when first looked up'),
  ('money_goal_adds', 'id', '{id}', 'financial_ledger_entry', 'money_goal_add', null, null, 'created_by', 'belongs_to', true, true, 'Money set aside for a goal, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger money_bills_node after delete on horsegpt.money_bills for each row execute function core.sync_node_trigger();
create trigger money_bill_horses_node after delete on horsegpt.money_bill_horses for each row execute function core.sync_node_trigger();
create trigger money_budgets_node after delete on horsegpt.money_budgets for each row execute function core.sync_node_trigger();
create trigger money_goals_node after delete on horsegpt.money_goals for each row execute function core.sync_node_trigger();
create trigger money_goal_adds_node after delete on horsegpt.money_goal_adds for each row execute function core.sync_node_trigger();
