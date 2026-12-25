-- WPRA's pages showed the money and no time. WPRA prints the time of every run and we hold it, but only as text: 441,000 lines since 2007 were saved
-- with the clock beside an empty time. So no best time counted them. This file reads the clock, and with it, from the lines we saved of WPRA's own pages:
--   the go-round, which was dropped: "2nd Go", "Average", "Round 5" (423,518 lines, each found on its own printed line);
--   the time and the pay of riders with two last names ("Rider Old - New - 16.932 - $294.00"): the reader took the second name for the time and lost the
--   pay. 178 lines of four riders, and 21 of them were hidden as doubles because nothing told them apart;
--   rounds that were hidden as doubles because the go-round was dropped: a rider who won rounds 2, 3 and 9 with the same clock and the same pay had one
--   of them on the page. 840 lines, $701,968.98, come back. The 57 that share their round with a line on the page stay hidden;
--   the second copy of the same runs. Since 2023 WPRA was loaded twice, and only most of the paid lines were ever joined: about 83,000 runs counted
--   twice, and each rodeo had two pages, neither of them whole. The older page now opens the whole one. The few lines only the second copy has stay on it.
-- A clock of 100 seconds or more is several runs added up or a code; it is read only when horsegpt_read.ent_time_rule says what it means.
-- One under 8 seconds is a misprint: records.read_low_times() already keeps it off the pages and out of the best times (setting low_time_never).
-- 0.000 stays empty: WPRA prints it for a scratched rider and for a no time alike.
-- Runs after 20261225_records_32_scored_sports.sql (33 may stand before or after it), inside one transaction. Undo: UNDO_20261225_records_34_wpra_times.sql.
set local statement_timeout = 0;
set local work_mem = '256MB';

insert into records.settings (key, value, note) values ('wpra_time_most', 100, 'a clock WPRA prints is a time under this many seconds; above it only when a no-time code says so');

create table records.wpra_lines (run_uuid uuid primary key, time_sec numeric, go_round text);
comment on table records.wpra_lines is 'What was read from WPRA''s printed line into a run that had it empty: the time, the go-round, or both. For the undo.';
create table records.wpra_copies (run_uuid uuid primary key, main_uuid uuid not null unique);
comment on table records.wpra_copies is 'Runs of the second WPRA load that stand on the first one''s page: same rodeo number, rider, horse, clock and pay, one for one.';
alter table records.wpra_lines enable row level security;
alter table records.wpra_copies enable row level security;
revoke all on records.wpra_lines, records.wpra_copies from public, anon, authenticated;

-- 1. each line beside the line WPRA printed
create temp table printed on commit drop as
with w as (select rodeo_label, start_date, class_name, rider, coalesce(place::text, '') place, coalesce(time_raw, '') clock,
    coalesce(records.seconds_of(replace(payoff::text, '$', '')), 0)::numeric(14, 2) pay, coalesce(go_label, substring(go_name_raw from ' - ([^-]+)$')) go,
    regexp_match(raw_line, '^(?:[0-9]+\.|--)\s*(.+?) - ([^-]+?) - ([0-9.,]+) *- *\$([0-9,.]+)\s*$') cut, file_id, row_number from raw.wpra_results),
  wn as (select w.*, row_number() over (partition by rodeo_label, start_date, class_name, rider, place, clock, pay order by file_id, row_number) nth from w),
  r as (select row_uuid, event_name, event_date, class_name, rider_name, coalesce(place, '') place, coalesce(time_raw, '') clock, coalesce(payout, 0)::numeric(14, 2) pay from barrel_db.results where source_platform = 'wpra.com'),
  rn as (select r.*, row_number() over (partition by event_name, event_date, class_name, rider_name, place, clock, pay order by row_uuid) nth from r)
select rn.row_uuid, nullif(btrim(wn.go), '') go, case when rn.clock ~ '[A-Za-z]' and wn.cut[2] = rn.clock then wn.cut end cut
from rn join wn on (wn.rodeo_label, wn.start_date::text, wn.class_name, wn.rider, wn.place, wn.clock, wn.pay, wn.nth) = (rn.event_name, rn.event_date, rn.class_name, rn.rider_name, rn.place, rn.clock, rn.pay, rn.nth);
create unique index on pg_temp.printed (row_uuid);
analyze pg_temp.printed;

-- 2. a line hidden as a double is one only if its round is the same too
insert into records.second_fixes (run_uuid, source, old, new)
select row_uuid, 'wpra_rounds', jsonb_build_object('dup_reason', dup_reason), jsonb_build_object('dup_reason', null) from (
  select r.row_uuid, r.dup_reason, p.cut, row_number() over (partition by r.event_name, r.event_date, r.class_name, r.rider_key, r.time_raw, p.go order by r.dup_reason nulls first, r.row_uuid) nth
  from pg_temp.printed p join barrel_db.results r using (row_uuid) where p.go is not null and r.rider_key <> '') x where nth = 1 and dup_reason = 'wpra_exact_dup' and cut is null;
update barrel_db.results r set dup_reason = null from records.second_fixes f where f.source = 'wpra_rounds' and f.run_uuid = r.row_uuid;

-- 3. the copies, on what both loads print
create temp table both_loads on commit drop as
select r.row_uuid, r.source_platform = 'wpra.com' main, coalesce(c.wpra_id, substring(r.source_event_id from '^wpra-[a-z]+-([0-9]+)$')) wpra_id, r.rider_key, coalesce(r.horse_key, '') horse,
  coalesce(round(records.seconds_of(r.time_raw), 3)::text, lower(btrim(r.time_raw)), '') clock, coalesce(r.payout, 0)::numeric(14, 2) pay, coalesce(r.class_name, '') cls
from barrel_db.results r left join horsegpt_read.ent_wpra_class c on r.source_platform = 'wpra.com' and c.raw_name = r.event_name and c.raw_date = r.event_date and c.class_name = r.class_name
where r.source_platform in ('wpra.com', 'WPRA') and r.dup_reason is null and r.rider_key <> '';
insert into records.wpra_copies (run_uuid, main_uuid)
with n as (select b.*, row_number() over (partition by main, wpra_id, rider_key, horse, clock, pay order by cls, row_uuid) nth from pg_temp.both_loads b where wpra_id is not null)
select w.row_uuid, m.row_uuid from n w join n m using (wpra_id, rider_key, horse, clock, pay, nth) where m.main and not w.main;

-- 4. two last names: the clock and the pay go where they belong
insert into records.second_fixes (run_uuid, source, old, new)
select r.row_uuid, 'wpra_two_names', jsonb_build_object('time_sec', r.time_sec, 'time_raw', r.time_raw, 'payout', r.payout, 'dup_reason', r.dup_reason),
  jsonb_build_object('time_sec', records.seconds_of(p.cut[3]), 'time_raw', p.cut[3], 'payout', coalesce(records.seconds_of(p.cut[4]), 0), 'dup_reason', r.dup_reason)
from pg_temp.printed p join barrel_db.results r using (row_uuid) where p.cut is not null;
-- a line hidden as a double is one only if its clock and pay are the same too
update records.second_fixes f set new = f.new || jsonb_build_object('dup_reason', null)
from (select r.row_uuid, row_number() over (partition by r.event_name, r.event_date, r.class_name, r.rider_key, r.place, x.new ->> 'time_raw', x.new ->> 'payout' order by r.dup_reason nulls first, r.row_uuid) nth
  from records.second_fixes x join barrel_db.results r on r.row_uuid = x.run_uuid where x.source = 'wpra_two_names') d
where d.row_uuid = f.run_uuid and d.nth = 1 and f.old ->> 'dup_reason' is not null;
update barrel_db.results r set time_sec = (f.new ->> 'time_sec')::numeric, time_raw = f.new ->> 'time_raw', payout = (f.new ->> 'payout')::numeric, dup_reason = f.new ->> 'dup_reason'
from records.second_fixes f where f.source = 'wpra_two_names' and f.run_uuid = r.row_uuid;

-- 5. the clock and the go-round of every other line
insert into records.wpra_lines (run_uuid, time_sec, go_round)
select * from (select r.row_uuid, case when r.time_sec is null and (x.t < (select value from records.settings where key = 'wpra_time_most') or (horsegpt_read.names_time_rule(r.source_platform, x.t)).says is not null) then x.t end t,
    case when r.go_round is null then p.go end go
  from barrel_db.results r cross join lateral (select records.seconds_of(r.time_raw) t) x left join pg_temp.printed p using (row_uuid) where r.source_platform in ('wpra.com', 'wpra.com_archive')) y
where y.t is not null or y.go is not null;
analyze records.wpra_lines;
update barrel_db.results r set time_sec = coalesce(l.time_sec, r.time_sec), go_round = coalesce(l.go_round, r.go_round) from records.wpra_lines l where l.run_uuid = r.row_uuid;

-- 6. a run counts once
create temp table moved on commit drop as select distinct r.source_event_id ref from records.wpra_copies c join barrel_db.results r on r.row_uuid = c.run_uuid;
update barrel_db.results r set dup_reason = 'wpra_copy' from records.wpra_copies c where c.run_uuid = r.row_uuid;

-- 7. one page for one rodeo. The second load's address opens the whole page, which also takes in the few lines only that load has
create index ent_event_second_wpra on horsegpt_read.ent_event (wpra_id) where not made;
create function horsegpt_read.one_page(p_src text, p_ref text) returns text language sql stable security definer set search_path to '' as $f$
  select coalesce((select e.event_ref from horsegpt_read.ent_event e where p_src = 'barrel' and e.made and e.event_ref = 'wpra-' || substring(p_ref from '^wpra-[a-z]+-([0-9]+)$')), p_ref) $f$;
comment on function horsegpt_read.one_page(text, text) is 'The page an event stands on: a rodeo WPRA was loaded for twice has one, whichever address is asked for.';
revoke all on function horsegpt_read.one_page(text, text) from public, anon, authenticated;
do $do$
declare f text; gate text := 'then raise exception ''not allowed'' using errcode = ''42501''; end if;';
begin
  foreach f in array array['public.horsegpt_event_get(text,text,text)', 'public.horsegpt_event_details(text,text,text)', 'public.horsegpt_event_counts(text,text,text)',
      'public.horsegpt_class_rules(text,text,text)', 'public.horsegpt_event_runs(text,text,text,integer,integer)'] loop
    perform records.edit_fn(f, array[[gate, gate || ' p_ref := horsegpt_read.one_page(p_src, p_ref);']], '34');
  end loop;
end $do$;
select records.edit_fn('horsegpt_read.names_event_rows(text)', array[['where c.wpra_id = substr(p_ref, 6) and r.source_event_id is null and r.source_platform = ''wpra.com'';',
  'where c.wpra_id = substr(p_ref, 6) and r.source_event_id is null and r.source_platform = ''wpra.com''
    union all select r.* from horsegpt_read.ent_event v join barrel_db.results_money r on r.source_event_id = v.event_ref and r.source_platform = v.platform
      where v.wpra_id = substr(p_ref, 6) and not v.made and v.platform = ''WPRA'';']], '34');

-- 8. what was counted from these lines is counted again
create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k)
  where k.k <> '' and (r.row_uuid in (select run_uuid from records.wpra_copies) or r.row_uuid in (select run_uuid from records.second_fixes where source in ('wpra_two_names', 'wpra_rounds')));
-- the undo of records_28 takes these old numbers back with its own
insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
select records.recount_touched();
select horsegpt_read.count_events(array(select ref from pg_temp.moved));
delete from horsegpt_read.ent_event e using pg_temp.moved m where e.event_ref = m.ref and not e.made and not exists (select 1 from horsegpt_read.barrel_events b where b.event_ref = e.event_ref);
select records.read_classes();
select horsegpt_read.names_events();
