-- The watch: one timed job runs planned rule changes, closes quiet tickets, raises an alert when something waits too long or breaks,
-- and writes the evening report. Alerts stay inside Admin and the staff bell: no email, text or phone alert.
-- Also a history that can be searched, and one list of data sources with a stop.
-- Undo: supabase/undo/UNDO_20261228000600_horsegpt_staff_watch.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('evening_report_hour', '19'::jsonb, false, false, 'The hour the evening report is written, 0 to 23, in the staff time zone.', 'integer', 0, 23, null, false, 'Evening report hour', 'Alerts', 'hour'),
  ('staff_time_zone', '"America/Chicago"'::jsonb, false, false, 'The time zone for the evening report, such as America/Chicago.', 'text', null, null, 60, false, 'Staff time zone', 'Alerts', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('evening_report_hour', 'staff_time_zone')
on conflict (key) do nothing;
insert into horsegpt.slo_rules (rule_key, label, threshold_int, phone_alert, enabled) values
  ('tickets_late', 'Help tickets waiting too long', 1, false, true),
  ('reports_waiting', 'Reports waiting for a look', 1, false, true),
  ('legal_late', 'Legal letters waiting too long', 1, false, true),
  ('looks_waiting', 'Second looks waiting', 1, false, true)
on conflict (rule_key) do nothing;
insert into horsegpt.rule_facts (source, rule_key, label, about, min_value, max_value) values
  ('health', 'tickets_late.on', 'Alert when a ticket waits too long', 'On: staff see an alert when a ticket passes its first answer or finish time.', null, null),
  ('health', 'tickets_late.limit', 'Late tickets before an alert', null, 1, 100000),
  ('health', 'reports_waiting.on', 'Alert when reports wait', 'On: staff see an alert when members'' reports wait for a look.', null, null),
  ('health', 'reports_waiting.limit', 'Waiting reports before an alert', null, 1, 100000),
  ('health', 'legal_late.on', 'Alert when a legal letter waits too long', 'On: staff see an alert when a letter passes its hours.', null, null),
  ('health', 'legal_late.limit', 'Late legal letters before an alert', null, 1, 100000),
  ('health', 'looks_waiting.on', 'Alert when second looks wait', 'On: staff see an alert when members wait for a second look.', null, null),
  ('health', 'looks_waiting.limit', 'Waiting second looks before an alert', null, 1, 100000)
on conflict (source, rule_key) do nothing;

-- How many of each thing wait right now. The alerts, the evening report and the Admin home all read this one list.
create or replace function horsegpt.watch_counts()
returns table (rule_key text, amount integer, href text)
language sql stable security definer set search_path = '' as $$
  select 'tickets_late', (select count(*)::integer from horsegpt.support_tickets t left join horsegpt.support_desk d on d.ticket_id = t.id
                           where horsegpt.ticket_late(t.status, t.due_at, d.solve_by)), '/admin/support'
  union all select 'reports_waiting', (select count(*)::integer from horsegpt.reports r where r.status = 'open'), '/admin/reports'
  union all select 'legal_late', (select count(*)::integer from horsegpt.legal_requests l where l.status in ('new', 'confirmed') and l.created_at < now() - make_interval(hours => horsegpt.setting_int('legal_answer_hours'))), '/admin/legal'
  union all select 'looks_waiting', (select count(*)::integer from horsegpt.hidden_items h where h.status = 'asked'), '/admin/second-looks'
  union all select 'dlq_open', (select count(*)::integer from core.event_dlq q where q.status = 'open'), '/admin/dlq'
  union all select 'api_error', (select count(*)::integer from horsegpt.ai_usage u where u.outcome = 'failed' and u.created_at > now() - interval '1 day'), '/admin/ai'
  union all select 'health_ai', floor(horsegpt.svc_ai_month_cost() / greatest((select (s.value #>> '{}')::numeric from horsegpt.system_settings s where s.key = 'ai_monthly_cap_usd'), 0.01))::integer, '/admin/ai';
$$;

create or replace function horsegpt.watch_alert(p_key text, p_label text, p_amount integer, p_href text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into horsegpt.admin_alerts (kind, period_key, message) values ('other', p_key || ':' || to_char(now(), 'YYYY-MM-DD'), p_label || ': ' || p_amount)
  on conflict (kind, period_key) do nothing returning id into v_id;
  if v_id is null then return 0; end if;
  perform horsegpt.notify(a.user_id, 'reminders', 'staff_alert', p_label, 'Count now: ' || p_amount, p_href, null, 'admin_alert', v_id) from horsegpt.admins a;
  return 1;
end $$;

create or replace function horsegpt.svc_watch()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c record; h record; v_alerts integer := 0; v_plans jsonb; v_closed integer; v_zone text; v_local timestamp; v_report boolean := false; v_body jsonb;
begin
  v_plans := to_jsonb(horsegpt.svc_rule_plans_run());
  v_closed := horsegpt.svc_support_quiet_close();
  for c in select w.rule_key, w.amount, w.href, s.label from horsegpt.watch_counts() w join horsegpt.slo_rules s on s.rule_key = w.rule_key where s.enabled and w.amount >= s.threshold_int loop
    v_alerts := v_alerts + horsegpt.watch_alert(c.rule_key, c.label, c.amount, c.href);
  end loop;
  select s.value #>> '{}' into v_zone from horsegpt.system_settings s where s.key = 'staff_time_zone';
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = v_zone) then v_zone := 'UTC'; end if;
  v_local := now() at time zone v_zone;
  if extract(hour from v_local) >= horsegpt.setting_int('evening_report_hour') and not exists (select 1 from horsegpt.evening_reports r where r.report_day = v_local::date) then
    select * into h from horsegpt.graph_health_check();
    if exists (select 1 from horsegpt.slo_rules s where s.rule_key = 'graph_drift' and s.enabled and h.drift >= s.threshold_int) then
      v_alerts := v_alerts + horsegpt.watch_alert('graph_drift', 'Record links to fix', h.drift, '/admin/pathways');
    end if;
    select jsonb_build_object(
      'waiting', (select jsonb_object_agg(w.rule_key, w.amount) from horsegpt.watch_counts() w),
      'new_members', (select count(*) from horsegpt.accounts a where a.created_at > now() - interval '1 day'),
      'new_tickets', (select count(*) from horsegpt.support_tickets t where t.created_at > now() - interval '1 day'),
      'open_tickets', (select count(*) from horsegpt.support_tickets t where t.status = 'open'),
      'answered', (select count(*) from horsegpt.support_messages m where m.from_support and m.created_at > now() - interval '1 day'),
      'new_suggestions', (select count(*) from horsegpt.area_suggestions s where s.created_at > now() - interval '1 day'),
      'ai_answers', (select count(*) from horsegpt.ai_usage u where u.created_at > now() - interval '1 day'),
      'ai_month_usd', round(horsegpt.svc_ai_month_cost(), 2),
      'rule_changes', (select count(*) from horsegpt.audit_log l where l.at > now() - interval '1 day' and l.after is not null and l.action <> 'switch.confirm_requested'
                        and l.target_kind <> 'rule_plan' and (l.target_kind in ('setting', 'switch', 'switch_audience', 'rulebook_setting', 'visibility_default') or l.target_kind like 'rule\_%')),
      'alerts', (select count(*) from horsegpt.admin_alerts a where a.created_at > now() - interval '1 day'),
      'links_to_fix', h.drift) into v_body;
    insert into horsegpt.evening_reports (report_day, body, drift, status) values (v_local::date, v_body, h.drift, 'ready') on conflict (report_day) do nothing;
    v_report := true;
  end if;
  return jsonb_build_object('plans', v_plans, 'closed', v_closed, 'alerts', v_alerts, 'report', v_report);
end $$;

create or replace function horsegpt.admin_watch_now()
returns table (rule_key text, label text, amount integer, threshold integer, enabled boolean, href text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select w.rule_key, s.label, w.amount, s.threshold_int, s.enabled, w.href from horsegpt.watch_counts() w join horsegpt.slo_rules s on s.rule_key = w.rule_key order by s.label;
end $$;

-- The whole history, searchable. Helpers see it a page at a time; saving it as a file is for the Owner and is itself logged.
create or replace function horsegpt.admin_history(p_text text default null, p_actor uuid default null, p_kind text default null, p_target text default null,
  p_from timestamptz default null, p_to timestamptz default null, p_before_id bigint default null, p_limit integer default 50)
returns table (id bigint, at timestamptz, actor uuid, actor_name text, action text, target_kind text, target_id text, was jsonb, became jsonb, reason text)
language plpgsql stable security definer set search_path = '' as $$
declare v_like text := '%' || replace(replace(replace(lower(btrim(coalesce(p_text, ''))), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select l.id, l.at, l.actor, coalesce(a.first_name || ' ' || a.last_name, 'System'), l.action, l.target_kind, l.target_id, l.before, l.after, l.reason
      from horsegpt.audit_log l left join horsegpt.accounts a on a.user_id = l.actor
     where (p_actor is null or l.actor = p_actor) and (p_kind is null or starts_with(l.action, p_kind)) and (p_target is null or l.target_id = p_target)
       and (p_from is null or l.at >= p_from) and (p_to is null or l.at < p_to) and (p_before_id is null or l.id < p_before_id)
       and (v_like = '%%' or lower(concat_ws(' ', l.action, l.target_kind, l.target_id, l.reason, a.first_name, a.last_name, l.before::text, l.after::text)) like v_like)
     order by l.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;
create or replace function horsegpt.admin_history_export(p_from timestamptz, p_to timestamptz, p_reason text)
returns table (id bigint, at timestamptz, actor_name text, action text, target_kind text, target_id text, was jsonb, became jsonb, reason text)
language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_owner() then raise exception 'HG_OWNER_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if p_from is null or p_to is null or p_to <= p_from then raise exception 'HG_BAD_VALUE: dates' using errcode = '22023'; end if;
  perform horsegpt.audit_write('history.export', 'audit_log', null, null, jsonb_build_object('from', p_from, 'to', p_to), p_reason);
  return query select l.id, l.at, coalesce(a.first_name || ' ' || a.last_name, 'System'), l.action, l.target_kind, l.target_id, l.before, l.after, l.reason
    from horsegpt.audit_log l left join horsegpt.accounts a on a.user_id = l.actor where l.at >= p_from and l.at < p_to order by l.id limit 20000;
end $$;

-- Where the site's outside facts come from: the pullers and the named sources, with one stop each.
create or replace function horsegpt.admin_sources()
returns table (kind text, id uuid, name text, running boolean, minutes_between integer, a_minute integer, shown boolean, ai_reads boolean, last_result text, last_run timestamptz, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select 'puller', s.id, s.label, s.enabled, s.cadence_minutes, s.rate_per_minute, null::boolean, null::boolean, s.last_exit, (select max(r.fetched_at) from horsegpt.ingest_runs r where r.scraper_id = s.id), null::text from horsegpt.ingest_scrapers s
    union all select 'source', d.id, d.name, not d.killed, null, null, d.released, d.ai_allowed, null, null, d.note from horsegpt.data_sources d order by 1, 3;
end $$;
create or replace function horsegpt.admin_source_set(p_kind text, p_id uuid, p_change jsonb, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_was jsonb; v_minutes integer := (p_change ->> 'minutes_between')::integer; v_rate integer := (p_change ->> 'a_minute')::integer;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if v_minutes not between 5 and 43200 or v_rate not between 1 and 600 then raise exception 'HG_BAD_VALUE: 5 minutes to 30 days between pulls, 1 to 600 a minute' using errcode = '22023'; end if;
  if p_kind = 'puller' then
    select to_jsonb(s) into v_was from horsegpt.ingest_scrapers s where s.id = p_id for update;
    update horsegpt.ingest_scrapers s set enabled = coalesce((p_change ->> 'running')::boolean, s.enabled), cadence_minutes = coalesce(v_minutes, s.cadence_minutes),
           rate_per_minute = coalesce(v_rate, s.rate_per_minute), updated_at = now() where s.id = p_id;
  elsif p_kind = 'source' then
    select to_jsonb(d) into v_was from horsegpt.data_sources d where d.id = p_id for update;
    update horsegpt.data_sources d set killed = not coalesce((p_change ->> 'running')::boolean, not d.killed), released = coalesce((p_change ->> 'shown')::boolean, d.released),
           ai_allowed = coalesce((p_change ->> 'ai_reads')::boolean, d.ai_allowed), updated_at = now() where d.id = p_id;
  end if;
  if v_was is null then raise exception 'HG_NOT_FOUND: source' using errcode = '22023'; end if;
  perform horsegpt.audit_write('source.set', p_kind, p_id::text, v_was, p_change, p_reason);
end $$;

revoke all on function horsegpt.watch_counts(), horsegpt.watch_alert(text, text, integer, text), horsegpt.svc_watch(), horsegpt.admin_watch_now(),
  horsegpt.admin_history(text, uuid, text, text, timestamptz, timestamptz, bigint, integer), horsegpt.admin_history_export(timestamptz, timestamptz, text),
  horsegpt.admin_sources(), horsegpt.admin_source_set(text, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function horsegpt.svc_watch() to service_role;
grant execute on function horsegpt.admin_watch_now(), horsegpt.admin_history(text, uuid, text, text, timestamptz, timestamptz, bigint, integer), horsegpt.admin_history_export(timestamptz, timestamptz, text),
  horsegpt.admin_sources(), horsegpt.admin_source_set(text, uuid, jsonb, text) to authenticated;
