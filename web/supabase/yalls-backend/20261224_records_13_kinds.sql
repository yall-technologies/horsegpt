-- Not every row in the barrel results is a barrel race. Poles, ropings and flags stood there as barrel racing; practice runs (Exhibitions, and in
-- Brazil Test Horse, which the show rules say does not count as a run) and running orders were counted as races. records.class_names (file 8)
-- reads the sport and the kind out of each class name; here the view barrel_db.results_money gives them to every run. Pages still show every
-- run, now with the right label; race counts, sire counts and the money board leave them out. No result row changes.
-- Runs after 20261224_records_12_lines.sql, inside one transaction. Undo: UNDO_20261224_records_13_kinds.sql.
set local statement_timeout = 0;

-- Changes one function line by line; stops if a line is not there exactly once. The text before the change is kept for the undo.
create function records.edit_fn(p_fn text, p_edits text[], p_file text default '13') returns void language plpgsql set search_path to '' as $f$
declare d text := pg_get_functiondef(p_fn::regprocedure); e text[];
begin
  insert into records.fn_before (fn, body) values (p_file || ' ' || p_fn, d);
  foreach e slice 1 in array p_edits loop
    if length(d) - length(replace(d, e[1], '')) <> length(e[1]) then raise exception '% changed; edit this line by hand: %', p_fn, e[1]; end if;
    d := replace(d, e[1], e[2]);
  end loop;
  execute d;
end $f$;
revoke all on function records.edit_fn(text, text[], text) from public, anon, authenticated;

do $do$
declare v text := pg_get_viewdef('barrel_db.results_money'::regclass); race text := 'r.sport is null and r.counts_as is null';
  place text := 'horsegpt_read.names_run_place(r.source_platform, r.place, r.time_sec)'; labelled text := 'coalesce(' || place || ', r.counts_as)';
begin
  insert into records.fn_before (fn, body) values ('13 barrel_db.results_money', v);
  if v !~ 'go_round\s+FROM barrel_db.results\s+WHERE \(dup_reason IS NULL\);$' then raise exception 'results_money is not the view this file knows'; end if;
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as select x.*, nullif(m.sport, ''Barrels'') sport,
    -- a line with neither a time nor a place is only the order of go
    coalesce(nullif(m.counts, ''Run''), case when x.run_type = ''draw'' and x.time_sec is null and nullif(btrim(x.place), '''') is null then ''Running order'' end) counts_as
    from (' || rtrim(v, ';') || ') x left join records.class_names m on m.platform = coalesce(x.source_platform, '''') and m.printed_name = x.class_name';
  perform records.edit_fn('public.horsegpt_results_for(text,text,text,text,integer,integer)', array[
    ['''Barrel racing'', null::text, ' || place, 'coalesce(r.sport, ''Barrel racing''), null::text, ' || labelled]]);
  perform records.edit_fn('public.horsegpt_event_runs(text,text,text,integer,integer)', array[['r.go_round, ' || place, 'r.go_round, ' || labelled]]);
  perform records.edit_fn('public.horsegpt_sire_progeny(text,text)', array[['where lower(r.sire) = q and', 'where ' || race || ' and lower(r.sire) = q and']]);
  -- the boards and the event list also counted the copies the event page leaves out
  perform records.edit_fn('horsegpt_read.refresh_summaries_live()', array[
    ['from barrel_db.results r where r.source_event_id is not null', 'from barrel_db.results_money r where r.source_event_id is not null'],
    ['from barrel_db.results r left join horsegpt_read.ent_horse_part hp', 'from barrel_db.results_money r left join horsegpt_read.ent_horse_part hp'],
    ['where r.horse_key is not null and r.payout > 0', 'where ' || race || ' and r.horse_key is not null and r.payout > 0'],
    ['(select count(*) from barrel_db.results)', '(select count(*) from barrel_db.results_money r where ' || race || ')']]);
  perform records.edit_fn('records.recount_names()', array[
    ['count(r.row_uuid) n, count(distinct r.horse_key)', 'count(r.rider_key) n, count(distinct r.horse_key)'],
    ['count(r.row_uuid) n, count(distinct r.rider_key)', 'count(r.horse_key) n, count(distinct r.rider_key)'],
    ['left join barrel_db.results r on r.rider_key = t.k and r.dup_reason is null', 'left join barrel_db.results_money r on r.rider_key = t.k and ' || race],
    ['left join barrel_db.results r on r.horse_key = t.k and r.dup_reason is null', 'left join barrel_db.results_money r on r.horse_key = t.k and ' || race],
    ['select y.kind, y.k from records.run_adds a join', 'select y.kind, y.k from barrel_db.results_money r
        cross join lateral (values (''rider'', r.rider_key), (''horse'', r.horse_key)) y(kind, k) where not (' || race || ')
      union all select y.kind, y.k from records.run_adds a join']]);
end $do$;
select records.read_class_names();
