-- yalls-backend fix 2026-12-16: program pages open by slug. Slugs use underscores (3_rivers_futurity), which the search
-- normalizer strips as LIKE wildcards, so /programs/<slug> showed "No program here". Exact slug match first; list cap 40 -> 60 (43 programs).
-- UNDO: re-run horsegpt_programs_find from 20261216_horsegpt_results_read.sql.
create or replace function public.horsegpt_programs_find(p_key text, p_q text)
returns table (slug text, name text, years text[], fee_items bigint, events bigint, payouts bigint)
language plpgsql stable security definer set search_path = '' as $$
declare q text := horsegpt_read.q(p_q);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  with progs as (
    select f.program_slug s, max(f.program) nm, array_agg(distinct f.year) yrs, count(*) n from barrel_db.incentive_rules_fees f group by 1)
  select p.s, p.nm, (select array_agg(y order by y desc) from unnest(p.yrs) y where y ~ '^\d{4}$'), p.n,
         (select count(*) from barrel_db.incentive_events e where e.program_slug = p.s),
         (select count(*) from barrel_db.incentive_payouts x where x.program_slug = p.s)
  from progs p where q = '' or p.s = lower(btrim(coalesce(p_q, ''))) or lower(p.nm) like '%' || q || '%' or p.s like '%' || q || '%'
  order by (p.s = lower(btrim(coalesce(p_q, '')))) desc, p.nm limit 60;
end $$;
