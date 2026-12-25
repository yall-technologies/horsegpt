-- A run without a time said "Ran", and often a clock reading beside it: the sheets write NT in the division column and keep the clock of the run.
-- 83,618 lines of eBarrelRacing carry such a code and no place; 44,963 of them say "No time" already because of an office number, so 38,655 change.
-- They now say "No time" on the show's, the rider's and the horse's page, a broken pattern too, and a disqualified one says "DQ". They stay runs.
-- A line with a place keeps its place, but 99 and 999 beside such a code are what offices typed for "none": those 1,330 lines said "99" as a place.
-- Runs after the website change that takes no best time from a line that says a word (web/lib/best-time.ts).
-- Changes no result row and no count. Runs after 20261225_records_29_scratched.sql, inside one transaction. Undo: UNDO_20261225_records_30_no_time.sql.
create table records.did_not_count (division text primary key, says text not null);
comment on table records.did_not_count is 'What a sheet writes in the division column, in capitals, for a run that did not count, and what the pages say for it.';
insert into records.did_not_count values ('NT', 'No time'), ('N/T', 'No time'), ('NO TIME', 'No time'), ('DQ', 'DQ'), ('BP', 'No time');
alter table records.did_not_count enable row level security;
revoke all on records.did_not_count from public, anon, authenticated;
create table records.no_places (place text primary key);
comment on table records.no_places is 'Numbers offices type as the place of a run that did not count. Only read on a line whose division is in records.did_not_count.';
insert into records.no_places values ('99'), ('999');
alter table records.no_places enable row level security;
revoke all on records.no_places from public, anon, authenticated;

do $do$
declare f text; shown text := 'horsegpt_read.names_run_place(r.source_platform, r.place, r.time_sec), r.counts_as';
begin
  foreach f in array array['public.horsegpt_event_runs(text,text,text,integer,integer)', 'public.horsegpt_results_for(text,text,text,text,integer,integer)'] loop
    perform records.edit_fn(f, array[[shown, 'horsegpt_read.names_run_place(r.source_platform, case when btrim(r.place) in (select n.place from records.no_places n) and exists '
      || '(select 1 from records.did_not_count w where w.division = upper(btrim(r.division))) then null else r.place end, r.time_sec), '
      || '(select w.says from records.did_not_count w where w.division = upper(btrim(r.division))), r.counts_as']], '30');
  end loop;
end $do$;
