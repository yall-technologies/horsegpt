-- An event page showed at most 2,000 runs and never said so (212 events are longer), and no division, so the winners of 1D and 3D both read "1st".
-- horsegpt_event_runs() answers in pages, says how many runs there are in all, and gives the division and go-round. It is made from the live text of
-- horsegpt_event_results() line by line and stops if a line is not found exactly once; the old name then only calls the new one.
-- Runs after 20261224_records_9_pages.sql (its columns) and the names files, inside one transaction. Undo: UNDO_20261224_records_11_event_runs.sql.
set local statement_timeout = 0;

create table records.fn_before (fn text primary key, body text not null, saved_at timestamptz not null default now());
comment on table records.fn_before is 'A function as it stood before a records file changed it, so the undo can put back exactly that.';
alter table records.fn_before enable row level security;
revoke all on records.fn_before from public, anon, authenticated;
insert into records.fn_before (fn, body) select x.fn, pg_get_functiondef(x.fn::regprocedure)
  from (values ('public.horsegpt_event_results(text,text,text)'), ('horsegpt_read.names_event_rows(text)')) x(fn);
insert into records.fn_before (fn, body) values ('barrel_db.results_money', pg_get_viewdef('barrel_db.results_money'::regclass));

do $do$
declare v text := pg_get_viewdef('barrel_db.results_money'::regclass); d text; e text[]; place text := $x$case when r.place ~ '^\d{1,4}$' then r.place::int end$x$;
begin
  if (length(v) - length(replace(v, E'dup_reason\n', ''))) <> length(E'dup_reason\n') then raise exception 'results_money is not the view this file knows'; end if;
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || replace(v, E'dup_reason\n', E'dup_reason,\n    division,\n    go_round\n');
  d := pg_get_functiondef('public.horsegpt_event_results(text,text,text)'::regprocedure);
  foreach e slice 1 in array array[
    ['FUNCTION public.horsegpt_event_results(p_key text, p_src text, p_ref text)',
     'FUNCTION public.horsegpt_event_runs(p_key text, p_src text, p_ref text, p_limit integer DEFAULT 500, p_offset integer DEFAULT 0)'],
    ['money numeric, source_url text)', 'money numeric, source_url text, division text, total bigint)'],
    [E'r.time_sec, r.score, r.payout, r.source_url\n', E'r.time_sec, r.score, r.payout, r.source_url, null::text, count(*) over ()\n'],
    ['order by 1, 2, r.place nulls last limit 2000', 'order by 1, 2, r.place nulls last, r.id limit least(greatest(p_limit, 1), 2000) offset greatest(p_offset, 0)'],
    ['r.class_name, null::text, ', 'r.class_name, r.go_round, '],
    ['else r.payout end, r.source_url', 'else r.payout end, r.source_url, r.division, r.total_runs'],
    ['from horsegpt_read.names_event_rows(p_ref) r left join', 'from (select r.*, count(*) over () total_runs from horsegpt_read.names_event_rows(p_ref) r
      order by r.class_name, r.division, ' || place || ' nulls last, r.time_sec nulls last, r.rider_key, r.horse_key, r.source_result_id, r.payout
      limit least(greatest(p_limit, 1), 2000) offset greatest(p_offset, 0)) r left join'],
    ['order by r.class_name, ' || place || ' nulls last, r.time_sec nulls last limit 2000',
     'order by r.class_name, r.division, ' || place || ' nulls last, r.time_sec nulls last, r.rider_key, r.horse_key, r.source_result_id, r.payout'],
    ['return query select * from (', 'return query select u.*, null::text, count(*) over () from ('],
    ['order by 1, 2, 4 nulls last limit 2000', 'order by 1, 2, 4 nulls last, 7, 8, 9, 10, 11 limit least(greatest(p_limit, 1), 2000) offset greatest(p_offset, 0)']] loop
    if (length(d) - length(replace(d, e[1], ''))) <> length(e[1]) then raise exception 'not found exactly once: %', e[1]; end if;
    d := replace(d, e[1], e[2]);
  end loop;
  execute d;
end $do$;
revoke all on function public.horsegpt_event_runs(text, text, text, integer, integer) from public, authenticated;
grant execute on function public.horsegpt_event_runs(text, text, text, integer, integer) to anon, service_role;
comment on function public.horsegpt_event_runs(text, text, text, integer, integer) is 'One event''s runs, a page at a time, with how many there are in all.';

create or replace function public.horsegpt_event_results(p_key text, p_src text, p_ref text)
returns table (class_name text, go_round text, place text, place_n integer, horse text, horse_ref text, rider text, rider_ref text, time_sec numeric, score numeric,
  money numeric, source_url text) language sql stable security definer set search_path to '' as $f$
  select r.class_name, r.go_round, r.place, r.place_n, r.horse, r.horse_ref, r.rider, r.rider_ref, r.time_sec, r.score, r.money, r.source_url
  from public.horsegpt_event_runs(p_key, p_src, p_ref, 2000, 0) r $f$;
