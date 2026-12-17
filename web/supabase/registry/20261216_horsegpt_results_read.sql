-- HorseGPT read-only RESULTS lookups in yalls-backend (wrzrymnfrtfskgvzbkwh). Wave 3 (job C), 2026-12-16.
-- Adds: indexes on existing results tables (no rows change), 3 summary tables in the private horsegpt_read
-- schema (filled from existing rows), and read-only lookup functions gated by the same HORSE_LOOKUP_KEY as the
-- registry lookups (horsegpt_read.ok). Changes NO existing row, column, view or function.
-- Reads published results only: equine_db, barrel_db, prca_db. No member data.
-- Undo: UNDO_20261216_horsegpt_results_read.sql
--
-- Apply as 3 separate parts: PART 1 (indexes; CONCURRENTLY, so outside a transaction), PART 2 (summary
-- tables + fill), PART 3 (functions + grants). Then: select horsegpt_read.refresh_summaries();

-- ===========================================================================
-- PART 1. Indexes (speed only). Rough size ~450 MB, mostly on barrel_db.results.
-- ===========================================================================
create index concurrently if not exists horsegpt_eq_horses_name_prefix on equine_db.horses (name_norm text_pattern_ops);
create index concurrently if not exists horsegpt_eq_people_name_prefix on equine_db.people (name_norm text_pattern_ops);
create index concurrently if not exists horsegpt_eq_horses_sire on equine_db.horses (lower(sire_name));
create index concurrently if not exists horsegpt_eq_events_start on equine_db.events (start_date desc);
create index concurrently if not exists horsegpt_br_horses_key_prefix on barrel_db.horses (horse_key text_pattern_ops);
create index concurrently if not exists horsegpt_br_riders_key_prefix on barrel_db.riders (rider_key text_pattern_ops);
create index concurrently if not exists horsegpt_br_results_horse on barrel_db.results (horse_key);
create index concurrently if not exists horsegpt_br_results_rider on barrel_db.results (rider_key);
create index concurrently if not exists horsegpt_br_results_event on barrel_db.results (source_event_id);
create index concurrently if not exists horsegpt_br_results_sire on barrel_db.results (lower(sire));
create index concurrently if not exists horsegpt_br_payouts_horse on barrel_db.incentive_payouts (lower(horse));
create index concurrently if not exists horsegpt_br_payouts_sire on barrel_db.incentive_payouts (lower(sire));
create index concurrently if not exists horsegpt_pr_runs_contestant on prca_db.runs (contestant_id);
create index concurrently if not exists horsegpt_pr_runs_rodeo on prca_db.runs (rodeo_id);
create index concurrently if not exists horsegpt_pr_hist_contestant on prca_db.history_results (contestant_id);
create index concurrently if not exists horsegpt_pr_hist_rodeo on prca_db.history_results (rodeo_id);
create index concurrently if not exists horsegpt_pr_contestants_name on prca_db.api_contestants (lower(contestant_name) text_pattern_ops);

-- ===========================================================================
-- PART 2. Summary tables (private schema, RLS on, no grants) + helpers + fill.
-- ===========================================================================
create table if not exists horsegpt_read.barrel_events (
  event_ref text primary key, name text, start_date date, city text, state text, platform text,
  results bigint, money numeric, source_url text);
create table if not exists horsegpt_read.leaderboards (
  board text not null, season int not null, rank int not null, kind text not null, src text not null, ref text,
  name text not null, detail text, money numeric, results bigint, primary key (board, season, rank));
create table if not exists horsegpt_read.discipline_counts (
  discipline_id text primary key, name text, family text, results bigint, events bigint, first_year int, last_year int);
alter table horsegpt_read.barrel_events enable row level security;
alter table horsegpt_read.leaderboards enable row level security;
alter table horsegpt_read.discipline_counts enable row level security;
create index if not exists horsegpt_read_barrel_events_name on horsegpt_read.barrel_events (lower(name) text_pattern_ops);
create index if not exists horsegpt_read_barrel_events_date on horsegpt_read.barrel_events (start_date desc);

-- Dates in barrel_db.results are text; only ISO dates count as dates.
create or replace function horsegpt_read.d(p text) returns date language sql immutable set search_path = '' as $$
  select case when p ~ '^\d{4}-\d{2}-\d{2}$' then p::date end $$;

-- A WPRA / wpra.com_archive row that repeats a wpra.com row (same rider, date and money) is the same run:
-- count its money once (the ~$48M double count found in the Dec 16 self-audit).
create or replace function horsegpt_read.barrel_dupe(p_platform text, p_rider_key text, p_date text, p_payout numeric)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(p_platform in ('WPRA', 'wpra.com_archive') and coalesce(p_payout, 0) > 0 and exists (
    select 1 from barrel_db.results w
    where w.rider_key = p_rider_key and w.source_platform = 'wpra.com' and w.event_date = p_date and w.payout = p_payout), false) $$;

-- Normalized search text: lower case, single spaces, no LIKE wildcards.
create or replace function horsegpt_read.q(p text) returns text language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(replace(replace(coalesce(p, ''), '%', ''), '_', ''), '\s+', ' ', 'g'))) $$;

create or replace function horsegpt_read.refresh_summaries() returns void
language plpgsql security definer set search_path = '' as $$
begin
  truncate horsegpt_read.barrel_events;
  insert into horsegpt_read.barrel_events
  select r.source_event_id, max(r.event_name), min(horsegpt_read.d(r.event_date)), max(r.city), max(r.state),
         max(r.source_platform), count(*),
         sum(r.payout) filter (where not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)),
         max(r.source_url)
  from barrel_db.results r where r.source_event_id is not null group by r.source_event_id;

  truncate horsegpt_read.leaderboards;
  -- PRCA world standings as published, one board per event (prca_gb = barrels, prca_tr = team roping, ...).
  insert into horsegpt_read.leaderboards
  select distinct on (s.event_code, s.season, s.rank) 'prca_' || lower(s.event_code), s.season, s.rank, 'rider', 'prca',
         regexp_replace(s.contestant_id, '\.0$', ''), s.contestant_name, s.hometown, s.earnings, null
  from prca_db.world_standings s where s.rank is not null and s.contestant_name is not null
  order by s.event_code, s.season, s.rank, s.earnings desc nulls last;
  -- WPRA barrel racing money by rider and season (WPRA placings: one source, no double count). Top 100.
  insert into horsegpt_read.leaderboards
  select 'wpra_barrels', season, rk, 'rider', 'barrel', rider_norm, rider, null, money, n from (
    select season, rider_norm, max(rider) rider, sum(payoff) money, count(*) n,
           row_number() over (partition by season order by sum(payoff) desc, rider_norm)::int rk
    from barrel_db.wpra_placings where payoff > 0 and rider_norm is not null group by season, rider_norm) x
  where rk <= 100;
  -- Barrel horses: money won per year across every barrel source, WPRA repeats counted once. Top 100.
  insert into horsegpt_read.leaderboards
  select 'barrel_horses', yr, rk, 'horse', 'barrel', horse_key, horse, null, money, n from (
    select yr, horse_key, max(horse_name) horse, sum(payout) money, count(*) n,
           row_number() over (partition by yr order by sum(payout) desc, horse_key)::int rk
    from (select extract(year from horsegpt_read.d(r.event_date))::int yr, r.horse_key, r.horse_name, r.payout
          from barrel_db.results r
          where r.horse_key is not null and r.payout > 0 and horsegpt_read.d(r.event_date) is not null
            and not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)) b
    group by yr, horse_key) x
  where rk <= 100;
  -- Every other discipline: money won per horse per year (eq_reining, eq_cutting, eq_racing_tb, ...). Top 100.
  insert into horsegpt_read.leaderboards
  select 'eq_' || discipline_id, yr, rk, 'horse', 'equine', horse_id::text, horse, null, money, n from (
    select r.discipline_id, e.year yr, r.horse_id, max(coalesce(h.name, r.horse_name_raw)) horse, sum(r.payout) money, count(*) n,
           row_number() over (partition by r.discipline_id, e.year order by sum(r.payout) desc, r.horse_id)::int rk
    from equine_db.results r join equine_db.events e on e.id = r.event_id left join equine_db.horses h on h.id = r.horse_id
    where r.horse_id is not null and r.payout > 0 and e.year is not null and r.status::text <> 'rejected'
    group by r.discipline_id, e.year, r.horse_id) x
  where rk <= 100;

  truncate horsegpt_read.discipline_counts;
  insert into horsegpt_read.discipline_counts
  select d.id, d.name, d.family,
         coalesce(c.n, 0) + case d.id when 'barrel_racing' then (select count(*) from barrel_db.results) else 0 end
           + coalesce(p.n, 0),
         coalesce(c.ev, 0), c.y0, c.y1
  from equine_db.disciplines d
  left join (select r.discipline_id, count(*) n, count(distinct r.event_id) ev, min(e.year) y0, max(e.year) y1
             from equine_db.results r left join equine_db.events e on e.id = r.event_id group by 1) c on c.discipline_id = d.id
  left join (select case event_code when 'GB' then 'barrel_racing' when 'TR' then 'team_roping' when 'TD' then 'tie_down_roping'
                    when 'LB' then 'breakaway_roping' when 'SR' then 'steer_roping' when 'SW' then 'steer_wrestling'
                    when 'BB' then 'bareback' when 'SB' then 'saddle_bronc' when 'BR' then 'bull_riding' end id, count(*) n
             from (select event_code from prca_db.runs union all select event_code from prca_db.history_results) u group by 1) p on p.id = d.id
  where d.status::text <> 'rejected' and d.merged_into is null;
end $$;
revoke all on function horsegpt_read.refresh_summaries() from public, anon, authenticated;

-- ===========================================================================
-- PART 3. Lookup functions. Every one: key-gated, read-only, row-capped, executable by anon only (the app's
-- server calls them with HORSE_LOOKUP_KEY; browsers never see the key).
-- ===========================================================================

-- 3.1 Find horses and riders by the start of a name, across every results source (max 40).
create or replace function public.horsegpt_results_find(p_key text, p_q text)
returns table (kind text, src text, ref text, name text, detail text, results bigint, money numeric)
language plpgsql stable security definer set search_path = '' as $$
declare q text := horsegpt_read.q(p_q);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(q) < 2 then return; end if;
  return query
  with hits as (
    (select 'horse'::text kind, 'equine'::text src, h.id::text ref, h.name, concat_ws(' · ', h.breed, h.foal_year::text,
            case when h.sire_name is not null then 'by ' || h.sire_name end) detail,
            (select count(*) from equine_db.results r where r.horse_id = h.id) results,
            (select sum(r.payout) from equine_db.results r where r.horse_id = h.id) money, h.name_norm = q exact
     from equine_db.horses h where h.name_norm like q || '%' and h.merged_into is null order by h.name_norm limit 15)
    union all
    (select 'horse', 'barrel', b.horse_key, b.horse_name, concat_ws(' · ', 'Barrel racing', b.breed, left(b.dob, 4),
            case when b.sire is not null then 'by ' || b.sire end), b.results, b.usd_won, b.horse_key = q
     from barrel_db.horses b where b.horse_key like q || '%' order by b.horse_key limit 15)
    union all
    (select 'rider', 'equine', p.id::text, p.display_name, concat_ws(' · ', p.state, p.country),
            (select count(*) from equine_db.results r where r.rider_id = p.id),
            (select sum(r.payout) from equine_db.results r where r.rider_id = p.id), p.name_norm = q
     from equine_db.people p where p.name_norm like q || '%' and p.merged_into is null order by p.name_norm limit 10)
    union all
    (select 'rider', 'barrel', b.rider_key, b.rider_name, concat_ws(' · ', 'Barrel racing', b.hometown), b.results, b.usd_won, b.rider_key = q
     from barrel_db.riders b where b.rider_key like q || '%' order by b.rider_key limit 10)
    union all
    (select distinct on (c.contestant_id) 'rider', 'prca', regexp_replace(c.contestant_id, '\.0$', ''), c.contestant_name,
            concat_ws(' · ', 'PRCA', c.hometown), null::bigint, null::numeric, lower(c.contestant_name) = q
     from prca_db.api_contestants c where lower(c.contestant_name) like q || '%' order by c.contestant_id limit 10)
  )
  select h.kind, h.src, h.ref, h.name, nullif(h.detail, ''), h.results, h.money from hits h
  order by h.exact desc, h.results desc nulls last, h.name limit 40;
end $$;

-- 3.2 Every result for one horse or rider from one source, newest first (max 500).
create or replace function public.horsegpt_results_for(p_key text, p_kind text, p_src text, p_ref text, p_limit int default 300)
returns table (event_date date, event_name text, event_src text, event_ref text, city text, state text, class_name text,
               discipline text, go_round text, place text, time_sec numeric, score numeric, money numeric,
               horse text, horse_ref text, rider text, rider_ref text, sire text, source_label text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
declare n int := least(greatest(coalesce(p_limit, 300), 1), 500);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src = 'barrel' then
    return query
    select horsegpt_read.d(r.event_date), coalesce(r.event_name, r.class_name), 'barrel', r.source_event_id, r.city, r.state, r.class_name,
           'Barrel racing', null::text, r.place, r.time_sec, null::numeric,
           case when horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout) then null else r.payout end,
           r.horse_name, r.horse_key, r.rider_name, r.rider_key, r.sire, coalesce(r.source_platform, 'Barrel results'), r.source_url
    from barrel_db.results r
    where (p_kind = 'horse' and r.horse_key = p_ref) or (p_kind = 'rider' and r.rider_key = p_ref)
    order by horsegpt_read.d(r.event_date) desc nulls last limit n;
  elsif p_src = 'equine' then
    return query
    select e.start_date, e.name, 'equine', e.id::text, e.city, e.state, coalesce(r.extra->>'class', c.class_name_raw), d.name,
           r.extra->>'go_round', r.place_raw, r.time_sec, r.score, r.payout,
           coalesce(h.name, r.horse_name_raw), r.horse_id::text, coalesce(p.display_name, r.rider_name_raw), r.rider_id::text,
           coalesce(h.sire_name, r.sire_name_raw), coalesce(s.name, r.extra->>'sub_discipline', 'Published results'), coalesce(r.source_url, e.source_url)
    from equine_db.results r
    left join equine_db.events e on e.id = r.event_id
    left join equine_db.event_classes c on c.id = r.event_class_id
    left join equine_db.disciplines d on d.id = r.discipline_id
    left join equine_db.horses h on h.id = r.horse_id
    left join equine_db.people p on p.id = r.rider_id
    left join equine_db.sources s on s.id = r.source_id
    where ((p_kind = 'horse' and r.horse_id = p_ref::bigint) or (p_kind = 'rider' and r.rider_id = p_ref::bigint))
      and p_ref ~ '^\d{1,18}$' and r.status::text <> 'rejected'
    order by e.start_date desc nulls last limit n;
  elsif p_src = 'prca' and p_kind = 'rider' then
    return query
    select * from (
      select coalesce(ro.start_date, nullif(substr(x.ride_timestamp, 1, 10), '')::date) dt, coalesce(ro.name, 'PRCA rodeo ' || x.rodeo_id),
             'prca'::text, x.rodeo_id, ro.city, ro.state, ec.event, ec.event, x.go_round, nullif(x.place, '0'),
             case when ec.timed then nullif(x.mark, 0) end, case when not ec.timed then nullif(x.mark, 0) end, nullif(x.payoff_grid, 0),
             null::text, null::text, x.contestant_name, p_ref, null::text, 'PRCA results'::text, null::text
      from prca_db.runs x left join prca_db.rodeos ro on ro.rodeo_id = x.rodeo_id left join prca_db.event_codes ec on ec.code = x.event_code
      where x.contestant_id in (p_ref, p_ref || '.0')
      union all
      select ro.start_date, coalesce(ro.name, 'PRCA rodeo ' || h.rodeo_id), 'prca', h.rodeo_id, ro.city, ro.state, ec.event, ec.event,
             h.go_round, nullif(h.place, '0'), case when ec.timed then nullif(h.mark, 0) end, case when not ec.timed then nullif(h.mark, 0) end,
             nullif(h.money, 0), null, null, h.contestant_name, p_ref, null, 'PRCA results', null
      from prca_db.history_results h left join prca_db.rodeos ro on ro.rodeo_id = h.rodeo_id left join prca_db.event_codes ec on ec.code = h.event_code
      where h.contestant_id in (p_ref, p_ref || '.0')) u
    order by 1 desc nulls last limit n;
  end if;
end $$;

-- 3.3 Find events (shows, rodeos, races) by name, discipline, year and state, newest first (max 60).
create or replace function public.horsegpt_events_find(p_key text, p_q text, p_discipline text default null, p_year int default null,
                                                       p_state text default null, p_limit int default 40)
returns table (src text, ref text, name text, start_date date, end_date date, city text, state text, discipline text,
               results bigint, money numeric, source_url text)
language plpgsql stable security definer set search_path = '' as $$
declare q text := horsegpt_read.q(p_q); n int := least(greatest(coalesce(p_limit, 40), 1), 60);
        st text := upper(nullif(btrim(coalesce(p_state, '')), ''));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select * from (
    (select 'equine'::text, e.id::text, e.name, e.start_date, e.end_date, e.city, e.state,
            (select d.name from equine_db.disciplines d where d.id = e.discipline_ids[1]),
            null::bigint, e.total_paid, e.source_url
     from equine_db.events e
     where (q = '' or lower(e.name) like '%' || q || '%')
       and (p_discipline is null or p_discipline = any (e.discipline_ids))
       and (p_year is null or e.year = p_year) and (st is null or e.state = st) and e.status::text <> 'rejected'
     order by e.start_date desc nulls last limit n)
    union all
    (select 'barrel', b.event_ref, coalesce(b.name, b.platform || ' event'), b.start_date, null::date, b.city, b.state, 'Barrel racing',
            b.results, b.money, b.source_url
     from horsegpt_read.barrel_events b
     where (p_discipline is null or p_discipline = 'barrel_racing') and b.name is not null
       and (q = '' or lower(b.name) like '%' || q || '%')
       and (p_year is null or extract(year from b.start_date) = p_year) and (st is null or b.state = st)
     order by b.start_date desc nulls last limit n)
    union all
    (select 'prca', r.rodeo_id, r.name, r.start_date, r.end_date, r.city, r.state, 'Rodeo (PRCA)', null::bigint, null::numeric, null::text
     from prca_db.rodeos r
     where (p_discipline is null or p_discipline in ('rodeo', 'barrel_racing', 'team_roping', 'tie_down_roping', 'breakaway_roping',
                                                     'steer_roping', 'steer_wrestling', 'bareback', 'saddle_bronc', 'bull_riding'))
       and (q = '' or lower(r.name) like '%' || q || '%')
       and (p_year is null or r.season = p_year) and (st is null or r.state = st)
     order by r.start_date desc nulls last limit n)
  ) u order by 4 desc nulls last limit n;
end $$;

-- 3.4 One event's header.
create or replace function public.horsegpt_event_get(p_key text, p_src text, p_ref text)
returns table (src text, ref text, name text, start_date date, end_date date, city text, state text, venue text, discipline text,
               results bigint, money numeric, source_url text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src = 'equine' and p_ref ~ '^\d{1,18}$' then
    return query select 'equine'::text, e.id::text, e.name, e.start_date, e.end_date, e.city, e.state, e.venue,
      (select string_agg(d.name, ', ') from equine_db.disciplines d where d.id = any (e.discipline_ids)),
      (select count(*) from equine_db.results r where r.event_id = e.id), e.total_paid, e.source_url
    from equine_db.events e where e.id = p_ref::bigint;
  elsif p_src = 'barrel' then
    return query select 'barrel'::text, b.event_ref, coalesce(b.name, b.platform || ' event'), b.start_date, null::date, b.city, b.state,
      null::text, 'Barrel racing'::text, b.results, b.money, b.source_url from horsegpt_read.barrel_events b where b.event_ref = p_ref;
  elsif p_src = 'prca' then
    return query select 'prca'::text, r.rodeo_id, coalesce(r.name, 'PRCA rodeo ' || r.rodeo_id), r.start_date, r.end_date, r.city, r.state,
      null::text, 'Rodeo (PRCA)'::text,
      (select count(*) from prca_db.runs x where x.rodeo_id = r.rodeo_id) + (select count(*) from prca_db.history_results h where h.rodeo_id = r.rodeo_id),
      null::numeric, null::text
    from prca_db.rodeos r where r.rodeo_id = p_ref;
  end if;
end $$;

-- 3.5 Every placing at one event, by class then place (max 2000).
create or replace function public.horsegpt_event_results(p_key text, p_src text, p_ref text)
returns table (class_name text, go_round text, place text, place_n int, horse text, horse_ref text, rider text, rider_ref text,
               time_sec numeric, score numeric, money numeric, source_url text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src = 'equine' and p_ref ~ '^\d{1,18}$' then
    return query select coalesce(r.extra->>'class', c.class_name_raw, d.name), r.extra->>'go_round', r.place_raw, r.place,
      coalesce(h.name, r.horse_name_raw), r.horse_id::text, coalesce(p.display_name, r.rider_name_raw), r.rider_id::text,
      r.time_sec, r.score, r.payout, r.source_url
    from equine_db.results r left join equine_db.event_classes c on c.id = r.event_class_id
    left join equine_db.disciplines d on d.id = r.discipline_id
    left join equine_db.horses h on h.id = r.horse_id left join equine_db.people p on p.id = r.rider_id
    where r.event_id = p_ref::bigint and r.status::text <> 'rejected'
    order by 1, 2, r.place nulls last limit 2000;
  elsif p_src = 'barrel' then
    return query select r.class_name, null::text, r.place, case when r.place ~ '^\d{1,4}$' then r.place::int end,
      r.horse_name, r.horse_key, r.rider_name, r.rider_key, r.time_sec, null::numeric,
      case when horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout) then null else r.payout end, r.source_url
    from barrel_db.results r where r.source_event_id = p_ref
    order by r.class_name, case when r.place ~ '^\d{1,4}$' then r.place::int end nulls last, r.time_sec nulls last limit 2000;
  elsif p_src = 'prca' then
    return query select * from (
      select ec.event, x.go_round, nullif(x.place, '0') pl, case when x.place ~ '^\d{1,3}$' and x.place <> '0' then x.place::int end pn,
        null::text, null::text, x.contestant_name, regexp_replace(x.contestant_id, '\.0$', ''),
        case when ec.timed then nullif(x.mark, 0) end, case when not ec.timed then nullif(x.mark, 0) end, nullif(x.payoff_grid, 0), null::text
      from prca_db.runs x left join prca_db.event_codes ec on ec.code = x.event_code where x.rodeo_id = p_ref
      union all
      select ec.event, h.go_round, nullif(h.place, '0'), case when h.place ~ '^\d{1,3}$' and h.place <> '0' then h.place::int end,
        null, null, h.contestant_name, regexp_replace(h.contestant_id, '\.0$', ''),
        case when ec.timed then nullif(h.mark, 0) end, case when not ec.timed then nullif(h.mark, 0) end, nullif(h.money, 0), null
      from prca_db.history_results h left join prca_db.event_codes ec on ec.code = h.event_code where h.rodeo_id = p_ref) u
    order by 1, 2, 4 nulls last limit 2000;
  end if;
end $$;

-- 3.6 Standings boards: which exist, and one board for one season (max 100 rows).
create or replace function public.horsegpt_standings_boards(p_key text)
returns table (board text, seasons int[], rows bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select l.board, array_agg(distinct l.season order by l.season desc), count(*) from horsegpt_read.leaderboards l group by l.board order by l.board;
end $$;

create or replace function public.horsegpt_standings(p_key text, p_board text, p_season int)
returns table (rank int, kind text, src text, ref text, name text, detail text, money numeric, results bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select l.rank, l.kind, l.src, l.ref, l.name, l.detail, l.money, l.results from horsegpt_read.leaderboards l
  where l.board = p_board and l.season = p_season order by l.rank limit 100;
end $$;

-- 3.7 Disciplines with how many results we hold.
create or replace function public.horsegpt_disciplines(p_key text)
returns table (id text, name text, family text, results bigint, events bigint, first_year int, last_year int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select c.discipline_id, c.name, c.family, c.results, c.events, c.first_year, c.last_year
  from horsegpt_read.discipline_counts c order by c.results desc, c.name;
end $$;

-- 3.8 Incentive / futurity programs: find (max 40) and one program's fees, deadlines and events.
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

create or replace function public.horsegpt_program_items(p_key text, p_slug text)
returns table (kind text, year text, label text, amount text, due text, detail text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select * from (
    (select 'fee'::text, f.year, f.item, f.amount, f.due_date, f.detail, f.source_url from barrel_db.incentive_rules_fees f
     where f.program_slug = p_slug order by f.year desc, f.due_date limit 200)
    union all
    (select 'event', e.year, e.event, null, e.start_date, concat_ws(' · ', e.location, e.end_date), e.source_url from barrel_db.incentive_events e
     where e.program_slug = p_slug order by e.year desc limit 200)) u;
end $$;

-- 3.9 Sale results by horse, sire or dam name (Keeneland, Fasig-Tipton and other public sale results; max 100).
create or replace function public.horsegpt_sales_find(p_key text, p_q text)
returns table (horse text, sire text, dam text, sex text, price text, currency text, status text, sale_name text, sale_date text,
               hip text, consignor text, buyer text, source_label text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
declare q text := horsegpt_read.q(p_q);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(q) < 3 then return; end if;
  return query
  select * from (
    select s.horse, s.sire, s.dam, s.sex, s.price, s.currency, s.result_status, s.sale_name, s.sale_date, s.hip, s.consignor, s.buyer,
           coalesce(s.source_platform, 'Sale results'), s.source_url from barrel_db.sale_results s
    where lower(s.horse) like q || '%' or lower(s.sire) = q or lower(s.dam) = q
    union all
    select s.horse, s.sire, s.dam, s.sex, s.price, s.currency, s.result_status, s.sale_name, s.sale_date, s.hip, s.consignor, s.buyer,
           'Keeneland', s.source_url from barrel_db.sale_results_keeneland s
    where lower(s.horse) like q || '%' or lower(s.sire) = q or lower(s.dam) = q
    union all
    select s.horse, s.sire, s.dam, s.sex, s.price, s.currency, s.result_status, s.sale_name, s.sale_date, s.hip, s.consignor, s.buyer,
           'Fasig-Tipton', s.source_url from barrel_db.sale_results_fasigtipton s
    where lower(s.horse) like q || '%' or lower(s.sire) = q or lower(s.dam) = q) u
  order by 9 desc nulls last limit 100;
end $$;

-- 3.10 A sire's offspring with published results: one row per offspring and source (max 300).
create or replace function public.horsegpt_sire_progeny(p_key text, p_sire text)
returns table (horse text, src text, ref text, discipline text, dam text, results bigint, money numeric, best_place int, last_date date)
language plpgsql stable security definer set search_path = '' as $$
declare q text := horsegpt_read.q(p_sire);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(q) < 3 then return; end if;
  return query
  select * from (
    select max(r.horse_name), 'barrel'::text, r.horse_key, 'Barrel racing'::text, max(r.dam), count(*),
           sum(r.payout) filter (where not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)),
           min(case when r.place ~ '^\d{1,4}$' then r.place::int end), max(horsegpt_read.d(r.event_date))
    from barrel_db.results r where lower(r.sire) = q and r.horse_key is not null group by r.horse_key
    union all
    select h.name, 'equine', h.id::text, (select d.name from equine_db.disciplines d where d.id = min(r.discipline_id)), h.dam_name,
           count(r.id), sum(r.payout), min(r.place), max(e.start_date)
    from equine_db.horses h join equine_db.results r on r.horse_id = h.id left join equine_db.events e on e.id = r.event_id
    where lower(h.sire_name) = q group by h.id, h.name, h.dam_name) u
  order by 7 desc nulls last, 6 desc limit 300;
end $$;

-- 3.11 Incentive payouts for a horse or sire (max 300).
create or replace function public.horsegpt_incentive_payouts(p_key text, p_horse text, p_sire text default null)
returns table (program text, year text, event text, class_name text, place text, horse text, rider text, sire text, dam text,
               owner text, time_or_score text, payout text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
declare h text := horsegpt_read.q(p_horse); s text := horsegpt_read.q(p_sire);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(h) < 3 and char_length(s) < 3 then return; end if;
  return query
  select x.program, x.year, x.event, x.class_or_division, x.place, x.horse, x.rider, x.sire, x.dam, x.owner, x.time_or_score, x.payout_usd, x.source_url
  from barrel_db.incentive_payouts x
  where (char_length(h) >= 3 and lower(x.horse) = h) or (char_length(s) >= 3 and lower(x.sire) = s)
  order by x.year desc nulls last limit 300;
end $$;

revoke all on function
  public.horsegpt_results_find(text, text), public.horsegpt_results_for(text, text, text, text, int),
  public.horsegpt_events_find(text, text, text, int, text, int), public.horsegpt_event_get(text, text, text),
  public.horsegpt_event_results(text, text, text), public.horsegpt_standings_boards(text), public.horsegpt_standings(text, text, int),
  public.horsegpt_disciplines(text), public.horsegpt_programs_find(text, text), public.horsegpt_program_items(text, text),
  public.horsegpt_sales_find(text, text), public.horsegpt_sire_progeny(text, text), public.horsegpt_incentive_payouts(text, text, text)
  from public, anon, authenticated;
grant execute on function
  public.horsegpt_results_find(text, text), public.horsegpt_results_for(text, text, text, text, int),
  public.horsegpt_events_find(text, text, text, int, text, int), public.horsegpt_event_get(text, text, text),
  public.horsegpt_event_results(text, text, text), public.horsegpt_standings_boards(text), public.horsegpt_standings(text, text, int),
  public.horsegpt_disciplines(text), public.horsegpt_programs_find(text, text), public.horsegpt_program_items(text, text),
  public.horsegpt_sales_find(text, text), public.horsegpt_sire_progeny(text, text), public.horsegpt_incentive_payouts(text, text, text)
  to anon;
revoke all on function horsegpt_read.d(text), horsegpt_read.q(text), horsegpt_read.barrel_dupe(text, text, text, numeric) from public, anon, authenticated;
