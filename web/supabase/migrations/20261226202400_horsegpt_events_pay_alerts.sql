-- Paying the office by card (test cards only until payments are approved), saved searches with filters, and the notices the timed job sends.
-- Both start switched off. Undo: supabase/undo/UNDO_20261226202400_horsegpt_events_pay_alerts.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('event_pay_parts_max', '3'::jsonb, false, false, 'In how many payments a member can split what they owe one event.', 'integer', 1, 12, null, false, 'Payments per event', 'Events and entries', 'payments')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'events-entries', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'event_pay_parts_max'
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('event_card_pay', false, true, 'Shows a card button for what a member owes an event. Test cards only: a real card payment is refused.')
on conflict (key) do nothing;

create table if not exists horsegpt.event_payments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  payer_id uuid references auth.users (id) on delete set null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  stripe_session_id text not null unique check (stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$'),
  payment_intent text,
  status text not null default 'paid' check (status in ('paid', 'refunded')),
  paid_at timestamptz not null default now(),
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists event_payments_payer_idx on horsegpt.event_payments (payer_id, paid_at desc);
create index if not exists event_payments_event_idx on horsegpt.event_payments (event_id, paid_at desc);
create index if not exists event_payments_intent_idx on horsegpt.event_payments (payment_intent) where payment_intent is not null;
alter table horsegpt.event_payments enable row level security;
alter table horsegpt.event_payments force row level security;
create policy event_payments_read on horsegpt.event_payments for select to authenticated using (payer_id = (select auth.uid()) or horsegpt.can_run_event(event_id));
comment on table horsegpt.event_payments is 'Card payments of what a member owes an event. The table refuses anything but a test card.';

create table if not exists horsegpt.event_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id uuid references horsegpt.events (id) on delete cascade,
  kind text not null check (kind in ('open', 'closing', 'last_call', 'producer', 'match', 'week')),
  about text not null check (char_length(about) <= 120),
  created_at timestamptz not null default now(),
  unique (user_id, kind, about)
);
create index if not exists event_notices_event_idx on horsegpt.event_notices (event_id) where event_id is not null;
alter table horsegpt.event_notices enable row level security;
alter table horsegpt.event_notices force row level security;
create policy event_notices_mine on horsegpt.event_notices for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.event_notices is 'Which event notices went to whom, so nobody is told the same thing twice.';

alter table horsegpt.saved_alerts
  add column if not exists filters jsonb check (filters is null or (jsonb_typeof(filters) = 'object' and pg_column_size(filters) <= 4000)),
  add column if not exists weekly boolean not null default false;

revoke all on horsegpt.event_payments, horsegpt.event_notices from public, anon, authenticated;
grant select on horsegpt.event_payments, horsegpt.event_notices to authenticated;
grant select, insert, update, delete on horsegpt.event_payments, horsegpt.event_notices to service_role;

-- ---------- Paying ----------
-- Who settled an entry: the card, or the office taking cash or a check. It stays known after check-in, so nobody is asked twice.
alter table horsegpt.entries add column if not exists paid_how text check (paid_how in ('card', 'office'));
update horsegpt.entries set paid_how = 'office' where status = 'paid' and paid_how is null;
create or replace function horsegpt.entry_paid_how()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status is distinct from 'paid') then
    new.paid_how := case when current_setting('horsegpt.event_intake', true) = 'on' then 'card' else 'office' end;
  elsif new.status in ('pending', 'entered') then new.paid_how := null; end if;
  return new;
end $$;
create trigger entries_paid_how before insert or update of status on horsegpt.entries for each row execute function horsegpt.entry_paid_how();
create or replace function horsegpt.event_owed_by(p_event uuid, p_user uuid)
returns table (total_cents bigint, paid_cents bigint, payments integer) language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(n.fee_cents) from horsegpt.entries n where n.event_id = p_event and n.entrant_id = p_user and n.status not in ('scratched', 'cancelled')), 0)::bigint
       + coalesce((select sum(x.qty * x.price_cents) from horsegpt.entry_extras x where x.event_id = p_event and x.entrant_id = p_user), 0)::bigint
       + coalesce((select sum(b.qty * x.price_cents * case when x.per_night then greatest(1, b.depart_on - b.arrive_on) else 1 end)
                     from horsegpt.stall_bookings b join horsegpt.event_extras x on x.id = b.event_extra_id where b.event_id = p_event and b.owner_id = p_user and b.status <> 'cancelled'), 0)::bigint,
         coalesce((select sum(p.amount_cents) from horsegpt.event_payments p where p.event_id = p_event and p.payer_id = p_user and p.status = 'paid'), 0)::bigint
       + coalesce((select sum(n.fee_cents) from horsegpt.entries n where n.event_id = p_event and n.entrant_id = p_user and n.paid_how = 'office' and n.status not in ('scratched', 'cancelled')), 0)::bigint,
         (select count(*)::int from horsegpt.event_payments p where p.event_id = p_event and p.payer_id = p_user and p.status = 'paid');
$$;

create or replace function horsegpt.my_event_owed(p_event uuid)
returns table (total_cents bigint, paid_cents bigint, payments integer) language sql stable security definer set search_path = '' as $$
  select o.total_cents, o.paid_cents, o.payments from horsegpt.event_owed_by(p_event, (select auth.uid())) o where horsegpt.can_view_event(p_event);
$$;

-- Saved once per checkout. When everything is paid, the entries show as paid.
create or replace function horsegpt.record_event_payment(p_session text, p_event uuid, p_payer uuid, p_amount_cents integer, p_currency text, p_payment_intent text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  insert into horsegpt.event_payments (event_id, payer_id, amount_cents, currency, stripe_session_id, payment_intent)
  values (p_event, p_payer, p_amount_cents, lower(p_currency), p_session, p_payment_intent) on conflict (stripe_session_id) do nothing;
  if not found then return false; end if;
  select * into o from horsegpt.event_owed_by(p_event, p_payer);
  if o.paid_cents >= o.total_cents then
    -- only the office may mark entries paid; the payment stands in for it here
    perform set_config('horsegpt.event_intake', 'on', true);
    update horsegpt.entries n set status = 'paid' where n.event_id = p_event and n.entrant_id = p_payer and n.status in ('pending', 'entered');
    perform set_config('horsegpt.event_intake', 'off', true);
  end if;
  return true;
end $$;

create or replace function horsegpt.refund_event_payment(p_payment_intent text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; r record; o record;
begin
  for r in update horsegpt.event_payments p set status = 'refunded', refunded_at = now() where p.payment_intent = p_payment_intent and p.status = 'paid' returning p.event_id, p.payer_id loop
    v_n := v_n + 1;
    select * into o from horsegpt.event_owed_by(r.event_id, r.payer_id);
    if o.paid_cents < o.total_cents then
      perform set_config('horsegpt.event_intake', 'on', true);
      update horsegpt.entries n set status = 'entered' where n.event_id = r.event_id and n.entrant_id = r.payer_id and n.status = 'paid' and n.paid_how = 'card';
      perform set_config('horsegpt.event_intake', 'off', true);
    end if;
  end loop;
  return v_n;
end $$;

-- ---------- Saved searches ----------
-- Is this a search the finder could have made? Only its own filters, each of the right type, so the timed job can always read it.
create or replace function horsegpt.event_search_ok(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb; t text; n numeric;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return false; end if;
  for k, v in select x.key, x.value from jsonb_each(p) x loop
    t := jsonb_typeof(v);
    if k in ('states', 'kinds', 'disciplines') then
      if t <> 'array' then return false; end if;
      if jsonb_array_length(v) > 200 or exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) <> 'string' or char_length(x #>> '{}') > 80) then return false; end if;
    elsif k in ('q', 'who', 'sort') then
      if t <> 'string' or char_length(v #>> '{}') > 80 then return false; end if;
    elsif k in ('from', 'to') then
      if t <> 'string' or (v #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
      perform (v #>> '{}')::date;
    elsif k in ('lat', 'lng', 'miles', 'added') then
      if t <> 'number' then return false; end if;
      n := (v #>> '{}')::numeric;
      if (k = 'lat' and abs(n) > 90) or (k = 'lng' and abs(n) > 180) or (k = 'miles' and (n <= 0 or n > 25000))
         or (k = 'added' and (n < 0 or n > 1000000000 or n <> trunc(n))) then return false; end if;
    elsif k = 'open' then
      if t <> 'boolean' then return false; end if;
    else return false;
    end if;
  end loop;
  return true;
exception when data_exception then return false;
end $$;

create or replace function horsegpt.event_search_save(p_name text, p_filters jsonb, p_weekly boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 120 or not horsegpt.event_search_ok(p_filters) then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  update horsegpt.saved_alerts a set filters = p_filters, weekly = p_weekly, paused = false where a.owner_id = v_me and a.target_kind = 'event' and a.filters is not null and lower(a.query) = lower(btrim(p_name)) returning a.id into v_id;
  if v_id is null then
    insert into horsegpt.saved_alerts (owner_id, query, target_kind, filters, weekly, last_checked_at) values (v_me, btrim(p_name), 'event', p_filters, p_weekly, now()) returning id into v_id;
  end if;
  return v_id;
end $$;

-- Does this event fit a saved search? The same filters the finder has.
create or replace function horsegpt.event_fits(e horsegpt.events, w jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select (coalesce(w ->> 'q', '') = '' or position(horsegpt.event_name_key(w ->> 'q') in horsegpt.event_name_key(e.name || ' ' || coalesce(e.venue, '') || ' ' || coalesce(e.city, '') || ' ' || coalesce(e.producer_name, ''))) > 0)
     and (jsonb_array_length(coalesce(w -> 'states', '[]')) = 0 or w -> 'states' ? e.state)
     and (jsonb_array_length(coalesce(w -> 'kinds', '[]')) = 0 or w -> 'kinds' ? e.kind)
     and (jsonb_array_length(coalesce(w -> 'disciplines', '[]')) = 0 or exists (select 1 from jsonb_array_elements_text(w -> 'disciplines') d where lower(d) in (select lower(x) from unnest(e.disciplines) x)))
     and (nullif(w ->> 'from', '') is null or coalesce(e.ends_on, e.starts_on) >= (w ->> 'from')::date) and (nullif(w ->> 'to', '') is null or e.starts_on <= (w ->> 'to')::date)
     and e.added_money_cents >= coalesce(nullif(w ->> 'added', '')::bigint, 0) * 100
     and (nullif(w ->> 'miles', '') is null or nullif(w ->> 'lat', '') is null or nullif(w ->> 'lng', '') is null
          or (e.lat is not null and e.lng is not null and horsegpt.event_miles((w ->> 'lat')::numeric, (w ->> 'lng')::numeric, e.lat, e.lng) <= (w ->> 'miles')::numeric));
$$;

-- ---------- Notices ----------
create or replace function horsegpt.event_tell(p_user uuid, p_kind text, p_about text, p_event uuid, p_title text, p_body text, p_link text)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.event_notices (user_id, event_id, kind, about) values (p_user, p_event, p_kind, p_about) on conflict (user_id, kind, about) do nothing;
  if not found then return 0; end if;
  perform horsegpt.notify(p_user, 'reminders', 'event_' || p_kind, p_title, p_body, p_link, null, 'event', p_event);
  return 1;
end $$;

-- One pass of the timed job: offers that ran out, entries opening, closing soon, last call, followed producers, new matches and the weekly list.
create or replace function horsegpt.event_notices_run()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; v_max integer := horsegpt.setting_int('event_alerts_batch'); r record; v_hits integer; v_week text := to_char(now(), 'IYYY-IW');
begin
  for r in select distinct w.class_id from horsegpt.event_waitlist w where w.status = 'offered' and w.offered_until <= now() loop perform horsegpt.class_offer_next(r.class_id); end loop;
  if not horsegpt.flag_on('event_alerts') then return 0; end if;
  for r in
    with fans as (
      select w.owner_id uid, w.event_id from horsegpt.watches w where w.event_id is not null and 'entries_close' = any (w.alert_kinds)
      union select v.user_id, v.event_id from horsegpt.event_saves v
      union select g.user_id, g.event_id from horsegpt.event_rsvps g where g.status <> 'not_going')
    select f.uid, e.id, e.name, e.slug, e.entries_close_at, k.kind,
           exists (select 1 from horsegpt.entries n where n.event_id = e.id and n.entrant_id = f.uid and n.status not in ('scratched', 'cancelled')) entered
      from fans f join horsegpt.events e on e.id = f.event_id and e.status in ('published', 'live') and e.hidden_at is null
      cross join lateral (
        select 'open' kind where e.entries_open_at between now() - interval '2 days' and now() and (e.entries_close_at is null or e.entries_close_at > now())
        union all select case when e.entries_close_at <= now() + make_interval(hours => horsegpt.setting_int('events_last_call_hours')) then 'last_call' else 'closing' end
          where e.entries_close_at > now() and e.entries_close_at <= now() + make_interval(hours => horsegpt.setting_int('events_closing_soon_hours'))) k
     where not exists (select 1 from horsegpt.event_notices t where t.user_id = f.uid and t.kind = k.kind and t.about = e.id::text)
     order by e.entries_close_at nulls last limit v_max loop
    continue when r.entered and r.kind <> 'open';
    v_n := v_n + horsegpt.event_tell(r.uid, r.kind, r.id::text, r.id,
      case r.kind when 'open' then 'Entries are open: ' when 'last_call' then 'Last call for entries: ' else 'Entries close soon: ' end || r.name, null, '/events/' || r.slug || '#enter');
  end loop;
  for r in
    select w.owner_id uid, e.id, e.name, e.slug, p.name producer from horsegpt.watches w join horsegpt.profiles p on p.id = w.profile_id
      join horsegpt.events e on e.producer_profile_id = w.profile_id and e.status = 'published' and e.hidden_at is null and e.created_at > greatest(w.created_at, now() - interval '7 days') and e.starts_on >= current_date
     where w.target_kind = 'producer_profile' and 'new_events' = any (w.alert_kinds)
       and not exists (select 1 from horsegpt.event_notices t where t.user_id = w.owner_id and t.kind = 'producer' and t.about = e.id::text)
     limit greatest(0, v_max - v_n) loop
    v_n := v_n + horsegpt.event_tell(r.uid, 'producer', r.id::text, r.id, r.producer || ' posted ' || r.name, null, '/events/' || r.slug);
  end loop;
  for r in select a.id, a.owner_id uid, a.query, a.filters, a.weekly, coalesce(a.last_checked_at, a.created_at) since from horsegpt.saved_alerts a
            where a.target_kind = 'event' and a.filters is not null and not a.paused
              and (not a.weekly or extract(dow from now())::int = horsegpt.setting_int('event_digest_weekday'))
            order by a.last_checked_at nulls first limit greatest(0, v_max - v_n) loop
    -- A search with a value that can't be read is paused, so it never holds up anyone else's notices.
    begin
      select count(*)::int into v_hits from horsegpt.events e
       where e.status = 'published' and e.hidden_at is null and coalesce(e.ends_on, e.starts_on) >= current_date and (r.weekly or e.created_at > r.since)
         and (e.source_key is null or horsegpt.flag_on('events_outside_on')) and horsegpt.event_fits(e, r.filters);
    exception when data_exception then
      update horsegpt.saved_alerts set paused = true, last_checked_at = now() where id = r.id;
      raise warning 'Saved event search % was paused: %', r.id, sqlerrm;
      continue;
    end;
    if v_hits > 0 then
      v_n := v_n + horsegpt.event_tell(r.uid, case when r.weekly then 'week' else 'match' end, r.id::text || ':' || case when r.weekly then v_week else to_char(now(), 'YYYY-MM-DD') end, null,
        case when r.weekly then v_hits || ' coming up for "' || r.query || '"' else v_hits || case when v_hits = 1 then ' new event for "' else ' new events for "' end || r.query || '"' end, null, '/events/alerts?open=' || r.id);
      update horsegpt.saved_alerts set last_hit_at = now() where id = r.id;
    end if;
    update horsegpt.saved_alerts set last_checked_at = now() where id = r.id;
  end loop;
  return v_n;
end $$;

revoke all on function horsegpt.event_owed_by(uuid, uuid), horsegpt.my_event_owed(uuid), horsegpt.record_event_payment(text, uuid, uuid, integer, text, text), horsegpt.refund_event_payment(text),
  horsegpt.event_search_ok(jsonb), horsegpt.event_search_save(text, jsonb, boolean), horsegpt.event_fits(horsegpt.events, jsonb), horsegpt.event_tell(uuid, text, text, uuid, text, text, text), horsegpt.event_notices_run() from public, anon, authenticated;
grant execute on function horsegpt.my_event_owed(uuid), horsegpt.event_search_save(text, jsonb, boolean) to authenticated;
grant execute on function horsegpt.record_event_payment(text, uuid, uuid, integer, text, text), horsegpt.refund_event_payment(text), horsegpt.event_notices_run() to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('event_payments', 'id', '{id}', 'entry_run_result', 'event_payment', null, null, 'payer_id', 'belongs_to', true, true, 'A card payment to an event, made a node when first looked up'),
  ('event_notices', 'id', '{id}', 'document_artifact', 'event_notice', null, null, 'user_id', 'belongs_to', true, true, 'An event notice that went out, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger event_payments_node after delete on horsegpt.event_payments for each row execute function core.sync_node_trigger();
create trigger event_notices_node after delete on horsegpt.event_notices for each row execute function core.sync_node_trigger();
