-- The rest of the times that can't be a barrel run, after file 19. Three different causes:
-- 1. Not barrels at all. Mutton busting, chute dogging, hairpin, mystery events, target races and judged ranch classes stood as barrel racing, so a
--    score of 7 or 1.2 seconds off a target led the show. Their words now give them their own sport, and a judged class shows no seconds.
-- 2. Still too fast. No barrel pattern is run in under 8 seconds, whatever the line pays; and a run more than a quarter faster than the middle of its
--    class (half, when it was paid) is a timer that misfired. A place no longer saves a time.
-- 3. Italian championship lists print 10.000, 10.001 and so on as the order of finish, not a time.
-- Points beside a run also stop matching on a hidden time. Runs after 20261225_records_24_show_facts.sql, inside one transaction.
-- Undo: UNDO_20261225_records_25_other_times.sql.
set local statement_timeout = 0;

alter table records.class_words add column judged boolean not null default false;
comment on column records.class_words.judged is 'A sport scored by a judge: what its sheets print as a time is a score or a place.';
insert into records.class_words (id, part, value, words, not_when, rank, judged, note) values
  ('texas_barrels', 'sport', 'Texas barrels', '\mtexas barrels?\M|\mteens texas\M', null, 1, false, 'a shorter pattern'),
  ('figure_8', 'sport', 'Figure 8', '\mfigure ?-? ?8\M', null, 1, false, 'two barrels'),
  ('straight_away', 'sport', 'Straight-away barrels', '\mstr(aight)?\.? ?away\M|^straight$', null, 1, false, null),
  ('pumpkin_race', 'sport', 'Gymkhana game', '\mpumpkin (race|dash)\M', null, 1, false, 'one barrel, pick up a pumpkin'),
  ('fun_event', 'sport', 'Fun event', '\mfun event\M', null, 1, false, 'SGP prints Barrel Race in front of it, but it is a shorter game'),
  ('hairpin', 'sport', 'Hairpin', '\mhairpin\M', null, 80, false, null),
  ('mystery_event', 'sport', 'Mystery event', '\mmystery\M', null, 81, false, null),
  ('target_race', 'sport', 'Target race', '\mtarget\M', null, 82, false, 'the seconds are how far off the target time'),
  ('mutton_busting', 'sport', 'Mutton busting', '\mmutton bust', null, 83, false, null),
  ('chute_dogging', 'sport', 'Chute dogging', '\mchute dogging\M', null, 84, false, null),
  ('break_away', 'sport', 'Breakaway', '\mbreak[- ]away\M', null, 85, false, 'breakaway in two words'),
  ('speed_race', 'sport', 'Speed race', '\m(plug|speed) race\M', null, 86, false, null),
  ('gymkhana_game', 'sport', 'Gymkhana game', '\mduck (&|and|n) dive\M|\mbig o\M|\mtail ?spin\M|\mopen-end 8\M|\mwild lark\M|\mpolo turn\M|\megg race\M|\mbikes\M|\mcalf touch|\mobstacle|candy cane', null, 87, false, null),
  ('judged_class', 'sport', 'Judged class', '\mherd ?work\M|\mboxing\M|\mbox drive\M|\mtrail\M|\mreining\M|\mcutting\M|\mhalter\M|(over|under) (geldings|mares|stallions)|conf[io]rmation|\mhorse (rail|pleasure|schooling|ground handling)\M|\mlin rail\M|\m(cow|dry) work\M',
    '\mranch (reining|riding|trail|handling)\M', 88, true, null),
  ('split_part', 'counts', 'Part of a run', '\msplit timing (fastest|total)\M', null, 6, false, 'one part of the pattern, timed on its own');
update records.class_words set judged = true where id = 'ranch_horse';

insert into records.settings (key, value, note) values
  ('low_time_never', 8, 'no barrel pattern is run in fewer seconds than this, placed or paid or not'),
  ('low_time_paid_pct', 50, 'a paid run is only doubted under this percent of the middle time of its class') on conflict (key) do nothing;
update records.settings set value = 75, note = 'and only when it is under this percent of the middle time of its own class at that show (55 until file 25)' where key = 'low_time_pct';
insert into horsegpt_read.ent_time_rule (id, platform, low, high, whole_only, says, rank, is_on, note)
  values ('bpitaly_order', 'bpitaly', 10, 10.6, false, null, 13, true, 'championship lists: 10.000, 10.001 is the order of finish');
alter table records.low_times alter column middle drop not null;
insert into records.fn_before (fn, body) select '25 records.read_low_times()', pg_get_functiondef('records.read_low_times()'::regprocedure);

create or replace function records.read_low_times() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer; s jsonb := (select jsonb_object_agg(key, value) from records.settings where key like 'low_time%');
begin
  drop table if exists pg_temp.low;
  create temp table low on commit drop as
  with judged as materialized (select distinct value sport from records.class_words where part = 'sport' and judged and is_on),
  fast as materialized (
    select r.row_uuid, r.source_event_id, r.class_name, r.time_sec, coalesce(r.payout, 0) > 0 paid, m.go_round is not distinct from 'Average' average,
      m.sport in (select sport from judged) is true judged
    from barrel_db.results r left join records.class_names m on m.platform = coalesce(r.source_platform, '') and m.printed_name = r.class_name
    where r.time_sec > 0 and r.dup_reason is null and (m.sport in (select sport from judged)
      or (r.time_sec < (s->>'low_time_under')::numeric and coalesce(m.sport, 'Barrels') = 'Barrels' and coalesce(m.counts, 'Run') = 'Run'))),
  mid as (
    select r.source_event_id, r.class_name, percentile_cont(0.5) within group (order by r.time_sec) middle
    from (select distinct source_event_id from fast where not judged) e join barrel_db.results r using (source_event_id)
    where r.time_sec >= (s->>'low_time_never')::numeric and r.time_sec < 90 and r.dup_reason is null group by 1, 2 having count(*) >= (s->>'low_time_class_runs')::int)
  select f.row_uuid, f.time_sec, round(m.middle::numeric, 3) middle from fast f left join mid m on m.source_event_id = f.source_event_id and m.class_name is not distinct from f.class_name
  where f.judged or f.time_sec < (s->>'low_time_never')::numeric or (m.middle >= (s->>'low_time_middle')::numeric
    and ((f.average and not f.paid) or f.time_sec * 100 < m.middle * (s->>case when f.paid then 'low_time_paid_pct' else 'low_time_pct' end)::numeric));
  -- a line switched off by hand stays, so it is not found again
  delete from records.low_times t where t.is_on and not exists (select 1 from pg_temp.low l where l.row_uuid = t.run_uuid);
  insert into records.low_times as t (run_uuid, time_sec, middle) select * from pg_temp.low
    on conflict (run_uuid) do update set time_sec = excluded.time_sec, middle = excluded.middle where (t.time_sec, t.middle) is distinct from (excluded.time_sec, excluded.middle);
  select count(*) into n from records.low_times where is_on;
  return n;
end $f$;

select records.edit_fn('public.horsegpt_event_extra(text,text,text)', array[
  ['horsegpt_read.names_run_time(r.source_platform, r.time_sec) time_sec, max(r.points) points',
   'case when not exists (select 1 from records.low_times l where l.run_uuid = r.row_uuid and l.is_on) then horsegpt_read.names_run_time(r.source_platform, r.time_sec) end time_sec, max(r.points) points']], '25');

select records.read_class_names();
select records.read_low_times();
