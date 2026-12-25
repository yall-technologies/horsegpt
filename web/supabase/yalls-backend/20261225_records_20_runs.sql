-- One run can count in several classes: the rider pays each class and is paid by each (NBHA rulebook 2024, Section B, rule 8a). So money adds up over
-- every class, but the lines are not runs. Here every barrel rider and horse gets both numbers. One run = the same show, rider, horse and time to the
-- thousandth, whatever the class, and a line printed twice is still one run; web/lib/same-run.ts counts the same way. A line with no time, or with no
-- show, can't be matched to another and counts as one run. Practice, poles and running orders count in neither.
-- Changes no result row. Runs after 20261225_records_19_leftovers.sql, inside one transaction. Undo: UNDO_20261225_records_20_runs.sql.
set local statement_timeout = 0;

create table records.name_runs (
  kind text not null check (kind in ('rider', 'horse')), name_key text not null, runs integer not null, class_results integer not null, money numeric not null,
  first_date date, last_date date, primary key (kind, name_key));
comment on table records.name_runs is 'Runs and class results of every barrel rider and horse, read again every night. name_key = the ref the results pages use.';
alter table records.name_runs enable row level security;
revoke all on records.name_runs from public, anon, authenticated;

create function records.read_name_runs() returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer;
begin
  drop table if exists pg_temp.one_run;
  create temp table one_run on commit drop as
  select x.rider_key, x.horse_key, x.t, count(*)::int lines, min(x.d) d1, max(x.d) d2, sum(x.pay) pay from (
    select r.rider_key, case when r.horse_key <> '' then coalesce(p.main_ref, r.horse_key) end horse_key, coalesce(r.source_event_id, horsegpt_read.names_event_ref(r.event_name, r.event_date)) ev,
      case when r.time_sec > 0 and not exists (select 1 from horsegpt_read.ent_time_rule t where t.is_on and (t.platform is null or t.platform = r.source_platform)
        and r.time_sec >= t.low and (t.high is null or r.time_sec <= t.high) and (not t.whole_only or r.time_sec = trunc(r.time_sec))) then round(r.time_sec, 3) end t, horsegpt_read.d(r.event_date) d,
      case when r.payout > 0 and coalesce(r.payout_currency, 'USD') = 'USD' and not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout) then r.payout else 0 end pay
    from barrel_db.results_money r left join horsegpt_read.ent_horse_part p on p.horse_key = r.horse_key and p.rider_key = r.rider_key
    where r.sport is null and r.counts_as is null) x
  group by x.ev, x.rider_key, x.horse_key, x.t;
  analyze pg_temp.one_run;
  -- lines that can't be matched fall in groups of their own kind: no time
  delete from records.name_runs;
  insert into records.name_runs (kind, name_key, runs, class_results, money, first_date, last_date)
  select z.kind, z.k, sum(case when o.t is null then o.lines else 1 end), sum(o.lines), sum(o.pay), min(o.d1), max(o.d2)
  from pg_temp.one_run o cross join lateral (values ('rider', o.rider_key), ('horse', o.horse_key)) z(kind, k) where z.k <> '' group by 1, 2;
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function records.read_name_runs() from public, anon, authenticated;

-- Both numbers for up to 200 names at once. p_src 'barrel': the refs of the results pages. 'page': horse or person pages; a page that lists several
-- barrel names answers with its longest list, because the same run can stand in two lists.
create function public.horsegpt_run_counts(p_key text, p_kind text, p_src text, p_refs text[])
returns table (ref text, runs integer, class_results integer) language plpgsql stable security definer set search_path to '' as $f$
declare refs text[] := p_refs[1:200];
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src = 'barrel' then
    return query select n.name_key, n.runs, n.class_results from records.name_runs n where n.kind = p_kind and n.name_key = any (refs);
  elsif p_src = 'page' then
    return query select distinct on (x.slug) x.slug, n.runs, n.class_results from (
        select g.s slug, e.sources from unnest(refs) g(s) join horsegpt_read.ent_person e on p_kind = 'rider' and e.slug = any (horsegpt_read.names_group(g.s))
        union all select h.slug, h.sources from horsegpt_read.ent_horse h where p_kind = 'horse' and h.slug = any (refs)) x
      cross join lateral jsonb_array_elements_text(case when jsonb_typeof(x.sources -> 'barrel') = 'array' then x.sources -> 'barrel' else '[]' end) k(v)
      join records.name_runs n on n.kind = p_kind and n.name_key = k.v order by x.slug, n.class_results desc, n.runs desc;
  end if;
end $f$;
revoke all on function public.horsegpt_run_counts(text, text, text, text[]) from public, authenticated;
grant execute on function public.horsegpt_run_counts(text, text, text, text[]) to anon, service_role;
comment on function public.horsegpt_run_counts(text, text, text, text[]) is 'Runs and class results of barrel riders or horses, by results ref or by page.';

select records.edit_fn('records.read_classes()', array[
  ['low integer := records.read_low_times();', 'low integer := records.read_low_times(); runs integer := records.read_name_runs();'],
  ['''low_times'', low)', '''low_times'', low, ''name_runs'', runs)']], '20');
select records.read_name_runs();
