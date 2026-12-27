-- A commission message that can't be sent is tried a set number of times, then parked in Failed jobs, and every admin is told.
-- Both lines of messages follow the same rule. A message is never deleted: "Run again" in Failed jobs puts it back in line.
-- Additive, except that four functions of the sender are replaced. Runs after 20261226151000.
-- Undo: supabase/undo/UNDO_20261226152000_horsegpt_commission_tries.sql

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('commission_send_tries', '12'::jsonb, false, false, 'How many times a message is sent to the commission system before it is parked in Failed jobs and the admins are told. The wait doubles after each try: 12 tries take about a day and a half.', 'integer', 1, 50, null, false, 'Commission messages: tries', 'Payments', 'tries')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key = 'commission_send_tries'
on conflict (key) do nothing;

alter table horsegpt.lane4_outbox add column if not exists tries integer not null default 0 check (tries >= 0);
alter table horsegpt.lane4_outbox add column if not exists next_try_at timestamptz not null default now();
alter table horsegpt.lane4_outbox add column if not exists last_error text;

-- The wait after a failed try: 1 minute, then twice as long each time, at most a day.
create or replace function horsegpt.commission_wait(p_tries integer)
returns interval language sql immutable set search_path = '' as $$
  select make_interval(mins => least(1440, power(2, least(greatest(p_tries, 1) - 1, 11))::int));
$$;

-- Parks one message where staff see it. One alert a day, however many messages are parked.
create or replace function horsegpt.commission_park(p_key text, p_payload jsonb, p_tries integer, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into core.event_dlq as d (dedupe_key, payload, error, status)
  values (p_key, p_payload, format('Not sent. Tries: %s. Last answer: %s', p_tries, coalesce(p_error, 'none')), 'open')
  on conflict (dedupe_key) do update set error = excluded.error, status = 'open', created_at = now();
  perform horsegpt.tell_staff('other', 'commission-parked-' || to_char(now() at time zone 'utc', 'YYYY-MM-DD'),
    'Commission messages could not be sent', 'They are parked, not lost. Tap to see them and run them again.', '/admin/dlq');
end $$;

-- Parks every message that has used up its tries, in both lines.
create or replace function horsegpt.commission_park_spent()
returns void language plpgsql security definer set search_path = '' as $$
declare v_max integer := horsegpt.setting_int('commission_send_tries', 12); r record;
begin
  for r in
    with a as (update horsegpt.lane4_outbox o set status = 'dead' where o.status = 'pending' and o.tries >= v_max
               returning 'lane4-outbox-' || o.id as key, jsonb_build_object('outbox_id', o.id) as payload, o.tries, o.last_error),
         b as (update horsegpt.outbound_events e set dead_lettered_at = now()
                where e.delivered_at is null and e.dead_lettered_at is null and e.tries >= v_max
               returning 'commission-event-' || e.id as key, jsonb_build_object('outbound_event_id', e.id) as payload, e.tries, e.last_error)
    select * from a union all select * from b
  loop
    perform horsegpt.commission_park(r.key, r.payload, r.tries, r.last_error);
  end loop;
end $$;

-- Taking a message holds it for 15 minutes, so two runs can't send it at once and a run that dies gives it back.
-- A try is counted only when it was really made and failed.
create or replace function horsegpt.lane4_outbox_batch(p_limit integer)
returns setof horsegpt.lane4_outbox
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform horsegpt.commission_park_spent();
  return query
    with due as (
      select o.id from horsegpt.lane4_outbox o
       where o.status = 'pending' and o.next_try_at <= now()
       order by o.seq limit greatest(p_limit, 1) for update skip locked),
    taken as (
      update horsegpt.lane4_outbox o set next_try_at = now() + interval '15 minutes' from due where o.id = due.id returning o.*)
    select * from taken t order by t.seq;
end $$;

create or replace function horsegpt.service_outbound_batch(p_limit integer default 50)
returns table (id uuid, seq bigint, kind text, payload jsonb, occurred_at timestamptz, tries integer)
language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.commission_park_spent();
  return query
    with due as (
      select e.id from horsegpt.outbound_events e
       where e.delivered_at is null and e.dead_lettered_at is null and e.next_try_at <= now()
       order by e.seq limit greatest(1, least(coalesce(p_limit, 50), 500)) for update skip locked)
    update horsegpt.outbound_events e set sent_at = now(), next_try_at = now() + interval '15 minutes'
      from due where e.id = due.id
    returning e.id, e.seq, e.kind, e.payload, e.occurred_at, e.tries;
end $$;

create or replace function horsegpt.service_outbound_result(p_id uuid, p_ok boolean, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_ok then
    update horsegpt.outbound_events set delivered_at = now(), last_error = null where id = p_id and delivered_at is null;
    return;
  end if;
  update horsegpt.outbound_events e
     set tries = e.tries + 1, last_error = left(p_error, 1000), next_try_at = now() + horsegpt.commission_wait(e.tries + 1)
   where e.id = p_id and e.delivered_at is null;
  perform horsegpt.commission_park_spent();
end $$;

-- The receiver was away, busy or had a fault: the message waits for its next try, or is parked after the last one.
create or replace function horsegpt.lane4_outbox_wait(p_id uuid, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.lane4_outbox o
     set tries = o.tries + 1, last_error = left(p_error, 1000), next_try_at = now() + horsegpt.commission_wait(o.tries + 1)
   where o.id = p_id and o.status = 'pending';
  perform horsegpt.commission_park_spent();
end $$;

-- Sent, or refused for good. A refused message is parked right away.
create or replace function horsegpt.lane4_outbox_result(p_id uuid, p_ok boolean, p_error text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_tries integer;
begin
  if p_ok then
    update horsegpt.lane4_outbox set status = 'sent', last_error = null where id = p_id;
    return;
  end if;
  update horsegpt.lane4_outbox o set status = 'dead', tries = o.tries + 1, last_error = left(p_error, 1000)
   where o.id = p_id and o.status = 'pending' returning o.tries into v_tries;
  if found then perform horsegpt.commission_park('lane4-outbox-' || p_id, jsonb_build_object('outbox_id', p_id), v_tries, p_error); end if;
end $$;

-- "Run again" in Failed jobs puts a parked message back in line with all its tries.
create or replace function horsegpt.commission_run_again()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.lane4_outbox set status = 'pending', tries = 0, next_try_at = now()
   where id = (new.payload ->> 'outbox_id')::uuid and status <> 'sent';
  update horsegpt.outbound_events set dead_lettered_at = null, tries = 0, next_try_at = now()
   where id = (new.payload ->> 'outbound_event_id')::uuid and delivered_at is null;
  return null;
end $$;
create or replace trigger commission_run_again after update of status on core.event_dlq
  for each row when (new.status = 'replayed' and old.status <> 'replayed') execute function horsegpt.commission_run_again();

revoke all on function horsegpt.commission_wait(integer), horsegpt.commission_park(text, jsonb, integer, text), horsegpt.commission_park_spent(),
  horsegpt.commission_run_again(), horsegpt.lane4_outbox_wait(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.lane4_outbox_wait(uuid, text) to service_role;
