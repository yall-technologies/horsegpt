-- PRCA rodeos get their name, town and dates, and the barrel runs that came over from PRCA with nothing but a rider and a place are filled or
-- marked as copies. A rodeo's facts come from PRCA's own feed (raw.prca_rodeos_pull, filled by scripts/loads/prca_rodeos). A bare run stands for
-- one run in prca_db.runs: same rodeo, same rider, same place. WPRA prints most of the same runs, so:
--   the run is on WPRA too (same event, same rider, same time or same pay): it is a copy, and hidden like every other copy
--   it is not: it gets its time, go-round, date, rodeo and town. Its pay too, but only where WPRA doesn't list the rodeo, so no money counts twice
--   WPRA's paid lines print no time: they get it from WPRA's other list of the same run, or from PRCA's
-- Nothing here is changed by running the file. records.name_prca_rodeos(), records.plan_prca_fixes() and records.apply_run_fixes('prca') do it, after
-- records.apply_run_fixes('line'). Runs after 20261224_records_13_kinds.sql, in one transaction. Undo: UNDO_20261224_records_14_prca.sql.
alter table records.run_fixes drop constraint run_fixes_how_check, add constraint run_fixes_how_check
  check (how in ('same row', 'only match', 'first name only', 'horse was the rider', 'columns were off', 'two things in one column',
    'same run on WPRA', 'run on PRCA', 'time from the same run'));

create table records.prca_named (rodeo_id text primary key, added_at timestamptz not null default now(), row_uuid uuid not null default gen_random_uuid() unique);
comment on table records.prca_named is 'The rodeos records.name_prca_rodeos() added, so the undo takes out those and no others.';
alter table records.prca_named enable row level security;
revoke all on records.prca_named from public, anon, authenticated;

create function records.name_prca_rodeos() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  with put as (insert into prca_db.rodeos (rodeo_id, season, name, city, state, start_date, end_date, circuit, source, source_id)
    select p.rodeo_id::text, p.season_year, btrim(p.name), btrim(p.city), btrim(p.state), p.start_date, p.end_date, p.circuit_id::text,
      'prca_api_pull_' || p.pulled_at::date, 'prca_api:rodeo:' || p.rodeo_id
    from raw.prca_rodeos_pull p where btrim(p.name) <> '' and not exists (select 1 from prca_db.rodeos r where r.rodeo_id = p.rodeo_id::text)
    returning rodeo_id)
  insert into records.prca_named (rodeo_id) select rodeo_id from put;
  get diagnostics n = row_count;
  return n;
end $f$;

-- PRCA numbers its special rounds.
create function records.prca_round(p_round text) returns text language sql immutable set search_path to '' as $f$
  select case p_round when '555' then 'Average' when 'Avg' then 'Average' when '999' then 'Finals' when '98' then 'Semifinals' else p_round end $f$;

create function records.plan_prca_fixes() returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer;
begin
  delete from records.run_fixes where source = 'prca' and applied_at is null;
  drop table if exists pg_temp.w, pg_temp.bare, pg_temp.pairs;

  -- WPRA's runs; a paid line without a time takes it from WPRA's other list when that holds one run alike and one only
  create temp table w on commit drop as
  with r as (select row_uuid, rider_key k, payout pay, event_name, event_date, city, state, nullif(time_sec, 0) t, dup_reason is null shown from barrel_db.results
    where source_platform in ('WPRA', 'wpra.com', 'wpra.com_archive') and event_date ~ '^\d{4}-\d\d-\d\d'),
  same as (select k, event_date, pay, min(t) filter (where not shown) t from r where pay > 0 group by 1, 2, 3
    having count(*) filter (where shown) = 1 and count(*) filter (where not shown and t is not null) = 1)
  select r.row_uuid, r.k, r.pay, r.event_name, r.event_date::date d, lower(btrim(r.city)) city, upper(btrim(r.state)) state, r.t held, coalesce(r.t, same.t) t
  from r left join same on r.t is null and same.k = r.k and same.event_date = r.event_date and same.pay = r.pay where r.shown;

  create temp table bare on commit drop as
  with b as (select row_uuid, source_event_id rodeo, rider_native_id who, coalesce(place, '') place, rider_key k,
      row_number() over (partition by source_event_id, rider_native_id, coalesce(place, '') order by row_uuid) o
    from barrel_db.results where source_platform is null and source_view = 'fact_runs' and dup_reason is null),
  p as (select rodeo_id rodeo, contestant_id who, coalesce(place, '') place, go_round, nullif(mark, 0) t, nullif(payoff_grid, 0) pay,
      row_number() over (partition by rodeo_id, contestant_id, coalesce(place, '') order by go_round, mark) o from prca_db.runs where event_code = 'GB')
  select b.row_uuid, b.rodeo, b.k, p.go_round, p.t, p.pay, ro.name, ro.city, ro.state, ro.start_date, ro.end_date
  from b join prca_db.rodeos ro on ro.rodeo_id = b.rodeo left join p using (rodeo, who, place, o);

  -- the same event: same town within three days, or five riders with the very same time
  create temp table pairs on commit drop as
  select ro.rodeo, e.event_name, e.d from (select distinct rodeo, lower(btrim(city)) city, upper(btrim(state)) state, start_date, coalesce(end_date, start_date) end_date from bare) ro
  join (select distinct event_name, d, city, state from w) e on e.city = ro.city and e.state = ro.state and e.d between ro.start_date - 3 and ro.end_date + 3
  union
  select b.rodeo, w.event_name, w.d from bare b join w on w.k = b.k and w.t = b.t and w.d between b.start_date - 25 and b.end_date + 25
  group by 1, 2, 3 having count(distinct b.k) >= 5;
  analyze w; analyze bare; analyze pairs;

  insert into records.run_fixes (run_uuid, source, page_id, seq, how, old, new)
  with hit as (select distinct on (b.row_uuid) b.row_uuid, w.row_uuid wpra, w.t wt, b.t, b.rodeo
    from bare b join pairs p on p.rodeo = b.rodeo join w on w.event_name = p.event_name and w.d = p.d and w.k = b.k and (w.t = b.t or (w.t is null and w.pay = b.pay))
    order by b.row_uuid, (w.t is null), abs(w.d - b.start_date), w.row_uuid),
  fix (id, how, v) as (
    select row_uuid, 'same run on WPRA', jsonb_build_object('dup_reason', 'prca_copy') from hit
    union all
    select b.row_uuid, 'run on PRCA', jsonb_build_object('source_platform', 'PRCA', 'event_name', b.name, 'event_date', b.start_date, 'event_end_date', b.end_date,
      'city', b.city, 'state', b.state, 'go_round', records.prca_round(b.go_round), 'time_sec', b.t,
      'payout', case when not exists (select 1 from pairs p where p.rodeo = b.rodeo) then b.pay end)
    from bare b where not exists (select 1 from hit where hit.row_uuid = b.row_uuid)
    union all
    select row_uuid, 'time from the same run', jsonb_build_object('time_sec', t) from w where held is null and t is not null
    union all
    select wpra, 'time from the same run', jsonb_build_object('time_sec', min(t)) from hit where wt is null and t is not null group by wpra having count(*) = 1)
  select fix.id, 'prca', 'prca', coalesce((select max(f.seq) from records.run_fixes f where f.source = 'prca'), 0) + row_number() over (order by fix.id), fix.how, c.was, c.is_now
  from fix join barrel_db.results r on r.row_uuid = fix.id
  cross join lateral (select jsonb_object_agg(key, to_jsonb(r) -> key) was, jsonb_object_agg(key, value) is_now from jsonb_each(jsonb_strip_nulls(fix.v))
    where value is distinct from to_jsonb(r) -> key) c
  where c.is_now is not null and not exists (select 1 from records.run_fixes f where f.run_uuid = fix.id);
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function records.name_prca_rodeos(), records.prca_round(text), records.plan_prca_fixes() from public, anon, authenticated;

-- The pages: PRCA's special rounds by name, and a run from PRCA opens the PRCA rodeo, not a second page for the same event.
do $do$
begin
  perform records.edit_fn('public.horsegpt_results_for(text,text,text,text,integer,integer)', array[
    ['''prca''::text, x.rodeo_id, ro.city, ro.state, ec.event, ec.event, x.go_round,', '''prca''::text, x.rodeo_id, ro.city, ro.state, ec.event, ec.event, records.prca_round(x.go_round),'],
    ['h.go_round, nullif(h.place', 'records.prca_round(h.go_round), nullif(h.place'],
    ['r.event_name, e.name, r.class_name), ''barrel''', 'r.event_name, e.name, r.class_name), case when r.source_platform = ''PRCA'' then ''prca'' else ''barrel'' end']], '14');
  perform records.edit_fn('public.horsegpt_event_runs(text,text,text,integer,integer)', array[
    ['select ec.event, x.go_round,', 'select ec.event, records.prca_round(x.go_round),'], ['select ec.event, h.go_round,', 'select ec.event, records.prca_round(h.go_round),']], '14');
  perform records.edit_fn('horsegpt_read.refresh_summaries_live()', array[
    ['from barrel_db.results_money r where r.source_event_id is not null', 'from barrel_db.results_money r where r.source_platform is distinct from ''PRCA'' and r.source_event_id is not null']], '14');
end $do$;
