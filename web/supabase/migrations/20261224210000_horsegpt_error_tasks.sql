-- An error that keeps happening becomes one task on the admin home, however often it repeats.
-- Uses the admin alerts that already exist. Adds one table, one alert kind, three settings and two functions. Changes no saved row.
-- Never says who had the error: no member, no address with an id, and the error's words are cleaned before they get here.
-- Undo: supabase/undo/UNDO_20261224210000_horsegpt_error_tasks.sql
create table if not exists horsegpt.app_errors (
  id uuid primary key default gen_random_uuid(),
  print text not null unique check (print ~ '^[0-9a-f]{16}$'),
  area text not null check (area ~ '^(page|api):[a-z][a-z0-9-]{0,39}$'),
  title text not null check (char_length(title) between 1 and 200),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  hits bigint not null default 1 check (hits > 0),
  window_start timestamptz not null default now(),
  window_hits integer not null default 1 check (window_hits > 0),
  alert_id uuid references horsegpt.admin_alerts (id) on delete set null
);
create index if not exists app_errors_alert_id_idx on horsegpt.app_errors (alert_id);
create index if not exists app_errors_last_seen_idx on horsegpt.app_errors (last_seen);
alter table horsegpt.app_errors enable row level security;
alter table horsegpt.app_errors force row level security;
revoke all on horsegpt.app_errors from public, anon, authenticated;
comment on table horsegpt.app_errors is 'One row for each different error the app has hit, with how often. Never says who had it.';

alter table horsegpt.admin_alerts drop constraint if exists admin_alerts_kind_check;
alter table horsegpt.admin_alerts add constraint admin_alerts_kind_check
  check (kind in ('payment_failed', 'webhook_failed', 'chargeback', 'error_spike', 'other'));

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('error_task_after', '10'::jsonb, false, false, 'How many times the same error happens inside the time below before it becomes a task on the admin home. 0 turns it off.', 'integer', 0, 10000, null, false, 'Same error this many times makes a task', 'Error tasks', 'times'),
  ('error_task_minutes', '10'::jsonb, false, false, 'The time in which the same error is counted.', 'integer', 1, 1440, null, false, 'Counted over', 'Error tasks', 'minutes'),
  ('error_notes_per_hour', '20'::jsonb, false, false, 'How many errors on their own screen one member''s app may report an hour. More than this are not counted.', 'integer', 0, 1000, null, false, 'Errors reported per member an hour', 'Error tasks', 'times')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('error_task_after', 'error_task_minutes', 'error_notes_per_hour')
on conflict (key) do nothing;

-- Counts one error. The same error adds to its row; past the limit it opens one task, and that task's words keep the count.
-- A task marked done opens again as a new one only when the error passes the limit again.
create or replace function horsegpt.svc_error_note(p_print text, p_area text, p_title text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_after integer := coalesce(horsegpt.setting_int('error_task_after'), 10);
  v_span interval := make_interval(mins => coalesce(horsegpt.setting_int('error_task_minutes'), 10));
  e horsegpt.app_errors;
  v_open boolean;
  v_words text;
begin
  if p_print !~ '^[0-9a-f]{16}$' or p_area !~ '^(page|api):[a-z][a-z0-9-]{0,39}$' or coalesce(btrim(p_title), '') = '' then
    raise exception 'HG_BAD_ERROR' using errcode = '22023';
  end if;
  insert into horsegpt.app_errors as a (print, area, title) values (p_print, p_area, left(btrim(p_title), 200))
  on conflict (print) do update set
    hits = a.hits + 1, last_seen = now(),
    window_hits = case when a.window_start < now() - v_span then 1 else a.window_hits + 1 end,
    window_start = case when a.window_start < now() - v_span then now() else a.window_start end
  returning * into e;
  select al.ack_at is null into v_open from horsegpt.admin_alerts al where al.id = e.alert_id;
  v_open := coalesce(v_open, false);
  if not v_open and (v_after = 0 or e.window_hits < v_after) then return null; end if;
  v_words := left(e.title || ' (' || e.area || '). ' || e.hits || ' times since ' || to_char(e.first_seen at time zone 'utc', 'Mon FMDD HH24:MI') || ' UTC, last at '
    || to_char(e.last_seen at time zone 'utc', 'Mon FMDD HH24:MI') || ' UTC.', 1000);
  if v_open then
    update horsegpt.admin_alerts set message = v_words where id = e.alert_id;
    return e.alert_id;
  end if;
  insert into horsegpt.admin_alerts (kind, period_key, message) values ('error_spike', e.print || ':' || e.hits, v_words) returning id into e.alert_id;
  -- Counting starts over, so a task that is marked done needs a new spike to come back.
  update horsegpt.app_errors set alert_id = e.alert_id, window_start = now(), window_hits = 1 where id = e.id;
  return e.alert_id;
end $$;

-- An error on a member's own screen. Signed in only, and a member's app can send only so many an hour.
create or replace function horsegpt.error_note(p_print text, p_area text, p_title text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt_lockbox.rate_ok('error_note', (select auth.uid())::text, coalesce(horsegpt.setting_int('error_notes_per_hour'), 20), interval '1 hour') then return; end if;
  perform horsegpt.svc_error_note(p_print, p_area, p_title);
end $$;

revoke all on function horsegpt.svc_error_note(text, text, text), horsegpt.error_note(text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.svc_error_note(text, text, text) to service_role;
grant execute on function horsegpt.error_note(text, text, text) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('app_errors', 'id', '{id}', 'document_artifact', 'app_error', null, null, null, 'belongs_to', true, true, 'One kind of error the app has hit, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists app_errors_node on horsegpt.app_errors;
create trigger app_errors_node after delete on horsegpt.app_errors for each row execute function core.sync_node_trigger();
