-- A scratched horse never ran, but its line has no time, and a line with no time counts as a run and says "Ran" on the rider's, the horse's and the
-- show's page. About one in six also carries an office number for a time (999, 400) and says "No time". The sheets write it in the division column.
-- Such a line now says "Out" everywhere and is no run. A line with a place stays a run, whatever its division says: no line has both today.
-- Changes no result row. Runs after 20261225_records_28_show_sport.sql, inside one transaction. Undo: UNDO_20261225_records_29_scratched.sql.
set local statement_timeout = 0;

create table records.never_ran (division text primary key, note text not null);
comment on table records.never_ran is 'What a sheet writes in the division column, in capitals, for a horse that never ran.';
insert into records.never_ran values ('SCR', 'scratched'), ('NS', 'no show'), ('N/S', 'no show');
alter table records.never_ran enable row level security;
revoke all on records.never_ran from public, anon, authenticated;

do $do$
declare v text := pg_get_viewdef('barrel_db.results_money'::regclass); e text[]; f text; shown text := 'coalesce(horsegpt_read.names_run_place(r.source_platform, r.place, r.time_sec), r.counts_as';
begin
  insert into records.fn_before (fn, body) values ('29 view barrel_db.results_money', v);
  foreach e slice 1 in array array[
    ['COALESCE(NULLIF(m.counts, ''Run''::text),', 'coalesce(case when nr.division is not null and coalesce(x.place, '''') !~ ''[1-9]'' then ''Scratched'' end, nullif(m.counts, ''Run''),'],
    ['(ss.event_ref = x.source_event_id))));', '(ss.event_ref = x.source_event_id))))
      left join records.never_ran nr on nr.division = upper(btrim(x.division))']] loop
    if length(v) - length(replace(v, e[1], '')) <> length(e[1]) then raise exception 'results_money is not the view this file knows: %', e[1]; end if;
    v := replace(v, e[1], e[2]);
  end loop;
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || v;
  foreach f in array array['public.horsegpt_event_runs(text,text,text,integer,integer)', 'public.horsegpt_results_for(text,text,text,text,integer,integer)'] loop
    perform records.edit_fn(f, array[[shown, replace(shown, 'coalesce(', 'coalesce(case when r.counts_as = ''Scratched'' then ''Out'' end, ')]], '29');
  end loop;
end $do$;

create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r join records.never_ran n on n.division = upper(btrim(r.division))
  cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where r.dup_reason is null and k.k <> '';
-- the undo of records_28 takes these old numbers back with its own
insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t
  where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
select records.recount_touched();
select records.read_name_runs();
select records.read_pages();  -- the totals on their pages
