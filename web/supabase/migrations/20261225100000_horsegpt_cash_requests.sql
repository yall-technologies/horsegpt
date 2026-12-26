-- Yalls Cash: ask a member for money, or split a bill between several. No money moves here. Additive.
-- A request ends when it is paid, turned down, called off, marked paid another way, or its days run out.
-- Who may ask whom follows the rule for private messages (blocks, and the parent rule for riders under 18).
-- Undo: web/supabase/undo/UNDO_20261225100000_horsegpt_cash_requests.sql

create table if not exists horsegpt.cash_splits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  total_cents integer not null check (total_cents > 0),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_cash_splits_owner on horsegpt.cash_splits (owner_id, created_at desc);

create table if not exists horsegpt.cash_requests (
  id uuid primary key default gen_random_uuid(),
  split_id uuid references horsegpt.cash_splits(id),
  asker_id uuid not null,
  payer_id uuid not null,
  amount_cents integer not null check (amount_cents > 0),
  note text,
  status text not null default 'open' check (status in ('open', 'paying', 'paid', 'paid_other_way', 'declined', 'cancelled')),
  transfer_id uuid references horsegpt.cash_transfers(id),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  answered_at timestamptz,
  reminded_at timestamptz,
  check (asker_id <> payer_id),
  unique (asker_id, idempotency_key, payer_id)
);
create index if not exists idx_cash_requests_asker on horsegpt.cash_requests (asker_id, created_at desc);
create index if not exists idx_cash_requests_payer on horsegpt.cash_requests (payer_id, created_at desc);
create index if not exists idx_cash_requests_split on horsegpt.cash_requests (split_id) where split_id is not null;
create index if not exists idx_cash_requests_transfer on horsegpt.cash_requests (transfer_id) where transfer_id is not null;
comment on column horsegpt.cash_requests.status is 'open waits for an answer; paying has a send on its way; the rest are finished. An open one past expires_at has run out.';

alter table horsegpt.cash_splits enable row level security;
alter table horsegpt.cash_splits force row level security;
alter table horsegpt.cash_requests enable row level security;
alter table horsegpt.cash_requests force row level security;
create policy cash_splits_own on horsegpt.cash_splits for select to authenticated
  using (owner_id = (select auth.uid()));
create policy cash_requests_party on horsegpt.cash_requests for select to authenticated
  using ((select auth.uid()) in (asker_id, payer_id));
revoke all on horsegpt.cash_splits, horsegpt.cash_requests from public, anon, authenticated;
grant select on horsegpt.cash_splits, horsegpt.cash_requests to authenticated;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('cash_request_max_cents', '100000'::jsonb, false, true, 'The most one member can ask one other member for, in cents (100000 = $1,000).', 'integer', 100, 10000000, null, false, 'Largest money request', 'Yalls Cash', 'cents'),
  ('cash_requests_a_day', '20'::jsonb, false, true, 'How many people one member can ask for money in 24 hours. Each person in a split counts.', 'integer', 1, 500, null, false, 'Money requests a day', 'Yalls Cash', 'requests'),
  ('cash_split_people', '20'::jsonb, false, true, 'The most other people one bill can be split with.', 'integer', 1, 100, null, false, 'People in a split', 'Yalls Cash', 'people'),
  ('cash_request_days', '30'::jsonb, false, true, 'How many days a money request stays open. A change counts for new requests.', 'integer', 1, 365, null, false, 'A request stays open', 'Yalls Cash', 'days'),
  ('cash_remind_hours', '24'::jsonb, false, true, 'How long a member waits before reminding someone about a request, and between reminders.', 'integer', 1, 720, null, false, 'Wait between reminders', 'Yalls Cash', 'hours'),
  ('cash_note_letters', '140'::jsonb, false, true, 'The longest note on a request or a payment.', 'integer', 20, 500, null, false, 'Longest note', 'Yalls Cash', 'letters')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key in ('cash_request_max_cents', 'cash_requests_a_day', 'cash_split_people', 'cash_request_days', 'cash_remind_hours', 'cash_note_letters')
on conflict (key) do nothing;

create or replace function horsegpt.cash_dollars(p_cents bigint)
returns text language sql immutable set search_path = '' as $$
  select '$' || btrim(to_char(p_cents / 100.0, 'FM999,999,999,990.00'));
$$;
revoke all on function horsegpt.cash_dollars(bigint) from public, anon, authenticated;

-- Stops everything in the wallet when the app's switch is off, and says who is asking.
create or replace function horsegpt.cash_caller()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'app_yalls_cash_wallet'), false) then
    raise exception 'HG_CASH_OFF: the wallet is switched off' using errcode = '42501';
  end if;
  return (select auth.uid());
end $$;
revoke all on function horsegpt.cash_caller() from public, anon, authenticated;

create or replace function horsegpt.cash_note(p_note text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if char_length(v_note) > horsegpt.setting_int('cash_note_letters') then
    raise exception 'HG_NOTE_LONG: %', horsegpt.setting_int('cash_note_letters') using errcode = '22023';
  end if;
  return v_note;
end $$;
revoke all on function horsegpt.cash_note(text) from public, anon, authenticated;

-- p_people: [{"handle": "danar", "cents": 2500}, ...]. p_total: the whole bill when it is a split, else null.
create or replace function horsegpt.cash_ask(p_people jsonb, p_total integer, p_note text, p_key text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := horsegpt.cash_caller();
  v_note text := horsegpt.cash_note(p_note);
  v_key text := btrim(coalesce(p_key, ''));
  v_count integer;
  v_day integer;
  v_sum bigint := 0;
  v_split uuid;
  v_payer uuid;
  v_cents integer;
  v_why text;
  v_id uuid;
  r record;
begin
  if char_length(v_key) not between 8 and 100 then raise exception 'HG_IDEMPOTENCY_REQUIRED' using errcode = '22023'; end if;
  if jsonb_typeof(p_people) is distinct from 'array' then raise exception 'HG_NO_PEOPLE' using errcode = '22023'; end if;
  -- One at a time for each asker, so two taps can't get past the day's limit or ask twice.
  perform pg_advisory_xact_lock(hashtextextended('cash_ask:' || v_me::text, 0));
  select count(*) into v_count from horsegpt.cash_requests q where q.asker_id = v_me and q.idempotency_key = v_key;
  if v_count > 0 then return v_count; end if;

  v_count := jsonb_array_length(p_people);
  if v_count < 1 then raise exception 'HG_NO_PEOPLE' using errcode = '22023'; end if;
  if v_count > horsegpt.setting_int('cash_split_people') then
    raise exception 'HG_TOO_MANY_PEOPLE: %', horsegpt.setting_int('cash_split_people') using errcode = '22023';
  end if;
  select count(*) into v_day from horsegpt.cash_requests q where q.asker_id = v_me and q.created_at > now() - interval '1 day';
  if v_day + v_count > horsegpt.setting_int('cash_requests_a_day') then
    raise exception 'HG_RATE_LIMIT: %', horsegpt.setting_int('cash_requests_a_day') using errcode = '54000';
  end if;

  if p_total is not null then
    insert into horsegpt.cash_splits (owner_id, total_cents, note) values (v_me, p_total, v_note) returning id into v_split;
  end if;
  for r in select e.value ->> 'handle' as handle, e.value ->> 'cents' as cents from jsonb_array_elements(p_people) e loop
    if coalesce(r.cents, '') !~ '^[0-9]{1,9}$' then raise exception 'HG_BAD_AMOUNT' using errcode = '22023'; end if;
    v_cents := r.cents::integer;
    if v_cents < 1 then raise exception 'HG_BAD_AMOUNT' using errcode = '22023'; end if;
    if v_cents > horsegpt.setting_int('cash_request_max_cents') then
      raise exception 'HG_TOO_MUCH: %', horsegpt.cash_dollars(horsegpt.setting_int('cash_request_max_cents')) using errcode = '22023';
    end if;
    v_payer := horsegpt.member_by_handle(r.handle);
    if v_payer is null then raise exception 'HG_NO_MEMBER: %', left(r.handle, 60) using errcode = '22023'; end if;
    v_why := horsegpt.dm_can_message(v_payer);
    if v_why = 'self' then raise exception 'HG_SELF' using errcode = '22023'; end if;
    if v_why = 'youth_rule' then raise exception 'HG_YOUTH_RULE: %', left(r.handle, 60) using errcode = '42501'; end if;
    if v_why <> 'ok' then raise exception 'HG_NO_MEMBER: %', left(r.handle, 60) using errcode = '22023'; end if;
    v_sum := v_sum + v_cents;
    insert into horsegpt.cash_requests (split_id, asker_id, payer_id, amount_cents, note, idempotency_key, expires_at)
    values (v_split, v_me, v_payer, v_cents, v_note, v_key, now() + make_interval(days => horsegpt.setting_int('cash_request_days')))
    on conflict (asker_id, idempotency_key, payer_id) do nothing returning id into v_id;
    if v_id is null then raise exception 'HG_SAME_PERSON: %', left(r.handle, 60) using errcode = '22023'; end if;
    perform horsegpt.notify(v_payer, 'messages', 'cash_request', horsegpt.display_name(v_me) || ' asked you for ' || horsegpt.cash_dollars(v_cents),
                            v_note, '/wallet', v_me, 'cash_request', v_id);
  end loop;
  if v_split is not null and v_sum > p_total then raise exception 'HG_SPLIT_OVER' using errcode = '22023'; end if;
  return v_count;
end $$;
revoke all on function horsegpt.cash_ask(jsonb, integer, text, text) from public, anon;
grant execute on function horsegpt.cash_ask(jsonb, integer, text, text) to authenticated;

-- The person asked can turn it down. The person asking can remind, call it off, or say it was paid another way (cash, check).
create or replace function horsegpt.cash_request_answer(p_request uuid, p_answer text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := horsegpt.cash_caller();
  q horsegpt.cash_requests%rowtype;
  v_what text;
begin
  select * into q from horsegpt.cash_requests where id = p_request and v_me in (asker_id, payer_id) for update;
  if q.id is null then raise exception 'HG_NOT_FOUND: request' using errcode = '22023'; end if;
  if (p_answer = 'declined') is distinct from (v_me = q.payer_id)
     or p_answer not in ('declined', 'cancelled', 'paid_other_way', 'remind') then
    raise exception 'HG_NOT_ALLOWED: that answer is the other person''s to give' using errcode = '42501';
  end if;
  if q.status = p_answer then return q.status; end if;
  if q.status <> 'open' then raise exception 'HG_ALREADY_ANSWERED: %', q.status using errcode = '22023'; end if;
  v_what := horsegpt.cash_dollars(q.amount_cents) || coalesce(' for ' || q.note, '');
  if p_answer = 'remind' then
    if q.expires_at <= now() then raise exception 'HG_RAN_OUT' using errcode = '22023'; end if;
    if horsegpt.dm_can_message(q.payer_id) <> 'ok' then raise exception 'HG_NO_MEMBER' using errcode = '42501'; end if;
    if coalesce(q.reminded_at, q.created_at) > now() - make_interval(hours => horsegpt.setting_int('cash_remind_hours')) then
      raise exception 'HG_REMIND_WAIT: %', horsegpt.setting_int('cash_remind_hours') using errcode = '54000';
    end if;
    update horsegpt.cash_requests set reminded_at = now() where id = q.id;
    perform horsegpt.notify(q.payer_id, 'messages', 'cash_reminder', horsegpt.display_name(v_me) || ' is still waiting for ' || horsegpt.cash_dollars(q.amount_cents),
                            q.note, '/wallet', v_me, 'cash_request', q.id);
    return 'open';
  end if;
  update horsegpt.cash_requests set status = p_answer, answered_at = now() where id = q.id;
  if p_answer = 'declined' then
    perform horsegpt.notify(q.asker_id, 'messages', 'cash_declined', horsegpt.display_name(v_me) || ' said no to ' || v_what, null, '/wallet', v_me, 'cash_request', q.id);
  elsif p_answer = 'paid_other_way' then
    perform horsegpt.notify(q.payer_id, 'messages', 'cash_settled', horsegpt.display_name(v_me) || ' marked ' || v_what || ' as paid', null, '/wallet', v_me, 'cash_request', q.id);
  else
    perform horsegpt.notify(q.payer_id, 'messages', 'cash_cancelled', horsegpt.display_name(v_me) || ' no longer needs ' || v_what, null, '/wallet', v_me, 'cash_request', q.id);
  end if;
  return p_answer;
end $$;
revoke all on function horsegpt.cash_request_answer(uuid, text) from public, anon;
grant execute on function horsegpt.cash_request_answer(uuid, text) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('cash_splits', 'id', '{id}', 'financial_ledger_entry', 'cash_split', null, null, 'owner_id', 'owned_by', true, false, 'Bills members split in Yalls Cash'),
  ('cash_requests', 'id', '{id}', 'financial_ledger_entry', 'cash_request', null, null, 'asker_id', 'belongs_to', true, false, 'Money members asked each other for')
on conflict (home_table) do nothing;
create trigger cash_splits_node after insert or delete or update of owner_id on horsegpt.cash_splits
  for each row execute function core.sync_node_trigger();
create trigger cash_requests_node after insert or delete or update of asker_id, payer_id, split_id on horsegpt.cash_requests
  for each row execute function core.sync_node_trigger();
