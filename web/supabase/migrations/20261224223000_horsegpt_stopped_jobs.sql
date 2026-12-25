-- Warns the admins when a timed job stops, fails, is switched off or disappears. Watches every job on the database's own timer.
-- Adds one table, three functions, one admin setting and one timed job. Changes no job.
-- Undo: supabase/undo/UNDO_20261224223000_horsegpt_stopped_jobs.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('job_late_minutes', '15'::jsonb, false, false, 'How many minutes past its due time a timed job can be before the admins are told it stopped.', 'integer', 5, 1440, null, false, 'Timed job counts as stopped after', 'Health', 'minutes')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-studio', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'job_late_minutes'
on conflict (key) do nothing;

create table horsegpt.job_watch (
  id uuid primary key default gen_random_uuid(),
  job_name text not null unique,
  schedule text not null,
  state text not null default 'ok' check (state in ('ok', 'late', 'off', 'gone')),
  first_seen timestamptz not null default now(),
  last_ok timestamptz,
  last_failed timestamptz,
  due_by timestamptz,
  checked_at timestamptz not null default now()
);
comment on table horsegpt.job_watch is 'One line per timed job: when it last worked and if it is late, off or gone. No member data.';
alter table horsegpt.job_watch enable row level security;
alter table horsegpt.job_watch force row level security;
create policy job_watch_admin on horsegpt.job_watch for select to authenticated
  using ((select auth.uid()) is not null and (select horsegpt.is_admin()));
revoke all on horsegpt.job_watch from public, anon, authenticated;
grant select on horsegpt.job_watch to authenticated;
grant all on horsegpt.job_watch to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('job_watch', 'id', '{id}', 'document_artifact', 'job_watch', null, 'job_name', null, 'belongs_to', true, false, 'One timed job being watched')
on conflict (home_table) do nothing;
create trigger job_watch_node after insert or delete or update of job_name on horsegpt.job_watch
  for each row execute function core.sync_node_trigger();

-- The longest normal wait between two runs. Anything unusual is read as the longer wait, so it never cries wolf.
create function horsegpt.job_longest_gap(p_schedule text)
returns interval language sql immutable set search_path = '' as $$
  select case
    when p_schedule ~ 'seconds?$' then interval '1 minute'
    when coalesce(array_length(p, 1), 0) <> 5 then interval '1 year'
    when p[4] <> '*' then interval '1 year'
    when p[3] <> '*' then interval '31 days'
    when p[5] <> '*' then interval '7 days'
    when p[2] ~ '^\*/\d+$' then make_interval(hours => substr(p[2], 3)::integer)
    when p[2] <> '*' then interval '1 day'
    when p[1] = '*' then interval '1 minute'
    when p[1] ~ '^\*/\d+$' then make_interval(mins => substr(p[1], 3)::integer)
    else interval '1 hour' end
  from (select regexp_split_to_array(btrim(p_schedule), '\s+') as p) s
$$;

-- Run by the timed job below. Tells each admin once when a job goes wrong, and again only after it has worked in between.
create function horsegpt.run_jobs_check()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_recent constant bigint := 20000;  -- newest runs read each time; older news is already in job_watch
  v_late integer := coalesce((select (s.value #>> '{}')::integer from horsegpt.system_settings s where s.key = 'job_late_minutes'), 15);
  v_bad integer; r record; a record;
begin
  if to_regclass('cron.job') is null then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('job_watch', 0));
  create temporary table if not exists job_seen (job_name text, schedule text, active boolean, last_ok timestamptz, last_failed timestamptz) on commit drop;
  delete from pg_temp.job_seen;
  execute $q$
    insert into pg_temp.job_seen
    select coalesce(j.jobname, 'job ' || j.jobid), j.schedule, j.active, d.last_ok, d.last_failed
      from cron.job j
      left join (select x.jobid, max(x.end_time) filter (where x.status = 'succeeded') as last_ok,
                        max(x.end_time) filter (where x.status = 'failed') as last_failed
                   from cron.job_run_details x
                  where x.runid > coalesce((select max(m.runid) from cron.job_run_details m), 0) - $1
                  group by x.jobid) d on d.jobid = j.jobid $q$ using v_recent;

  insert into horsegpt.job_watch (job_name, schedule)
  select distinct on (s.job_name) s.job_name, s.schedule from pg_temp.job_seen s on conflict (job_name) do nothing;

  for r in
    select w.id, w.job_name, w.state as was, n.schedule, n.last_ok, n.last_failed, n.due_by,
           case when n.active is null then 'gone' when not n.active then 'off' when now() > n.due_by then 'late' else 'ok' end as state
      from horsegpt.job_watch w
      cross join lateral (
        select q.*, greatest(q.last_ok, case when q.schedule = w.schedule then w.first_seen else now() end)
                    + horsegpt.job_longest_gap(q.schedule) + make_interval(mins => v_late) as due_by
          from (select s.active, coalesce(s.schedule, w.schedule) as schedule,
                       greatest(s.last_ok, w.last_ok) as last_ok, greatest(s.last_failed, w.last_failed) as last_failed
                  from (select 1) one left join pg_temp.job_seen s on s.job_name = w.job_name limit 1) q) n
  loop
    update horsegpt.job_watch w
       set schedule = r.schedule, state = r.state, last_ok = r.last_ok, last_failed = r.last_failed, due_by = r.due_by, checked_at = now(),
           first_seen = case when w.schedule = r.schedule then w.first_seen else now() end
     where w.id = r.id;
    if r.state <> 'ok' and r.was = 'ok' then
      for a in select x.user_id from horsegpt.admins x loop
        perform horsegpt.notify(a.user_id, 'safety', 'job_stopped', format('A timed job stopped: %s', r.job_name),
          case r.state when 'late' then 'It hasn''t worked when it should have.' when 'off' then 'It was switched off.' else 'It is no longer on the timer.' end
            || ' Tap to see it.', '/admin/dlq', null, 'job_watch', r.id);
      end loop;
    end if;
  end loop;
  select count(*) into v_bad from horsegpt.job_watch w where w.state <> 'ok';
  return v_bad;
end $$;

-- An admin says a job is meant to be gone. One still on the timer can't be forgotten, only switched off or fixed.
create function horsegpt.job_watch_forget(p_id uuid, p_reason text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  delete from horsegpt.job_watch w where w.id = p_id and w.state = 'gone' returning w.job_name into v_name;
  if v_name is null then return false; end if;
  perform horsegpt.audit_write('jobs.forget', 'job_watch', p_id::text, jsonb_build_object('job', v_name), null, p_reason);
  return true;
end $$;

revoke all on function horsegpt.job_longest_gap(text), horsegpt.run_jobs_check(), horsegpt.job_watch_forget(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.job_longest_gap(text), horsegpt.run_jobs_check() to service_role;
grant execute on function horsegpt.job_watch_forget(uuid, text) to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-jobs-check', '*/5 * * * *', 'select horsegpt.run_jobs_check()');
  end if;
end $$;
