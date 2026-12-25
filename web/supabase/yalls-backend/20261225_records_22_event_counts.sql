-- The event page counted every line it got, so practice, running orders and pole runs all stood under "Runs", while the rider and horse pages leave them
-- out. This answers how many runs an event holds for each sport, and how many lines were practice, by the rule of 20261225_records_20_runs.sql: one run =
-- the same rider, horse and time, whatever the class; a line with no time can't be matched and is one run.
-- Changes no result row. Runs after 20261225_records_20_runs.sql, inside one transaction. Undo: UNDO_20261225_records_22_event_counts.sql.
create function public.horsegpt_event_counts(p_key text, p_src text, p_ref text)
returns table (sport text, counts_as text, runs integer, class_results integer) language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src <> 'barrel' then return; end if;
  return query select x.s, x.c, (count(distinct (x.rider_key, x.horse, x.t)) filter (where x.t is not null) + count(*) filter (where x.t is null))::integer, count(*)::integer from (
      select coalesce(r.sport, 'Barrel racing') s, r.counts_as c, r.rider_key, case when r.horse_key <> '' then coalesce(p.main_ref, r.horse_key) end horse,
        case when r.time_sec > 0 and not exists (select 1 from horsegpt_read.ent_time_rule t where t.is_on and (t.platform is null or t.platform = r.source_platform)
          and r.time_sec >= t.low and (t.high is null or r.time_sec <= t.high) and (not t.whole_only or r.time_sec = trunc(r.time_sec))) then round(r.time_sec, 3) end t
      from horsegpt_read.names_event_rows(p_ref) r left join horsegpt_read.ent_horse_part p on p.horse_key = r.horse_key and p.rider_key = r.rider_key) x
    group by 1, 2 order by 3 desc;
end $f$;
revoke all on function public.horsegpt_event_counts(text, text, text) from public, authenticated;
grant execute on function public.horsegpt_event_counts(text, text, text) to anon, service_role;
comment on function public.horsegpt_event_counts(text, text, text) is 'One event''s runs and class results for each sport, practice apart (counts_as says what kind).';
