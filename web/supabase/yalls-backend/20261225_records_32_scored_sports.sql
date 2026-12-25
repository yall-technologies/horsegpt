-- Bull riding is scored, the highest score wins, but the barrel sites print the score in the time column, so the pages said "78.000 s".
-- The number now shows as a score on the show's, the rider's and the horse's page: 160 lines at 3 shows, all SaddleBook.
-- Changes no result row and no count. Runs after 20261225_records_31_time_as_pay.sql, inside one transaction. Undo: UNDO_20261225_records_32_scored_sports.sql.
create table records.scored_sports (sport text primary key);
comment on table records.scored_sports is 'Sports whose number is a score, though a barrel site prints it in the time column.';
insert into records.scored_sports values ('Bull riding');
alter table records.scored_sports enable row level security;
revoke all on records.scored_sports from public, anon, authenticated;

do $do$
declare f text; clock text := 'horsegpt_read.names_run_time(r.source_platform, r.time_sec)'; judged text := 'exists (select 1 from records.scored_sports s where s.sport = r.sport)';
begin
  foreach f in array array['public.horsegpt_event_runs(text,text,text,integer,integer)', 'public.horsegpt_results_for(text,text,text,text,integer,integer)'] loop
    perform records.edit_fn(f, array[[clock || ', null::numeric', format('case when not %s then %s end, case when %s then nullif(r.time_sec, 0) end', judged, clock, judged)]], '32');
  end loop;
end $do$;
