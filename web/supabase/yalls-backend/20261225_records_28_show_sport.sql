-- A show's sport is read from its class names, and some sheets print "Barrel Race - Open" over a breakaway roping or a pole night. Only the show's own name
-- says what it was: a breakaway of 1,277 lines stood as a barrel race, its money and its runs of 3 seconds on barrel riders' pages.
-- 1. A show whose name says one sport, and not barrels, is that sport once a second sign agrees: its times (records.show_sport_proofs), or most of its
--    lines already saying the same sport. A name alone changes nothing: "Goofy Goat" is a barrel race. records.show_sports lists them; is_on = false on
--    a line gives the show back to barrels, at the next nightly run. Classes that name another sport keep their own, and so does a barrel race run at
--    such a show: a class whose own times are barrel times (show_sports.barrels lists them).
-- 2. The event page gets the class names behind each sport, so a barrel race no longer leads with a roping time from the same weekend.
-- Changes no result row. Runs after 20261225_records_27_pulled_results.sql, inside one transaction. Undo: UNDO_20261225_records_28_show_sport.sql.
set local statement_timeout = 0;

create table records.show_sport_proofs (
  sport text primary key, under numeric, under_pct integer, middle_from numeric, barrels_from numeric, note text not null,
  check ((under is not null and under_pct is not null) or middle_from is not null));
comment on table records.show_sport_proofs is 'What the times of a show have to look like before its name alone makes it another sport.';
comment on column records.show_sport_proofs.barrels_from is 'A class of the show that says no sport, and that these signs don''t fit, is a barrel race when its middle time is at least this. Empty: whenever they don''t fit.';
insert into records.show_sport_proofs values
  ('Breakaway', 8, 25, null, 15, 'at least this percent of the timed lines are under this many seconds; no barrel run is, and a miss adds 10'),
  ('Poles', null, null, 19, null, 'the middle time is at least this many seconds; barrel races named after their poles stand near 16');
insert into records.settings (key, value, note) values
  ('show_sport_runs', 5, 'a show with fewer timed lines than this proves nothing by its times'),
  ('show_sport_pct', 75, 'or at least this percent of the lines of the show already say the sport in their class name') on conflict (key) do nothing;

create table records.show_sports (
  platform text not null, event_ref text not null, sport text not null, why text not null, barrels text[] not null default '{}', is_on boolean not null default true,
  counted text, found_at timestamptz not null default now(), primary key (platform, event_ref));
comment on table records.show_sports is 'Shows that are not barrel races though their class names don''t say so. barrels are its classes that are one all the same. counted is what the runs and money were last counted by.';
create table records.show_sport_names (kind text not null, name_key text not null, primary key (kind, name_key));
comment on table records.show_sport_names is 'Riders and horses whose old numbers in records.name_counts were first kept because of a show''s sport. For the undo.';
insert into records.class_words (id, part, value, words, rank, note) values ('bi_wrangle', 'sport', 'Bi-wrangle', '\mbi-?wrangle\M', 89, 'a team game; it stood between the classes of a pole night');
alter table records.show_sport_proofs enable row level security;
alter table records.show_sports enable row level security;
alter table records.show_sport_names enable row level security;
revoke all on records.show_sport_proofs, records.show_sports, records.show_sport_names from public, anon, authenticated;

-- answers the shows whose sport is not the one they were last counted by
create function records.read_show_sports() returns text[] language plpgsql security definer set search_path to '' set work_mem to '128MB' as $f$
declare gone text[]; changed text[]; s jsonb := (select jsonb_object_agg(key, value) from records.settings where key like 'show_sport%');
begin
  drop table if exists pg_temp.found_sports;
  create temp table found_sports on commit drop as
  with named as materialized (
    select coalesce(source_platform, '') platform, source_event_id ref, string_agg(distinct event_name, ' / ') said from barrel_db.results
    where dup_reason is null and source_event_id is not null and event_name is not null group by 1, 2),
  words as materialized (select distinct said from named),
  one as (
    select h.said, min(h.value) sport from (
      select w.value, x.said from records.class_words w cross join lateral (
        select said from words where said ~* w.words and (w.not_when is null or said !~* w.not_when) offset 0) x where w.part = 'sport' and w.is_on) h
    group by 1 having count(distinct h.value) = 1 and min(h.value) <> 'Barrels'),
  shows as (
    select n.platform, n.ref, o.sport, count(*) lines, count(*) filter (where m.sport = o.sport) same,
      count(*) filter (where coalesce(m.sport, 'Barrels') = 'Barrels') unsaid, count(*) filter (where r.time_sec > 0 and r.time_sec < 90) timed,
      count(*) filter (where r.time_sec > 0 and r.time_sec < p.under) fast, percentile_cont(0.5) within group (order by r.time_sec) filter (where r.time_sec > 0 and r.time_sec < 90) middle
    from one o join named n using (said) join barrel_db.results r on r.source_event_id = n.ref and coalesce(r.source_platform, '') = n.platform and r.dup_reason is null
    left join records.class_names m on m.platform = n.platform and m.printed_name = r.class_name left join records.show_sport_proofs p on p.sport = o.sport group by 1, 2, 3)
  select w.platform, w.ref, w.sport, '{}'::text[] barrels, case when w.same * 100 >= w.lines * (s->>'show_sport_pct')::numeric then 'classes' else 'times' end why
  from shows w left join records.show_sport_proofs p using (sport)
  where w.unsaid > 0 and (w.same * 100 >= w.lines * (s->>'show_sport_pct')::numeric
    or w.timed >= (s->>'show_sport_runs')::int and (w.fast * 100 >= w.timed * p.under_pct or w.middle >= p.middle_from));
  -- a class that says barrels and whose own times don't fit the sport is a barrel race, and then so is each one there that says barrels and has no times.
  -- One that says nothing needs enough barrel times of its own; it follows a sport whose times we have no signs for
  update pg_temp.found_sports f set barrels = x.names from (
    select c.platform, c.ref, array_agg(c.name order by c.name) names from (
      select k.*, bool_or(k.says and k.timed > 0 and not k.fits) over (partition by k.platform, k.ref) mixed from (
        select t.platform, t.ref, t.name, t.says, t.timed, t.middle, p.barrels_from, p.sport is not null known, p.sport is not null and coalesce(t.fast * 100 >= t.timed * p.under_pct, t.middle >= p.middle_from, false) fits
        from (select g.platform, g.ref, g.sport, coalesce(r.class_name, '') name, bool_or(m.sport is not null) says, count(*) filter (where r.time_sec > 0 and r.time_sec < 90) timed,
            count(*) filter (where r.time_sec > 0 and r.time_sec < q.under) fast, percentile_cont(0.5) within group (order by r.time_sec) filter (where r.time_sec > 0 and r.time_sec < 90) middle
          from pg_temp.found_sports g join barrel_db.results r on r.source_event_id = g.ref and coalesce(r.source_platform, '') = g.platform and r.dup_reason is null
          left join records.class_names m on m.platform = g.platform and m.printed_name = r.class_name left join records.show_sport_proofs q on q.sport = g.sport
          where coalesce(m.sport, 'Barrels') = 'Barrels' group by 1, 2, 3, 4) t left join records.show_sport_proofs p on p.sport = t.sport) k) c
    where case when c.says then case when c.timed > 0 then not c.fits else c.mixed end
      else c.known and c.timed >= (s->>'show_sport_runs')::int and not c.fits and c.middle >= coalesce(c.barrels_from, 0) end group by 1, 2) x
  where (x.platform, x.ref) = (f.platform, f.ref);
  -- a show switched off by hand stays, so it is not found again
  with d as (delete from records.show_sports t where t.is_on and not exists (select 1 from pg_temp.found_sports f where (f.platform, f.ref) = (t.platform, t.event_ref)) returning event_ref)
  select array_agg(event_ref) into gone from d;
  insert into records.show_sports as t (platform, event_ref, sport, barrels, why) select * from pg_temp.found_sports
    on conflict (platform, event_ref) do update set sport = excluded.sport, barrels = excluded.barrels, why = excluded.why
    where (t.sport, t.barrels, t.why) is distinct from (excluded.sport, excluded.barrels, excluded.why);
  with u as (update records.show_sports set counted = case when is_on then concat_ws(' but ', sport, nullif(barrels, '{}')::text) end
      where counted is distinct from case when is_on then concat_ws(' but ', sport, nullif(barrels, '{}')::text) end returning event_ref)
  select array_agg(event_ref) into changed from u;
  return coalesce(gone, '{}') || coalesce(changed, '{}');
end $f$;

-- the riders and horses of these shows are counted again, and so are the shows
create function records.recount_shows(p_refs text[]) returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  if cardinality(p_refs) = 0 then return 0; end if;
  drop table if exists pg_temp.touched;
  create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r
    cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where r.source_event_id = any (p_refs) and r.dup_reason is null and k.k <> '';
  insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t
    where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
  n := records.recount_touched();
  perform horsegpt_read.count_events(p_refs);
  return n;
end $f$;
revoke all on function records.read_show_sports(), records.recount_shows(text[]) from public, anon, authenticated;

do $do$
declare v text := pg_get_viewdef('barrel_db.results_money'::regclass); e text[]; body text := pg_get_functiondef('public.horsegpt_event_counts(text,text,text)'::regprocedure);
  known text := $x$coalesce((select s.sport from records.show_sports s where s.is_on and s.barrels = '{}' and (s.platform, s.event_ref) = (coalesce(b.platform, ''), b.event_ref)), 'Barrel racing')$x$;
begin
  insert into records.fn_before (fn, body) values ('28 view barrel_db.results_money', v), ('28 counts public.horsegpt_event_counts', body);
  foreach e slice 1 in array array[
    ['NULLIF(m.sport, ''Barrels''::text) AS sport', 'coalesce(nullif(m.sport, ''Barrels''), case when coalesce(x.class_name, '''') <> all (ss.barrels) then ss.sport end) as sport'],
    ['(m.printed_name = x.class_name))));', '(m.printed_name = x.class_name))))
      left join records.show_sports ss on ss.is_on and ss.platform = coalesce(x.source_platform, '''') and ss.event_ref = x.source_event_id']] loop
    if length(v) - length(replace(v, e[1], '')) <> length(e[1]) then raise exception 'results_money is not the view this file knows: %', e[1]; end if;
    v := replace(v, e[1], e[2]);
  end loop;
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || v;

  foreach e slice 1 in array array[
    ['class_results integer)', 'class_results integer, classes text[])'],
    ['count(*)::integer from (', 'count(*)::integer, array_agg(distinct x.cls) from ('],
    ['r.counts_as c, r.rider_key,', 'r.counts_as c, coalesce(r.class_name, '''') cls, r.rider_key,']] loop
    if length(body) - length(replace(body, e[1], '')) <> length(e[1]) then raise exception 'horsegpt_event_counts changed: %', e[1]; end if;
    body := replace(body, e[1], e[2]);
  end loop;
  drop function public.horsegpt_event_counts(text, text, text);  -- one more column can't be added in place
  execute body;

  perform records.edit_fn('public.horsegpt_event_get(text,text,text)', array[['v.venue, ''Barrel racing''::text, b.results', 'v.venue, ' || known || ', b.results']], '28');
  perform records.edit_fn('public.horsegpt_events_find(text,text,text,integer,text,integer)', array[['b.state, ''Barrel racing'',', 'b.state, ' || known || ',']], '28');
  perform records.edit_fn('records.read_low_times()', array[['coalesce(m.counts, ''Run'') = ''Run'')', 'coalesce(m.counts, ''Run'') = ''Run''
        and not exists (select 1 from records.show_sports w where w.is_on and w.platform = coalesce(r.source_platform, '''') and w.event_ref = r.source_event_id
          and coalesce(r.class_name, '''') <> all (w.barrels)))']], '28');
  perform records.edit_fn('records.read_classes()', array[
    ['low integer := records.read_low_times();', 'shows integer := records.recount_shows(records.read_show_sports()); low integer := records.read_low_times();'],
    ['''low_times'', low', '''shows_recounted'', shows, ''low_times'', low']], '28');
  perform records.edit_fn('records.add_pulled()', array[['perform horsegpt_read.count_events(refs);', 'perform horsegpt_read.count_events(refs);
    perform records.recount_shows(records.read_show_sports());']], '28');
end $do$;
revoke all on function public.horsegpt_event_counts(text, text, text) from public, authenticated;
grant execute on function public.horsegpt_event_counts(text, text, text) to anon, service_role;
comment on function public.horsegpt_event_counts(text, text, text) is 'One event''s runs, class results and class names for each sport, practice apart (counts_as says what kind).';

select records.read_class_names();
select records.recount_shows(records.read_show_sports() || array(select distinct r.source_event_id from barrel_db.results r
  join records.class_names m on m.platform = coalesce(r.source_platform, '') and m.printed_name = r.class_name where m.sport = 'Bi-wrangle' and r.dup_reason is null and r.source_event_id is not null));
select records.read_low_times();
select records.read_name_runs();
select records.read_pages();  -- the totals on their pages
