-- FarmFund, the loans: payment dates and how much of each payment is interest, written into Money when a payment is made. Also what happens to a barn's papers when a person leaves.
-- Undo: supabase/undo/UNDO_20261227040300_horsegpt_farmfund_loans.sql
create table if not exists horsegpt.fund_loans (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  asset_id uuid references horsegpt.money_assets (id) on delete set null,
  application_id uuid references horsegpt.fund_applications (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  lender text check (char_length(lender) <= 120),
  owed_cents bigint not null check (owed_cents between 0 and 100000000000),
  rate_pct numeric(6,3) not null default 0 check (rate_pct between 0 and 100),
  every text not null default 'month' check (every in ('month', 'quarter', 'half', 'year')),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fund_loans_by_idx on horsegpt.fund_loans (created_by);
create index if not exists fund_loans_barn_idx on horsegpt.fund_loans (barn_id) where barn_id is not null;
create index if not exists fund_loans_asset_idx on horsegpt.fund_loans (asset_id) where asset_id is not null;
create index if not exists fund_loans_application_idx on horsegpt.fund_loans (application_id) where application_id is not null;
comment on table horsegpt.fund_loans is 'A loan the member pays back, with what is still owed today.';

create table if not exists horsegpt.fund_loan_payments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references horsegpt.fund_loans (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  n integer not null check (n between 1 and 2000),
  due_on date not null,
  interest_cents bigint not null check (interest_cents >= 0),
  principal_cents bigint not null check (principal_cents >= 0),
  left_cents bigint not null check (left_cents >= 0),
  paid_on date,
  expense_id uuid references horsegpt.expenses (id) on delete set null,
  unique (loan_id, n)
);
create index if not exists fund_loan_payments_due_idx on horsegpt.fund_loan_payments (loan_id, due_on) where paid_on is null;
create index if not exists fund_loan_payments_by_idx on horsegpt.fund_loan_payments (created_by);
create index if not exists fund_loan_payments_expense_idx on horsegpt.fund_loan_payments (expense_id) where expense_id is not null;
comment on table horsegpt.fund_loan_payments is 'Each payment of a loan: its day, its interest, what it takes off the loan and what is left after it.';

alter table horsegpt.fund_loans enable row level security;
alter table horsegpt.fund_loans force row level security;
alter table horsegpt.fund_loan_payments enable row level security;
alter table horsegpt.fund_loan_payments force row level security;
create policy fund_loans_read on horsegpt.fund_loans for select to authenticated using ((select auth.uid()) is not null and horsegpt.money_can(created_by, barn_id, true));
create policy fund_loan_payments_read on horsegpt.fund_loan_payments for select to authenticated using ((select auth.uid()) is not null and exists (select 1 from horsegpt.fund_loans l where l.id = loan_id and horsegpt.money_can(l.created_by, l.barn_id, true)));
revoke all on horsegpt.fund_loans, horsegpt.fund_loan_payments from public, anon, authenticated;
grant select on horsegpt.fund_loans, horsegpt.fund_loan_payments to authenticated;
grant select, insert, update, delete on horsegpt.fund_loans, horsegpt.fund_loan_payments to service_role;
create trigger fund_loans_touch before update on horsegpt.fund_loans for each row execute function horsegpt.touch_updated_at();

create or replace function horsegpt.fund_every_months(p_every text)
returns integer language sql immutable set search_path = '' as $$ select case p_every when 'month' then 1 when 'quarter' then 3 when 'half' then 6 when 'year' then 12 end $$;

-- The next payment on the calendar. One at a time, so a 30-year loan doesn't fill it.
create or replace function horsegpt.fund_loan_calendar(p_loan uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare l horsegpt.fund_loans%rowtype; v_due date;
begin
  select * into l from horsegpt.fund_loans where id = p_loan;
  if not found then return; end if;
  select min(x.due_on) into v_due from horsegpt.fund_loan_payments x where x.loan_id = l.id and x.paid_on is null;
  perform horsegpt.fund_calendar('fund_loans', l.id, l.created_by, l.barn_id, 'loan_due', 'Loan payment: ' || l.name, v_due, horsegpt.setting_int('farmfund_loan_remind_days'));
end $$;

-- Saves a loan and works out every payment still to come from what is owed today. Payments already made stay as they were.
-- A change says what was owed when its form was opened (owed_was). If a payment was marked or taken back since, it is refused, so an old form can't put a paid amount back.
create or replace function horsegpt.fund_loan_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_id; v_barn uuid := nullif(p ->> 'barn_id', '')::uuid; o horsegpt.fund_loans%rowtype; v_owed bigint := (p ->> 'owed_cents')::bigint; v_left bigint; v_count integer := (p ->> 'payments')::integer; v_first date := (p ->> 'next_on')::date;
  v_every text := coalesce(p ->> 'every', 'month'); v_rate numeric; v_pay numeric; v_typed bigint := (p ->> 'payment_cents')::bigint; v_int bigint; v_prin bigint; v_done integer; v_asset uuid; v_app uuid := nullif(p ->> 'application_id', '')::uuid; i integer;
begin
  if not horsegpt.flag_on('app_farmfund') then raise exception 'HG_OFF: FarmFund is switched off' using errcode = '22023'; end if;
  -- A loan that is paid off keeps its payments; only its words can still change.
  if v_id is not null and v_owed = 0 then
    update horsegpt.fund_loans l set name = btrim(p ->> 'name'), lender = nullif(btrim(p ->> 'lender'), ''), notes = nullif(btrim(p ->> 'notes'), '') where l.id = v_id and l.owed_cents = 0 and horsegpt.money_can(l.created_by, l.barn_id, true);
    if not found then raise exception 'HG_BAD_AMOUNT: type what is still owed' using errcode = '22023'; end if;
    return v_id;
  end if;
  if v_owed is null or v_owed <= 0 then raise exception 'HG_BAD_AMOUNT: type what is still owed' using errcode = '22023'; end if;
  if v_count is null or v_count not between 1 and 600 then raise exception 'HG_BAD_COUNT: payments left can be 1 to 600' using errcode = '22023'; end if;
  if v_first is null then raise exception 'HG_BAD_DATES: pick the day of the next payment' using errcode = '22023'; end if;
  if v_first < current_date - 1830 or v_first > current_date + 3660 then raise exception 'HG_BAD_DATES: check the year of the next payment' using errcode = '22023'; end if;
  if horsegpt.fund_every_months(v_every) is null then raise exception 'HG_BAD_EVERY: pick how often you pay' using errcode = '22023'; end if;
  if v_id is not null then
    select * into o from horsegpt.fund_loans where id = v_id for update;
    if not found or not horsegpt.money_can(o.created_by, o.barn_id, true) then raise exception 'HG_NOT_FOUND: that loan is gone' using errcode = '22023'; end if;
    if (p ->> 'owed_was')::bigint is distinct from o.owed_cents then raise exception 'HG_STALE: what is owed changed since you opened this. Reload the page and try again' using errcode = '22023'; end if;
    v_barn := o.barn_id;
  elsif v_me is null or not horsegpt.money_can(v_me, v_barn, true) then raise exception 'HG_NOT_ALLOWED: needs money access' using errcode = '42501';
  elsif (select count(*) from horsegpt.fund_loans l where l.created_by = v_me) >= horsegpt.setting_int('farmfund_loans_max') then raise exception 'HG_TOO_MANY: remove an old loan first' using errcode = '22023'; end if;
  if v_app is not null and not exists (select 1 from horsegpt.fund_applications a where a.id = v_app and a.barn_id is not distinct from v_barn and horsegpt.money_can(a.created_by, a.barn_id, true)) then raise exception 'HG_NOT_FOUND: that application is gone' using errcode = '22023'; end if;
  v_rate := coalesce((p ->> 'rate_pct')::numeric, 0) / 100 * horsegpt.fund_every_months(v_every) / 12;
  v_pay := case when v_typed is not null then v_typed when v_rate = 0 then ceil(v_owed::numeric / v_count) else round(v_owed * v_rate / (1 - power(1 + v_rate, -v_count))) end;
  if v_count > 1 and v_pay <= round(v_owed * v_rate) then raise exception 'HG_SMALL_PAYMENT: that payment does not cover the interest' using errcode = '22023'; end if;
  -- The debt in Money this loan is: one that is already listed, a new line, or none. Left out, it stays as it was.
  if not p ? 'asset' or (p ->> 'asset' = 'new' and o.asset_id is not null) then v_asset := o.asset_id;
  elsif p ->> 'asset' = 'new' then
    insert into horsegpt.money_assets (created_by, barn_id, side, kind, name, value_cents) values (coalesce(o.created_by, v_me), v_barn, 'owe', 'loan', btrim(p ->> 'name'), v_owed) returning id into v_asset;
  elsif nullif(p ->> 'asset', '') is not null then
    select a.id into v_asset from horsegpt.money_assets a where a.id = (p ->> 'asset')::uuid and a.side = 'owe' and a.barn_id is not distinct from v_barn and horsegpt.money_can(a.created_by, a.barn_id, true);
    if v_asset is null then raise exception 'HG_NOT_FOUND: that debt is not in these books' using errcode = '22023'; end if;
    if exists (select 1 from horsegpt.fund_loans x where x.asset_id = v_asset and x.id is distinct from v_id) then raise exception 'HG_TAKEN: another loan already uses that debt' using errcode = '22023'; end if;
  end if;
  if v_id is null then
    insert into horsegpt.fund_loans (created_by, barn_id, name, owed_cents) values (v_me, v_barn, btrim(p ->> 'name'), v_owed) returning id into v_id;
  end if;
  update horsegpt.fund_loans set name = btrim(p ->> 'name'), lender = nullif(btrim(p ->> 'lender'), ''), owed_cents = v_owed, rate_pct = coalesce((p ->> 'rate_pct')::numeric, 0), every = v_every, notes = nullif(btrim(p ->> 'notes'), ''), asset_id = v_asset, application_id = v_app where id = v_id returning * into o;
  delete from horsegpt.fund_loan_payments x where x.loan_id = v_id and x.paid_on is null;
  select coalesce(max(x.n), 0) into v_done from horsegpt.fund_loan_payments x where x.loan_id = v_id;
  if v_done + v_count > 2000 then raise exception 'HG_BAD_COUNT: that is too many payments' using errcode = '22023'; end if;
  v_left := v_owed;
  for i in 1 .. v_count loop
    exit when v_left <= 0;
    v_int := round(v_left * v_rate);
    v_prin := case when i = v_count then v_left else least(v_left, greatest(v_pay::bigint - v_int, 0)) end;
    v_left := v_left - v_prin;
    insert into horsegpt.fund_loan_payments (loan_id, created_by, n, due_on, interest_cents, principal_cents, left_cents)
    values (v_id, o.created_by, v_done + i, (v_first + make_interval(months => (i - 1) * horsegpt.fund_every_months(v_every)))::date, v_int, v_prin, v_left);
  end loop;
  if v_asset is not null then
    update horsegpt.money_assets set value_cents = v_owed, rate_pct = round(o.rate_pct, 2), payment_cents = case when v_every = 'month' then (select x.interest_cents + x.principal_cents from horsegpt.fund_loan_payments x where x.loan_id = v_id and x.n = v_done + 1) end where id = v_asset;
  end if;
  perform horsegpt.fund_loan_calendar(v_id);
  return v_id;
end $$;

-- A payment is made: the interest goes in Money as a cost, the rest comes off what is owed. Payments go in order. Safe to press twice.
create or replace function horsegpt.fund_loan_pay(p_payment uuid, p_paid_on date default current_date, p_paid_how text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare l horsegpt.fund_loans%rowtype; x horsegpt.fund_loan_payments%rowtype; v_day date := coalesce(p_paid_on, current_date); v_exp uuid;
begin
  if not horsegpt.flag_on('app_farmfund') then raise exception 'HG_OFF: FarmFund is switched off' using errcode = '22023'; end if;
  select y.* into l from horsegpt.fund_loans y where y.id = (select z.loan_id from horsegpt.fund_loan_payments z where z.id = p_payment) for update;
  if not found or not horsegpt.money_can(l.created_by, l.barn_id, true) then raise exception 'HG_NOT_FOUND: that payment is gone' using errcode = '22023'; end if;
  select * into x from horsegpt.fund_loan_payments where id = p_payment;
  if x.id is null then raise exception 'HG_NOT_FOUND: that payment is gone' using errcode = '22023'; end if;
  if x.paid_on is not null then return; end if;
  if exists (select 1 from horsegpt.fund_loan_payments y where y.loan_id = l.id and y.paid_on is null and y.n < x.n) then raise exception 'HG_EARLIER_FIRST: mark the earlier payment first' using errcode = '22023'; end if;
  if v_day > current_date + 1 then raise exception 'HG_BAD_DATES: that day has not come yet' using errcode = '22023'; end if;
  if horsegpt.money_locked(l.created_by, l.barn_id, v_day) then raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023'; end if;
  if x.interest_cents > 0 then
    insert into horsegpt.expenses (created_by, barn_id, kind, category_id, amount_cents, spent_on, vendor, notes, paid_how, source_table, source_id)
    values (coalesce(horsegpt.money_keeper(l.created_by, l.barn_id), l.created_by), l.barn_id, 'other', (select c.id from horsegpt.barnledger_categories c where c.category_key = 'loan_interest' and c.owner_id is null and c.barn_id is null and c.active limit 1),
            x.interest_cents, v_day, coalesce(l.lender, l.name), left('Interest on ' || l.name, 1000), p_paid_how, 'fund_loan_payments', x.id) returning id into v_exp;
  end if;
  update horsegpt.fund_loan_payments set paid_on = v_day, expense_id = v_exp where id = x.id;
  update horsegpt.fund_loans set owed_cents = x.left_cents where id = l.id;
  update horsegpt.money_assets set value_cents = x.left_cents where id = l.asset_id;
  update horsegpt.calendar_events set status = 'done', done_at = now(), done_by = (select auth.uid()) where source_table = 'fund_loans' and source_id = l.id and status = 'open';
  perform horsegpt.fund_loan_calendar(l.id);
end $$;

-- Takes back the last payment marked: its cost in Money goes and the loan is owed again.
create or replace function horsegpt.fund_loan_unpay(p_payment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare l horsegpt.fund_loans%rowtype; x horsegpt.fund_loan_payments%rowtype;
begin
  select y.* into l from horsegpt.fund_loans y where y.id = (select z.loan_id from horsegpt.fund_loan_payments z where z.id = p_payment) for update;
  if not found or not horsegpt.money_can(l.created_by, l.barn_id, true) then raise exception 'HG_NOT_FOUND: that payment is gone' using errcode = '22023'; end if;
  select * into x from horsegpt.fund_loan_payments where id = p_payment;
  if x.paid_on is null then return; end if;
  if exists (select 1 from horsegpt.fund_loan_payments y where y.loan_id = l.id and y.paid_on is not null and y.n > x.n) then raise exception 'HG_LATER_DONE: take back the later payment first' using errcode = '22023'; end if;
  if x.expense_id is not null and horsegpt.money_locked(l.created_by, l.barn_id, x.paid_on) then raise exception 'HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first' using errcode = '22023'; end if;
  if l.owed_cents <> x.left_cents then raise exception 'HG_CHANGED: the loan was changed after this payment, so it can not be taken back. Change the loan instead' using errcode = '22023'; end if;
  delete from horsegpt.expenses where id = x.expense_id;
  update horsegpt.fund_loan_payments set paid_on = null, expense_id = null where id = x.id;
  update horsegpt.fund_loans set owed_cents = x.left_cents + x.principal_cents where id = l.id;
  update horsegpt.money_assets set value_cents = x.left_cents + x.principal_cents where id = l.asset_id;
  perform horsegpt.fund_loan_calendar(l.id);
end $$;

create or replace function horsegpt.fund_loan_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.fund_loans l where l.id = p_id and horsegpt.money_can(l.created_by, l.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that loan is gone' using errcode = '22023'; end if;
  delete from horsegpt.calendar_events where source_table = 'fund_loans' and source_id = p_id and status = 'open';
end $$;

-- ---------- When a person leaves a barn ----------
-- Someone who loses money access stops being reminded of the barn's FarmFund dates; the barn's owner is reminded instead.
create or replace function horsegpt.fund_barn_reminders()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null or horsegpt._barn_access(new.user_id, new.barn_id, 'money') then return null; end if;
  update horsegpt.care_notifications n set status = 'cancelled' from horsegpt.calendar_events e
   where n.event_id = e.id and n.user_id = new.user_id and n.status in ('pending', 'due') and e.barn_id = new.barn_id and e.source_table in ('fund_applications', 'fund_losses', 'fund_loans');
  with gone as (
    delete from horsegpt.event_reminders r using horsegpt.calendar_events e
     where e.id = r.event_id and r.user_id = new.user_id and e.barn_id = new.barn_id and e.source_table in ('fund_applications', 'fund_losses', 'fund_loans') and e.status = 'open'
    returning r.event_id, r.minutes_before, r.channel)
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel)
  select g.event_id, p.owner_id, g.minutes_before, g.channel from gone g join horsegpt.profiles p on p.id = new.barn_id on conflict do nothing;
  return null;
end $$;
create trigger barn_members_fund_reminders after update of removed_at, role, can_see_money, acts_for_owner on horsegpt.barn_members for each row execute function horsegpt.fund_barn_reminders();

-- A member's account is deleted: a barn's applications, losses and loans stay with the barn, now under its owner. The member's own go with them, and so does a barn's when its owner's account is already gone in the same step.
create or replace function horsegpt.fund_barn_handover()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.fund_applications x set created_by = u.id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where p.id = x.barn_id and x.created_by = old.id and u.id <> old.id;
  update horsegpt.fund_losses x set created_by = u.id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where p.id = x.barn_id and x.created_by = old.id and u.id <> old.id;
  update horsegpt.fund_loans x set created_by = u.id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where p.id = x.barn_id and x.created_by = old.id and u.id <> old.id;
  update horsegpt.fund_application_items x set created_by = a.created_by from horsegpt.fund_applications a where a.id = x.application_id and x.created_by = old.id and a.created_by <> old.id;
  update horsegpt.fund_loss_photos x set created_by = l.created_by from horsegpt.fund_losses l where l.id = x.loss_id and x.created_by = old.id and l.created_by <> old.id;
  update horsegpt.fund_loan_payments x set created_by = l.created_by from horsegpt.fund_loans l where l.id = x.loan_id and x.created_by = old.id and l.created_by <> old.id;
  -- Their open dates are set again under the owner.
  perform horsegpt.fund_calendar('fund_applications', a.id, a.created_by, a.barn_id, 'fund_due', 'Last day: ' || a.name, a.due_on, horsegpt.setting_int('farmfund_remind_days'))
     from horsegpt.fund_applications a join horsegpt.calendar_events e on e.source_table = 'fund_applications' and e.source_id = a.id and e.status = 'open' where e.created_by = old.id and a.created_by <> old.id;
  perform horsegpt.fund_calendar('fund_losses', l.id, l.created_by, l.barn_id, 'fund_loss_due', 'Last day to report a loss: ' || coalesce(f.name, ''), horsegpt.fund_loss_due(l.program_id, l.happened_on), horsegpt.setting_int('farmfund_remind_days'))
     from horsegpt.fund_losses l join horsegpt.calendar_events e on e.source_table = 'fund_losses' and e.source_id = l.id and e.status = 'open' left join horsegpt.fund_programs f on f.id = l.program_id where e.created_by = old.id and l.created_by <> old.id;
  perform horsegpt.fund_loan_calendar(l.id)
     from horsegpt.fund_loans l join horsegpt.calendar_events e on e.source_table = 'fund_loans' and e.source_id = l.id and e.status = 'open' where e.created_by = old.id and l.created_by <> old.id;
  return old;
end $$;
create trigger horsegpt_fund_handover before delete on auth.users for each row execute function horsegpt.fund_barn_handover();

revoke all on function horsegpt.fund_every_months(text), horsegpt.fund_loan_calendar(uuid), horsegpt.fund_loan_save(uuid, jsonb), horsegpt.fund_loan_pay(uuid, date, text), horsegpt.fund_loan_unpay(uuid), horsegpt.fund_loan_drop(uuid), horsegpt.fund_barn_reminders(), horsegpt.fund_barn_handover() from public, anon, authenticated;
grant execute on function horsegpt.fund_loan_save(uuid, jsonb), horsegpt.fund_loan_pay(uuid, date, text), horsegpt.fund_loan_unpay(uuid), horsegpt.fund_loan_drop(uuid) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('fund_loans', 'id', '{id}', 'financial_ledger_entry', 'fund_loan', null, null, 'created_by', 'belongs_to', true, true, 'A loan being paid back, made a node when first looked up'),
  ('fund_loan_payments', 'id', '{id}', 'financial_ledger_entry', 'fund_loan_payment', null, null, 'created_by', 'belongs_to', true, true, 'One payment of a loan, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger fund_loans_node after delete on horsegpt.fund_loans for each row execute function core.sync_node_trigger();
create trigger fund_loan_payments_node after delete on horsegpt.fund_loan_payments for each row execute function core.sync_node_trigger();
