-- StatBook freshness per source: Phase 3 Track C, W44 (RS-45, ST-115). The timed job (/api/cron/results) reads each
-- source's latest event date and row count from the results database and records them here; when either changes the
-- source counts as updated now. Rider-added runs are counted from this database. A source with no change within the
-- results_stale_hours setting shows amber ("stale") and admins get one alert a day (results_health_alerts, 073800).
-- Additive. Undo: undo/UNDO_20261219074200_horsegpt_statbook_freshness.sql. Touches only horsegpt.

create function horsegpt.results_source_seen(p_key text, p_latest date, p_rows bigint) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare v_changed boolean;
begin
  if auth.role() <> 'service_role' and not horsegpt.is_admin() then raise exception 'Only the server or an admin can run this' using errcode = '42501'; end if;
  if p_rows is not null and p_rows < 0 then raise exception 'HG_BAD_VALUE: rows' using errcode = '22023'; end if;
  select d.results_changed_at is null or d.results_latest_on is distinct from p_latest or d.results_rows is distinct from p_rows
    into v_changed from horsegpt.data_sources d where d.results_key = p_key for update;
  if not found then return false; end if;
  update horsegpt.data_sources d
     set results_changed_at = case when v_changed then now() else d.results_changed_at end,
         results_latest_on = p_latest, results_rows = p_rows
   where d.results_key = p_key;
  return v_changed;
end $$;
alter function horsegpt.results_source_seen(text, date, bigint) owner to postgres;
revoke all on function horsegpt.results_source_seen(text, date, bigint) from public, anon, authenticated;
grant execute on function horsegpt.results_source_seen(text, date, bigint) to service_role;

-- Sources kept in this database (rider-added runs), recorded the same way.
create function horsegpt.results_sources_local_seen() returns int
  language plpgsql security definer set search_path = '' as $$
declare v_latest date; v_rows bigint;
begin
  if auth.role() <> 'service_role' and not horsegpt.is_admin() then raise exception 'Only the server or an admin can run this' using errcode = '42501'; end if;
  select max(r.created_at)::date, count(*) into v_latest, v_rows from horsegpt.app_runs r;
  return case when horsegpt.results_source_seen('rider_added', v_latest, v_rows) then 1 else 0 end;
end $$;
alter function horsegpt.results_sources_local_seen() owner to postgres;
revoke all on function horsegpt.results_sources_local_seen() from public, anon, authenticated;
grant execute on function horsegpt.results_sources_local_seen() to service_role;
