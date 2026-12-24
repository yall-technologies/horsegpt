-- A no-time is not a best time. Barrel offices type a no-time or a penalty as a very large number (99.999, 777, 916.198), and some BBR
-- futurity sheets came in with another number standing in the time column. The pages read both as seconds. From here a run whose time meets
-- a line of ent_time_rule shows no seconds, and says "No time" when the line says so. The rows keep what the source printed (time_raw).
-- is_on = false on a line, or another number in it, changes the pages at once. Runs after file 17,
-- inside one transaction (psql --single-transaction). A run of 100 to 899 seconds that is not a known code keeps its seconds: it may be a small
-- child's real time, or a penalty added to one, and the source doesn't say which.
set local statement_timeout = 0;

create table if not exists horsegpt_read.ent_time_rule (
  id text primary key, platform text, low numeric not null, high numeric, whole_only boolean not null default false, says text, rank integer not null,
  is_on boolean not null default true, note text not null, row_uuid uuid not null default gen_random_uuid() unique);
comment on table horsegpt_read.ent_time_rule is 'Barrel times that are not seconds run. platform null = every source; the lowest rank that fits wins; says = the word shown when the source gave no place.';
alter table horsegpt_read.ent_time_rule enable row level security;
revoke all on horsegpt_read.ent_time_rule from public, anon, authenticated;
insert into horsegpt_read.ent_time_rule (id, platform, low, high, whole_only, says, rank, note) values
  ('bbr_slipped_low', 'BBR', 0.001, 11.999, true, null, 1, 'futurity sheets with the columns one off: the run time stands under points. Reload from the source to repair'),
  ('bbr_slipped_high', 'BBR', 31, null, true, null, 2, 'the same sheets, larger numbers'),
  ('code_77', null, 77.777, 77.777, false, 'No time', 3, 'a no-time code'),
  ('code_88', null, 88.888, 88.888, false, 'No time', 4, 'a no-time code'),
  ('code_99', null, 99, 100, false, 'No time', 5, '99.999, 99.99, 99 and 100 flat'),
  ('code_120', null, 120, 120, false, 'No time', 6, '120 flat, never paid'),
  ('code_two', null, 199.998, 199.998, false, 'No time', 7, 'two no-times added up'),
  ('code_three', null, 299.997, 299.997, false, 'No time', 8, 'three no-times added up'),
  ('code_whole', null, 200, 899, true, 'No time', 9, 'flat numbers such as 400, 600, 777 and 888'),
  ('code_888', null, 888.888, 888.888, false, 'No time', 10, 'a no-time code'),
  ('code_777', null, 777.777, 777.777, false, 'No time', 11, 'a no-time code'),
  ('no_time', null, 900, null, false, 'No time', 12, '999 is a code; 9xx.xxx reads as a time with a penalty added')
on conflict (id) do nothing;

create or replace function horsegpt_read.names_time_rule(p_platform text, p_time numeric) returns horsegpt_read.ent_time_rule
language sql stable set search_path to '' as $f$
  select t.* from horsegpt_read.ent_time_rule t where t.is_on and (t.platform is null or t.platform = p_platform)
    and p_time >= t.low and (t.high is null or p_time <= t.high) and (not t.whole_only or p_time = trunc(p_time)) order by t.rank limit 1 $f$;
create or replace function horsegpt_read.names_run_time(p_platform text, p_time numeric) returns numeric language sql stable set search_path to '' as $f$
  select case when (horsegpt_read.names_time_rule(p_platform, p_time)).id is null then p_time end $f$;
create or replace function horsegpt_read.names_run_place(p_platform text, p_place text, p_time numeric) returns text language sql stable set search_path to '' as $f$
  select coalesce(nullif(btrim(p_place), ''), (horsegpt_read.names_time_rule(p_platform, p_time)).says) $f$;
revoke all on function horsegpt_read.names_time_rule(text, numeric), horsegpt_read.names_run_time(text, numeric), horsegpt_read.names_run_place(text, text, numeric)
  from public, anon, authenticated;

do $do$
declare e text[]; res text := 'public.horsegpt_results_for(text,text,text,text,integer,integer)'; ev text := 'public.horsegpt_event_results(text,text,text)';
  more text := 'public.horsegpt_event_extra(text,text,text)'; pl text := 'horsegpt_read.names_run_place(r.source_platform, r.place, r.time_sec)';
  tm text := 'horsegpt_read.names_run_time(r.source_platform, r.time_sec)';
begin
  foreach e slice 1 in array array[
    [res, '''Barrel racing'', null::text, r.place, r.time_sec,', '''Barrel racing'', null::text, ' || pl || ', ' || tm || ','],
    [ev, 'select r.class_name, null::text, r.place, case', 'select r.class_name, null::text, ' || pl || ', case'],
    [ev, 'r.time_sec, null::numeric,', tm || ', null::numeric,'],
    -- points are matched to a run by rider and time, so they carry the same time; a run time standing under points is not points
    [more, 'select r.rider_key, r.time_sec, max(r.points) points', 'select r.rider_key, ' || tm || ' time_sec, max(r.points) points'],
    [more, 'and r.points is not null' || E'\n    group by r.rider_key, r.time_sec limit', 'and r.points is not null'
      || E'\n      and not exists (select 1 from horsegpt_read.names_time_rule(r.source_platform, r.time_sec) t where t.id is not null and t.says is null)'
      || E'\n    group by 1, 2 limit']
  ] loop
    if position(e[3] in pg_get_functiondef(e[1]::regprocedure)) = 0 then
      perform horsegpt_read.names_edit(e[1], e[2], e[3]);
      insert into horsegpt_read.ent_fn_line (fn, old_text, new_text) values (e[1], e[2], e[3]);
    end if;
  end loop;
end $do$;
