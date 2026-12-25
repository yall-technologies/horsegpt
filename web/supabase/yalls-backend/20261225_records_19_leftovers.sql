-- Two leftovers seen on the live site on Dec 25 2026, after files 8 to 18.
-- 1. Timers misfire. A show page said its fastest time was 2.504 seconds; its source prints that for a run with no place and no pay. A run under 12
--    seconds that also took barely half its own class's middle time, with no place and no pay, now shows no seconds and says so. What the source printed
--    stays in the row. The limits are in records.settings; is_on = false on a line of records.low_times brings one run's seconds back.
-- 2. The results search still listed names that no run stands under any more: line text the repairs took apart, and the people and horses of the
--    Australian lines that were set aside. A name with no run left is not offered; it stays in its table.
-- Changes no result row. Runs after 20261224_records_18_nightly_classes.sql, inside one transaction. Undo: UNDO_20261225_records_19_leftovers.sql.
set local statement_timeout = 0;

insert into records.settings (key, value, note) values
  ('low_time_under', 12, 'only a time under this many seconds can be a timer that misfired'),
  ('low_time_pct', 55, 'and only when it is under this percent of the middle time of its own class at that show'),
  ('low_time_class_runs', 5, 'a class with fewer timed runs than this says nothing about its middle time'),
  ('low_time_middle', 12, 'nor does a class whose middle time is under this many seconds: a short pattern')
on conflict (key) do nothing;

create table records.low_times (
  run_uuid uuid primary key, time_sec numeric not null, middle numeric not null, is_on boolean not null default true, found_at timestamptz not null default now());
comment on table records.low_times is 'Runs whose printed time is too fast to be one: no place, no pay, and about half the middle time of the class. The pages show no seconds for them.';
alter table records.low_times enable row level security;
revoke all on records.low_times from public, anon, authenticated;

create function records.read_low_times() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer; s jsonb := (select jsonb_object_agg(key, value) from records.settings where key like 'low_time%');
begin
  drop table if exists pg_temp.low;
  create temp table low on commit drop as
  with fast as materialized (
    select r.row_uuid, r.source_event_id, r.class_name, r.time_sec, coalesce(r.payout, 0) = 0 and coalesce(r.place, '') !~ '[1-9]' bare from barrel_db.results r
    left join records.class_names m on m.platform = coalesce(r.source_platform, '') and m.printed_name = r.class_name
    where r.time_sec > 0 and r.time_sec < (s->>'low_time_under')::numeric and r.dup_reason is null and r.source_event_id is not null
      and coalesce(m.sport, 'Barrels') = 'Barrels' and coalesce(m.counts, 'Run') = 'Run'),
  mid as (
    select r.source_event_id, r.class_name, percentile_cont(0.5) within group (order by r.time_sec) middle
    from (select distinct source_event_id from fast where bare) e join barrel_db.results r using (source_event_id)
    where r.time_sec > 0 and r.time_sec < 90 and r.dup_reason is null group by 1, 2 having count(*) >= (s->>'low_time_class_runs')::int)
  select f.row_uuid, f.time_sec, round(m.middle::numeric, 3) middle from fast f join mid m on m.source_event_id = f.source_event_id and m.class_name is not distinct from f.class_name
  where f.bare and m.middle >= (s->>'low_time_middle')::numeric and f.time_sec * 100 < m.middle * (s->>'low_time_pct')::numeric;
  -- a line switched off by hand stays, so it is not found again
  delete from records.low_times t where t.is_on and not exists (select 1 from pg_temp.low l where l.row_uuid = t.run_uuid);
  insert into records.low_times as t (run_uuid, time_sec, middle) select * from pg_temp.low
    on conflict (run_uuid) do update set time_sec = excluded.time_sec, middle = excluded.middle where (t.time_sec, t.middle) is distinct from (excluded.time_sec, excluded.middle);
  select count(*) into n from records.low_times where is_on;
  return n;
end $f$;
revoke all on function records.read_low_times() from public, anon, authenticated;

do $do$
declare v text := pg_get_viewdef('barrel_db.results_money'::regclass); e text[]; shown text := 'coalesce(horsegpt_read.names_run_place(r.source_platform, r.place, r.time_sec), r.counts_as';
begin
  insert into records.fn_before (fn, body) values ('19 barrel_db.results_money', v);
  foreach e slice 1 in array array[
    ['            results.time_sec,', '            case when lt.run_uuid is null then results.time_sec end as time_sec,'],
    ['            results.go_round' || E'\n', '            results.go_round,' || E'\n            lt.run_uuid is not null as low_time\n'],
    ['FROM barrel_db.results' || E'\n', 'FROM barrel_db.results left join records.low_times lt on lt.run_uuid = results.row_uuid and lt.is_on' || E'\n'],
    ['END) AS counts_as' || E'\n', 'END) AS counts_as, x.low_time' || E'\n']] loop
    if length(v) - length(replace(v, e[1], '')) <> length(e[1]) then raise exception 'results_money is not the view this file knows: %', e[1]; end if;
    v := replace(v, e[1], e[2]);
  end loop;
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || v;
  perform records.edit_fn('public.horsegpt_results_for(text,text,text,text,integer,integer)', array[[shown || ')', shown || ', case when r.low_time then ''Time unclear'' end)']], '19');
  perform records.edit_fn('public.horsegpt_event_runs(text,text,text,integer,integer)', array[[shown || ')', shown || ', case when r.low_time then ''Time unclear'' end)']], '19');
  perform records.edit_fn('records.read_classes()', array[
    ['rules integer := records.read_class_rules();', 'rules integer := records.read_class_rules(); low integer := records.read_low_times();'],
    ['''class_rules'', rules)', '''class_rules'', rules, ''low_times'', low)']], '19');
  perform records.edit_fn('public.horsegpt_results_find(text,text)', array[
    ['from equine_db.results r where r.horse_id = h.id) results', 'from equine_db.results r where r.horse_id = h.id and r.status::text <> ''rejected'') results'],
    ['from equine_db.results r where r.horse_id = h.id) money', 'from equine_db.results r where r.horse_id = h.id and r.status::text <> ''rejected'') money'],
    ['and h.merged_into is null', 'and h.merged_into is null and (not exists (select 1 from equine_db.results r where r.horse_id = h.id)
       or exists (select 1 from equine_db.results r where r.horse_id = h.id and r.status::text <> ''rejected''))'],
    ['(select count(*) from equine_db.results r where r.rider_id = p.id)', '(select count(*) from equine_db.results r where r.rider_id = p.id and r.status::text <> ''rejected'')'],
    ['(select sum(r.payout) from equine_db.results r where r.rider_id = p.id)', '(select sum(r.payout) from equine_db.results r where r.rider_id = p.id and r.status::text <> ''rejected'')'],
    ['and p.merged_into is null', 'and p.merged_into is null and (not exists (select 1 from equine_db.results r where r.rider_id = p.id)
       or exists (select 1 from equine_db.results r where r.rider_id = p.id and r.status::text <> ''rejected''))'],
    ['and not horsegpt_read.names_no_person(b.rider_name) order', 'and not horsegpt_read.names_no_person(b.rider_name)
       and (b.results > 0 or exists (select 1 from barrel_db.results r where r.rider_key = b.rider_key)) order']], '19');
end $do$;
select records.read_low_times();
