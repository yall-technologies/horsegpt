-- HorseGPT Wave 4 read functions in yalls-backend (wrzrymnfrtfskgvzbkwh): stallions, incentives, sale results, name check.
-- Needs 20261215_horsegpt_read_lookup.sql first (schema horsegpt_read, horsegpt_read.ok(p_key)).
-- Adds: 4 private views and 3 small helpers inside the private schema horsegpt_read (no grants on them),
--       and 10 key-gated read functions in public (execute granted to anon only, like the first three).
-- Changes NO existing table, view, function, setting or row. Reads only:
--   barrel_db.incentive_stallion_enrollments, barrel_db.stallion_incentive_enrollment, roping_db.stallion_enrollments,
--   barrel_db.incentive_foals, roping_db.nominated_foals, barrel_db.incentive_payouts_clean, roping_db.incentive_payouts,
--   barrel_db.incentive_rules_fees, barrel_db.sale_results, barrel_db.sale_results_fasigtipton,
--   barrel_db.sale_results_keeneland, raw.allbreed_identity.
-- Never returned: owner, owner_or_nominator, nominator, breeder, rider, consignor, buyer, buyer_state, notes.
-- Fee "detail" text has email addresses and phone numbers masked.
-- Undo: UNDO_registry_wave4_reads.sql
-- Run as the database owner (postgres) in one go (about 20 KB).

-- ---------------------------------------------------------------------------
-- 0. helpers (private; inlined into the queries, no security definer)
-- ---------------------------------------------------------------------------
-- trimmed, capped search text with LIKE wildcards and backslashes removed
create function horsegpt_read.w4_q(p text, p_max int default 80)
returns text language sql immutable as $$
  select left(btrim(translate(coalesce(p, ''), '%_\', '')), p_max);
$$;
-- a 4-digit year (1950-2100) at the start of a text like '2025', '2025-26', '2025-09-16'; '20207' -> null
create function horsegpt_read.w4_yr(p text)
returns int language sql immutable as $$
  select case when p ~ '^\s*(19[5-9][0-9]|20[0-9]{2})([^0-9]|$)'
              then substring(p from '^\s*(19[5-9][0-9]|20[0-9]{2})')::int end;
$$;
-- money text like '$12,500', '12500', '12,500.00' -> numeric; anything else -> null
create function horsegpt_read.w4_money(p text)
returns numeric language sql immutable as $$
  select case when regexp_replace(coalesce(p, ''), '[$, ]|USD|EUR', '', 'g') ~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'
              then regexp_replace(p, '[$, ]|USD|EUR', '', 'g')::numeric end;
$$;

-- ---------------------------------------------------------------------------
-- 1. private views and materialized views (no grants; only the security definer functions below read them).
--    The materialized ones are refreshed every night by pg_cron (section 7); first fill happens on create.
-- ---------------------------------------------------------------------------
-- Stallion enrollments from the three sources, with one program slug and the source discipline.
create materialized view horsegpt_read.w4_enrollments as
with slugs as (
  select distinct on (lower(program)) lower(program) pkey, program_slug
  from barrel_db.incentive_stallion_enrollments where program_slug is not null order by lower(program), program_slug
), u as (
  select e.program_slug, e.program, e.year, e.stallion, e.status, e.source_url, 'barrel'::text src
  from barrel_db.incentive_stallion_enrollments e
  union all
  select coalesce(s.program_slug, trim(both '_' from regexp_replace(lower(e.program), '[^a-z0-9]+', '_', 'g'))),
         e.program, e.year, e.stallion, e.status, e.source_url, 'barrel'
  from barrel_db.stallion_incentive_enrollment e left join slugs s on s.pkey = lower(e.program)
  union all
  select e.program_slug, e.program, e.year, e.stallion, e.status, e.source_url, 'roping'
  from roping_db.stallion_enrollments e
)
select row_number() over () rid, u.program_slug, u.program, u.year, horsegpt_read.w4_yr(u.year) yr, btrim(u.stallion) stallion,
       upper(btrim(u.stallion)) skey, left(u.status, 120) status, left(u.source_url, 300) source_url, u.src
from u
where nullif(btrim(u.stallion), '') is not null and u.program_slug is not null;
create unique index w4_enrollments_rid on horsegpt_read.w4_enrollments (rid);
create index w4_enrollments_skey on horsegpt_read.w4_enrollments (skey);

-- Discipline per program: listed only by the barrel sources, only by the roping source, or both.
create materialized view horsegpt_read.w4_program_discipline as
select program_slug,
       case when bool_or(src = 'barrel') and bool_or(src = 'roping') then 'both'
            when bool_or(src = 'roping') then 'roping' else 'barrel' end discipline
from horsegpt_read.w4_enrollments group by program_slug;
create unique index w4_program_discipline_pk on horsegpt_read.w4_program_discipline (program_slug);

-- Nominated foals (barrel + roping), name only (no owner, nominator or breeder).
create materialized view horsegpt_read.w4_foals as
select row_number() over () rid, x.* from (
select f.program_slug, f.program, f.year, coalesce(nullif(btrim(f.horse_name), ''), btrim(f.horse)) horse,
       coalesce(f.horse_norm, lower(btrim(coalesce(f.horse_name, f.horse)))) hkey, upper(btrim(f.sire)) sire_key,
       btrim(f.sire) sire, f.horse_dob, left(f.source_url, 300) source_url
from barrel_db.incentive_foals f
union all
select f.program_slug, f.program, f.year, coalesce(nullif(btrim(f.horse_name), ''), btrim(f.horse)),
       coalesce(f.horse_norm, lower(btrim(coalesce(f.horse_name, f.horse)))), upper(btrim(f.sire)),
       btrim(f.sire), f.horse_dob, left(f.source_url, 300)
from roping_db.nominated_foals f) x;
create unique index w4_foals_rid on horsegpt_read.w4_foals (rid);
create index w4_foals_hkey on horsegpt_read.w4_foals (hkey);

-- Incentive payouts, de-duplicated. incentive_payouts_clean drops totals and standings rows but still holds
-- repeated copies of the same placing (same year, event, class, place, horse, rider, money), so DISTINCT here.
create materialized view horsegpt_read.w4_payouts as
select row_number() over () rid, x.* from (
select distinct p.program_slug, p.year, p.event, p.class_or_division, p.place, upper(btrim(p.horse)) hkey,
       upper(btrim(p.sire)) sire_key, p.rider is not null has_rider, coalesce(p.rider, '') rider_key, p.payout_num
from (select program_slug, year, event, class_or_division, place, horse, sire, rider, payout_num from barrel_db.incentive_payouts_clean
      union all
      select program_slug, year, event, class_or_division, place, horse, sire, rider, payout_num from roping_db.incentive_payouts
      where coalesce(notes, '') !~* 'table type: (standings/stats|payoff summary)' and coalesce(notes, '') !~ '\mTOTAL\M') p) x;
create unique index w4_payouts_rid on horsegpt_read.w4_payouts (rid);
create index w4_payouts_hkey on horsegpt_read.w4_payouts (hkey);

-- Sale results from the three sale tables (no consignor, buyer or buyer_state).
create view horsegpt_read.w4_sales as
select s.source_id id, s.hip, s.horse, s.sire, s.dam, s.sex, s.foal_date,
       case when horsegpt_read.w4_money(s.price) > 0 then horsegpt_read.w4_money(s.price) end price,
       coalesce(s.currency, 'USD') currency, s.sale_name, s.sale_date, s.sale_location,
       lower(s.result_status) result_status, s.in_foal_to,
       case when s.last_service_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then left(s.last_service_date, 10) else s.last_service_date end
         last_service_date, s.source_platform,
       left(s.source_url, 300) source_url, horsegpt_read.w4_yr(s.sale_date) yr
from (select source_id, hip, horse, sire, dam, sex, foal_date, price, currency, sale_name, sale_date, sale_location, result_status,
             in_foal_to, last_service_date, source_platform, source_url, is_aggregate from barrel_db.sale_results
      union all
      select source_id, hip, horse, sire, dam, sex, foal_date, price, currency, sale_name, sale_date, sale_location, result_status,
             in_foal_to, last_service_date, source_platform, source_url, is_aggregate from barrel_db.sale_results_fasigtipton
      union all
      select source_id, hip, horse, sire, dam, sex, foal_date, price, currency, sale_name, sale_date, sale_location, result_status,
             in_foal_to, last_service_date, source_platform, source_url, is_aggregate from barrel_db.sale_results_keeneland) s
where coalesce(s.is_aggregate, 'false') <> 'true';

-- Program list figures (stallions, foals, de-duplicated payouts). Heavy (about 13 s on live), so kept ready.
create materialized view horsegpt_read.w4_program_stats as
with en as (
  select e.program_slug, mode() within group (order by substring(e.source_url from '^(https://[^/]+)')) site
  from horsegpt_read.w4_enrollments e
  where e.source_url is null or e.source_url !~* '^https://(docs\.google|drive\.google|web\.archive|www\.facebook|facebook)'
  group by e.program_slug
), en_all as (
  select e.program_slug, mode() within group (order by e.program) program, count(distinct e.skey)::int sc,
         min(e.yr) y0, max(e.yr) y1
  from horsegpt_read.w4_enrollments e group by e.program_slug
), fo as (
  select f.program_slug, count(distinct f.hkey)::int n from horsegpt_read.w4_foals f group by f.program_slug
), pa as (
  select p.program_slug, sum(p.payout_num) t from horsegpt_read.w4_payouts p group by p.program_slug
)
select a.program_slug, a.program, d.discipline, a.sc stallion_count, coalesce(fo.n, 0) foal_count, pa.t payout_total,
       a.y0::text first_year, a.y1::text last_year, en.site website
from en_all a
join horsegpt_read.w4_program_discipline d on d.program_slug = a.program_slug
left join en on en.program_slug = a.program_slug
left join fo on fo.program_slug = a.program_slug
left join pa on pa.program_slug = a.program_slug;
create unique index w4_program_stats_pk on horsegpt_read.w4_program_stats (program_slug);

-- Sales list figures (lots, sold, RNA, median and top price per sale). About 4 s on live, so kept ready.
create materialized view horsegpt_read.w4_sale_catalogs as
select row_number() over () rid, x.* from (
select s.sale_name, min(s.sale_date) sale_date, max(s.sale_location) sale_location, s.source_platform, s.yr,
       count(*)::int lots, count(*) filter (where s.result_status = 'sold')::int sold,
       count(*) filter (where s.result_status in ('rna', 'repurchase'))::int rno,
       (percentile_cont(0.5) within group (order by s.price) filter (where s.result_status = 'sold'))::numeric median_price,
       max(s.price) filter (where s.result_status = 'sold') top_price, max(s.currency) currency
from horsegpt_read.w4_sales s
where s.sale_name is not null
group by s.sale_name, s.source_platform, s.yr) x;
create unique index w4_sale_catalogs_rid on horsegpt_read.w4_sale_catalogs (rid);

revoke all on horsegpt_read.w4_enrollments, horsegpt_read.w4_program_discipline, horsegpt_read.w4_foals,
  horsegpt_read.w4_payouts, horsegpt_read.w4_sales, horsegpt_read.w4_program_stats, horsegpt_read.w4_sale_catalogs
  from public, anon, authenticated;
revoke all on function horsegpt_read.w4_q(text, int), horsegpt_read.w4_yr(text), horsegpt_read.w4_money(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. stallions
-- ---------------------------------------------------------------------------
-- Stallions enrolled in any incentive (max 50 a page).
create function public.horsegpt_stallions(p_key text, p_q text, p_program text, p_year int, p_limit int, p_offset int)
returns table (stallion text, programs text[], years text, latest_year int, program_count int, discipline text, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := upper(horsegpt_read.w4_q(p_q)); v_p text := horsegpt_read.w4_q(p_program);
        v_slug text := lower(left(btrim(coalesce(p_program, '')), 80));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    with e as (
      select e.*, d.discipline from horsegpt_read.w4_enrollments e join horsegpt_read.w4_program_discipline d using (program_slug)
      where (v_q = '' or e.skey like '%' || v_q || '%')
    ), keys as (
      select distinct e.skey from e
      where (v_p = '' or e.program_slug = v_slug or e.program ilike '%' || v_p || '%')
        and (p_year is null or e.yr = p_year)
    ), g as (
      select e.skey, mode() within group (order by e.stallion) stallion,
             array_agg(distinct e.program order by e.program) programs, min(e.yr) y0, max(e.yr) y1,
             count(distinct e.program_slug)::int pc,
             case when count(distinct e.discipline) > 1 or bool_or(e.discipline = 'both') then 'both' else min(e.discipline) end disc
      from e join keys k using (skey) group by e.skey
    )
    select g.stallion, g.programs,
           case when g.y0 is null then null when g.y0 = g.y1 then g.y0::text else g.y0 || '-' || g.y1 end,
           g.y1, g.pc, g.disc, count(*) over ()
    from g
    order by (g.skey = v_q) desc, g.pc desc, g.y1 desc nulls last, g.stallion
    limit least(greatest(coalesce(p_limit, 25), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end $$;

-- One stallion's programs by year (max 300).
create function public.horsegpt_stallion_programs(p_key text, p_stallion text)
returns table (program text, year text, status text, discipline text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
declare v_s text := upper(horsegpt_read.w4_q(p_stallion, 120));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_s = '' then return; end if;
  return query
    select max(e.program), coalesce(e.yr::text, max(e.year)), min(e.status), max(d.discipline), min(e.source_url)
    from horsegpt_read.w4_enrollments e join horsegpt_read.w4_program_discipline d using (program_slug)
    where e.skey = v_s
    group by e.program_slug, e.yr
    order by e.yr desc nulls last, max(e.program)
    limit 300;
end $$;

-- Mares sold in foal to this stallion (max 100).
create function public.horsegpt_stallion_in_foal(p_key text, p_stallion text)
returns table (mare text, sale_name text, sale_date text, hip text, last_service_date text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
declare v_s text := upper(horsegpt_read.w4_q(p_stallion, 120));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_s = '' then return; end if;
  return query
    select s.horse, s.sale_name, s.sale_date, s.hip, s.last_service_date, s.source_url
    from horsegpt_read.w4_sales s
    where upper(btrim(s.in_foal_to)) = v_s
    order by s.sale_date desc nulls last, s.hip
    limit 100;
end $$;

-- ---------------------------------------------------------------------------
-- 3. incentives
-- ---------------------------------------------------------------------------
-- Every program with counts (max 200).
create function public.horsegpt_incentive_programs(p_key text)
returns table (program_slug text, program text, discipline text, stallion_count int, foal_count int, payout_total numeric,
               first_year text, last_year text, website text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select p.program_slug, p.program, p.discipline, p.stallion_count, p.foal_count, p.payout_total, p.first_year,
           p.last_year, p.website
    from horsegpt_read.w4_program_stats p
    order by p.program
    limit 200;
end $$;

-- One program's fees and deadlines (max 300). Emails and phone numbers in the detail text are masked.
create function public.horsegpt_incentive_fees(p_key text, p_program text)
returns table (year text, item text, amount text, due_date text, detail text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
declare v_p text := horsegpt_read.w4_q(p_program); v_slug text := lower(left(btrim(coalesce(p_program, '')), 80));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_p = '' then return; end if;
  return query
    select f.year, left(f.item, 200), left(f.amount, 80), left(f.due_date, 80),
           left(regexp_replace(regexp_replace(coalesce(f.detail, ''),
                  '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'),
                  '\(?\m[0-9]{3}\)?[ .-]?[0-9]{3}[ .-][0-9]{4}\M', '[phone]', 'g'), 1000),
           left(f.source_url, 300)
    from barrel_db.incentive_rules_fees f
    where f.program_slug = v_slug or f.program ilike v_p
    order by horsegpt_read.w4_yr(f.year) desc nulls last, f.due_date nulls last, f.item
    limit 300;
end $$;

-- Is this horse eligible? One row per program where the sire is enrolled or the foal is nominated (max 60).
-- Rule shown to members: sire enrolled for the breeding year (foal year minus 1) or the foal year, and foal nominated;
-- always check the program's own rules.
create function public.horsegpt_incentive_eligibility(p_key text, p_horse text, p_sire text, p_foal_year int)
returns table (program text, discipline text, sire_enrolled boolean, sire_years text[], foal_nominated boolean,
               nomination_year text, payouts_count int, payouts_total numeric, verdict text, note text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_h text := lower(horsegpt_read.w4_q(p_horse, 120));
  v_s text := upper(horsegpt_read.w4_q(p_sire, 120));
  v_y int := case when p_foal_year between 1950 and 2100 then p_foal_year end;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_h = '' and v_s = '' then return; end if;
  if v_s = '' then  -- take the sire from the nomination lists
    select mode() within group (order by f.sire_key) into v_s from horsegpt_read.w4_foals f where f.hkey = v_h;
    v_s := coalesce(v_s, '');
  end if;
  if v_y is null and v_h <> '' then
    select min(horsegpt_read.w4_yr(f.horse_dob)) into v_y from horsegpt_read.w4_foals f where f.hkey = v_h;
  end if;
  return query
    with en as (
      select e.program_slug, max(e.program) program, array_agg(distinct e.yr::text order by e.yr::text) yrs,
             bool_or(v_y is null or e.yr in (v_y - 1, v_y)) in_window, min(e.source_url) url
      from horsegpt_read.w4_enrollments e where v_s <> '' and e.skey = v_s and e.yr is not null group by e.program_slug
    ), fo as (
      select f.program_slug, max(f.program) program, min(f.year) nom_year, min(f.source_url) url
      from horsegpt_read.w4_foals f where v_h <> '' and f.hkey = v_h group by f.program_slug
    ), pa as (
      select p.program_slug, count(*)::int n, sum(p.payout_num) t
      from horsegpt_read.w4_payouts p where v_h <> '' and p.hkey = upper(v_h) group by p.program_slug
    ), progs as (
      select en.program_slug from en union select fo.program_slug from fo
    )
    select coalesce(fo.program, en.program), d.discipline,
           coalesce(en.in_window, false), coalesce(en.yrs, '{}'::text[]),
           fo.program_slug is not null, fo.nom_year, coalesce(pa.n, 0), pa.t,
           case when fo.program_slug is not null then 'eligible'
                when coalesce(en.in_window, false) then 'sire_enrolled' else 'not_enrolled' end,
           case when fo.program_slug is not null then 'On the program''s nominated foal list.'
                when coalesce(en.in_window, false) then 'Sire enrolled for this foal crop; nominate the foal by the program deadline.'
                when en.program_slug is not null then 'Sire enrolled in other years, not for this foal crop.'
                else 'Not found on the program lists.' end
             || ' Always check the program''s own rules.',
           coalesce(fo.url, en.url)
    from progs
    join horsegpt_read.w4_program_discipline d on d.program_slug = progs.program_slug
    left join en on en.program_slug = progs.program_slug
    left join fo on fo.program_slug = progs.program_slug
    left join pa on pa.program_slug = progs.program_slug
    order by (fo.program_slug is not null) desc, coalesce(en.in_window, false) desc, coalesce(fo.program, en.program)
    limit 60;
end $$;

-- ---------------------------------------------------------------------------
-- 4. sales
-- ---------------------------------------------------------------------------
-- Sale results search (max 50 a page).
create function public.horsegpt_sale_results(p_key text, p_q text, p_sire text, p_sale text, p_year int, p_platform text,
  p_sort text, p_limit int, p_offset int)
returns table (id text, hip text, horse text, sire text, dam text, sex text, foal_date text, price numeric, currency text,
               sale_name text, sale_date text, sale_location text, result_status text, in_foal_to text, source_platform text,
               source_url text, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := horsegpt_read.w4_q(p_q); v_s text := horsegpt_read.w4_q(p_sire); v_sale text := horsegpt_read.w4_q(p_sale);
        v_pl text := lower(horsegpt_read.w4_q(p_platform, 40));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_q = '' and v_s = '' and v_sale = '' and p_year is null and v_pl = '' then return; end if;
  return query
    select s.id, s.hip, s.horse, s.sire, s.dam, s.sex, s.foal_date, s.price, s.currency, s.sale_name, s.sale_date,
           s.sale_location, s.result_status, s.in_foal_to, s.source_platform, s.source_url, count(*) over ()
    from horsegpt_read.w4_sales s
    where (v_q = '' or s.horse ilike '%' || v_q || '%')
      and (v_s = '' or s.sire ilike '%' || v_s || '%')
      and (v_sale = '' or s.sale_name ilike '%' || v_sale || '%'
           or s.source_platform = lower(replace(v_sale, ' ', '')) or s.sale_location ilike '%' || v_sale || '%')
      and (p_year is null or s.yr = p_year)
      and (v_pl = '' or s.source_platform = v_pl)
    order by case when p_sort = 'price' then s.price end desc nulls last, s.sale_date desc nulls last, s.sale_name, s.hip
    limit least(greatest(coalesce(p_limit, 25), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end $$;

-- Sales list with lot counts and prices (max 50).
create function public.horsegpt_sale_catalogs(p_key text, p_q text, p_year int, p_limit int)
returns table (sale_name text, sale_date text, sale_location text, source_platform text, lots int, sold int, rno int,
               median_price numeric, top_price numeric, currency text)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := horsegpt_read.w4_q(p_q);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select c.sale_name, c.sale_date, c.sale_location, c.source_platform, c.lots, c.sold, c.rno, c.median_price,
           c.top_price, c.currency
    from horsegpt_read.w4_sale_catalogs c
    where (v_q = '' or c.sale_name ilike '%' || v_q || '%' or c.source_platform = lower(replace(v_q, ' ', ''))
           or c.sale_location ilike '%' || v_q || '%')
      and (p_year is null or c.yr = p_year)
    order by c.sale_date desc nulls last, c.sale_name
    limit least(greatest(coalesce(p_limit, 25), 1), 50);
end $$;

-- A sire's offspring sale figures by year (and currency).
create function public.horsegpt_sale_price_stats(p_key text, p_sire text)
returns table (year int, sold int, rno int, median_price numeric, avg_price numeric, top_price numeric, currency text)
language plpgsql stable security definer set search_path = '' as $$
declare v_s text := upper(horsegpt_read.w4_q(p_sire, 120));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if v_s = '' then return; end if;
  return query
    select s.yr, count(*) filter (where s.result_status = 'sold')::int,
           count(*) filter (where s.result_status in ('rna', 'repurchase'))::int,
           (percentile_cont(0.5) within group (order by s.price) filter (where s.result_status = 'sold'))::numeric,
           round(avg(s.price) filter (where s.result_status = 'sold'), 0),
           max(s.price) filter (where s.result_status = 'sold'), s.currency
    from horsegpt_read.w4_sales s
    where upper(btrim(s.sire)) = v_s and s.yr is not null
    group by s.yr, s.currency
    order by s.yr desc, s.currency
    limit 60;
end $$;

-- ---------------------------------------------------------------------------
-- 5. registry name check (max 25: exact matches first, then close spellings)
-- ---------------------------------------------------------------------------
create function public.horsegpt_name_check(p_key text, p_name text)
returns table (name text, horse_id text, breed text, foaled text, exact boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_n text := upper(horsegpt_read.w4_q(p_name, 60));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(v_n) < 2 then return; end if;
  return query
    select i.name, i.horse_id, i.breed, i.dob, upper(btrim(i.name)) = v_n
    from raw.allbreed_identity i
    where upper(btrim(i.name)) = v_n
       or upper(i.name) like v_n || '%'
       or public.similarity(upper(i.name), v_n) >= 0.45
    order by (upper(btrim(i.name)) = v_n) desc, public.similarity(upper(i.name), v_n) desc, i.name
    limit 25;
end $$;

-- ---------------------------------------------------------------------------
-- 6. grants: anon only (the app's server calls with the anon key + the read key), like the first three
-- ---------------------------------------------------------------------------
revoke all on function public.horsegpt_stallions(text, text, text, int, int, int),
  public.horsegpt_stallion_programs(text, text), public.horsegpt_stallion_in_foal(text, text),
  public.horsegpt_incentive_programs(text), public.horsegpt_incentive_fees(text, text),
  public.horsegpt_incentive_eligibility(text, text, text, int),
  public.horsegpt_sale_results(text, text, text, text, int, text, text, int, int),
  public.horsegpt_sale_catalogs(text, text, int, int), public.horsegpt_sale_price_stats(text, text),
  public.horsegpt_name_check(text, text) from public, anon, authenticated;
grant execute on function public.horsegpt_stallions(text, text, text, int, int, int),
  public.horsegpt_stallion_programs(text, text), public.horsegpt_stallion_in_foal(text, text),
  public.horsegpt_incentive_programs(text), public.horsegpt_incentive_fees(text, text),
  public.horsegpt_incentive_eligibility(text, text, text, int),
  public.horsegpt_sale_results(text, text, text, text, int, text, text, int, int),
  public.horsegpt_sale_catalogs(text, text, int, int), public.horsegpt_sale_price_stats(text, text),
  public.horsegpt_name_check(text, text) to anon;

-- ---------------------------------------------------------------------------
-- 7. nightly refresh of the ready-made figures (pg_cron is installed on yalls-backend). 09:30 UTC = 2:30 am Mountain.
--    CONCURRENTLY keeps the functions answering while it runs.
-- ---------------------------------------------------------------------------
create function horsegpt_read.w4_refresh()
returns void language plpgsql security definer set search_path = '' as $$
begin
  refresh materialized view concurrently horsegpt_read.w4_enrollments;
  refresh materialized view concurrently horsegpt_read.w4_program_discipline;
  refresh materialized view concurrently horsegpt_read.w4_foals;
  refresh materialized view concurrently horsegpt_read.w4_payouts;
  refresh materialized view concurrently horsegpt_read.w4_program_stats;
  refresh materialized view concurrently horsegpt_read.w4_sale_catalogs;
end $$;
revoke all on function horsegpt_read.w4_refresh() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-w4-refresh';
    perform cron.schedule('horsegpt-w4-refresh', '30 9 * * *', 'select horsegpt_read.w4_refresh()');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 8. OPTIONAL speed-ups (NOT run by default; see APPLY_NOTES.md for when they are worth it).
--    These add indexes to barrel_db tables. Apply only with Kinnon's OK.
-- ---------------------------------------------------------------------------
-- create index concurrently if not exists sale_results_in_foal_to_up on barrel_db.sale_results (upper(btrim(in_foal_to)));
-- create index concurrently if not exists sale_results_sire_up on barrel_db.sale_results (upper(btrim(sire)));
-- create index concurrently if not exists sale_results_ft_sire_up on barrel_db.sale_results_fasigtipton (upper(btrim(sire)));
-- create index concurrently if not exists sale_results_kl_sire_up on barrel_db.sale_results_keeneland (upper(btrim(sire)));
