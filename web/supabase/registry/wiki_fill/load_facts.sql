-- Wiki bulk fill loader (HorseGPT APP). usage: pg_app.sh -v lim=N -f load_facts.sql < file.csv
-- Rows go in one by one through horsegpt.svc_fact_record_db (keeps every wiki trust rule: trust 3/4 only,
-- producer source, merges/disputes decided by svc_fact_record). Commits every 2,000 rows. Temp table only (no schema change).
-- UNDO: update horsegpt.known_facts set status='retired' where created_via='producer' and created_at >= '<run start>'
--       (or delete those rows; see run log for start time).
set statement_timeout = 0;
create temp table wf (kind text, subject text, field text, value text, as_of date, url text, trust smallint, cls text, path text);
\copy wf from pstdin csv header
alter table wf add column n bigserial;
select set_config('wf.lim', :'lim', false);
select now() as run_start, count(*) as rows_in from wf;
do $$
declare r record; i int := 0; c_new int := 0; c_other int := 0; c_bad int := 0; o text; lim int := current_setting('wf.lim')::int;
begin
  for r in select * from wf where n <= lim order by n loop
    begin
      select x.outcome into o from horsegpt.svc_fact_record_db(r.kind, r.subject, r.field, r.value, null, r.as_of,
        r.url, null, r.trust, r.cls, r.path, null) x;
    exception when others then o := 'skipped: ' || sqlerrm; c_bad := c_bad + 1;
      if c_bad <= 5 then raise notice 'skip row %: %', r.n, sqlerrm; end if;
    end;
    i := i + 1;
    if o in ('new', 'inserted', 'created') then c_new := c_new + 1; else c_other := c_other + 1; end if;
    if i % 2000 = 0 then commit; raise notice '% rows, % new', i, c_new; end if;
  end loop;
  raise notice 'DONE % rows, % new, % other (incl % skipped)', i, c_new, c_other, c_bad;
end $$;
