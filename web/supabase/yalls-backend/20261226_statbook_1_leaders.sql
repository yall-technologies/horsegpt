-- Who leads our barrel racing results of every year together: riders and horses by money counted, runs or class results. Runs on yalls-backend.
-- Reads the nightly totals (records.name_runs), so a leader's numbers are the ones on their own page. Changes no row.
-- p_skip: words that stand where a name should be. "horse" also drops "Horse 2"; a name without a letter is always dropped.
-- Undo: UNDO_20261226_statbook_1_leaders.sql. Bundle: bundle_20261226_statbook_1_leaders.yaml
begin;
create or replace function public.horsegpt_result_leaders(p_key text, p_kind text, p_by text, p_skip text[], p_limit integer)
returns table (ref text, name text, runs integer, class_results integer, money numeric, first_date date, last_date date)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  with first_ones as materialized ( -- the words are only checked on the first thousand, more than any list and its skipped names need
    select n.name_key, n.runs, n.class_results, n.money, n.first_date, n.last_date,
           case p_by when 'runs' then n.runs::numeric when 'class_results' then n.class_results::numeric else n.money end amount
      from records.name_runs n where n.kind = p_kind order by amount desc nulls last limit 1000),
  top as materialized (
    select f.* from first_ones f
     where f.name_key ~ '[[:alpha:]]' and not (btrim(regexp_replace(f.name_key, '[\s#.-]*\d+$', '')) = any (p_skip))
     order by f.amount desc nulls last, f.name_key limit least(greatest(p_limit, 1), 200))
  select t.name_key,
         coalesce(case when p_kind = 'horse' then (select r.horse_name from barrel_db.results r where r.horse_key = t.name_key and r.horse_name is not null limit 1)
                       else (select r.rider_name from barrel_db.results r where r.rider_key = t.name_key and r.rider_name is not null limit 1) end, t.name_key),
         t.runs, t.class_results, t.money, t.first_date, t.last_date
    from top t where t.amount > 0 order by t.amount desc, t.name_key;
end $$;
revoke all on function public.horsegpt_result_leaders(text, text, text, text[], integer) from public;
do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(r, 'public.horsegpt_run_counts(text, text, text, text[])', 'execute') then
      execute format('grant execute on function public.horsegpt_result_leaders(text, text, text, text[], integer) to %I', r);
    else
      execute format('revoke all on function public.horsegpt_result_leaders(text, text, text, text[], integer) from %I', r);
    end if;
  end loop;
end $$;
commit;
