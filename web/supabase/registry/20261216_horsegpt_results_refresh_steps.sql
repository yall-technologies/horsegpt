-- HorseGPT results lookups: fill the 3 summary tables in small steps (yalls-backend).
-- Same result as horsegpt_read.refresh_summaries(), split so no single statement runs near the 2-minute limit.
-- Run each STEP as its own call, in order. Every step is safe to re-run on its own.
-- Undo: truncate horsegpt_read.barrel_events, horsegpt_read.leaderboards, horsegpt_read.discipline_counts;
--       drop table if exists horsegpt_read.work_horse_year;

-- STEP 1. Empty the summary tables and make a private scratch table (RLS on, no grants).
truncate horsegpt_read.barrel_events, horsegpt_read.leaderboards, horsegpt_read.discipline_counts;
drop table if exists horsegpt_read.work_horse_year;
create unlogged table horsegpt_read.work_horse_year (
  board text not null, yr int not null, horse_key text not null, horse text, money numeric, n bigint);
alter table horsegpt_read.work_horse_year enable row level security;
revoke all on horsegpt_read.work_horse_year from public, anon, authenticated;

-- STEP 2a..2h. Barrel events, one eighth at a time (k = 0..7). Run 8 times, changing the last number.
insert into horsegpt_read.barrel_events
select r.source_event_id, max(r.event_name), min(horsegpt_read.d(r.event_date)), max(r.city), max(r.state),
       max(r.source_platform), count(*),
       sum(r.payout) filter (where not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)),
       max(r.source_url)
from barrel_db.results r
where r.source_event_id is not null and abs(hashtext(r.source_event_id)) % 8 = 0   -- 0, then 1 .. 7
group by r.source_event_id
on conflict (event_ref) do nothing;

-- STEP 3. PRCA world standings as published (small).
insert into horsegpt_read.leaderboards
select distinct on (s.event_code, s.season, s.rank) 'prca_' || lower(s.event_code), s.season, s.rank, 'rider', 'prca',
       regexp_replace(s.contestant_id, '\.0$', ''), s.contestant_name, s.hometown, s.earnings, null
from prca_db.world_standings s where s.rank is not null and s.contestant_name is not null
order by s.event_code, s.season, s.rank, s.earnings desc nulls last
on conflict do nothing;

-- STEP 4. WPRA barrel racing money by rider and SEASON, top 100. Season comes from the rules table
-- horsegpt_read.season_rules via horsegpt_read.season_for (Oct 1 - Sep 30; jackpots don't count). See 20261216k_season_rules.sql.
insert into horsegpt_read.leaderboards
select 'wpra_barrels', season, rk, 'rider', 'barrel', rider_norm, rider, null, money, n from (
  select season, rider_norm, max(rider) rider, sum(payoff) money, count(*) n,
         row_number() over (partition by season order by sum(payoff) desc, rider_norm)::int rk
  from (select horsegpt_read.season_for('wpra', horsegpt_read.d(p.start_date), p.rodeo_label, p.sanction_kind) season,
               p.rider_norm, p.rider, p.payoff
        from barrel_db.wpra_placings p where p.payoff > 0 and p.rider_norm is not null
          -- side classes (Calgary Qualifier, Open 4D, sidepots) don't count: regex kept as data in season_rules
          and coalesce(p.class_name,'') !~* coalesce((select r.exclude_class_regex from horsegpt_read.season_rules r where r.assoc='wpra'), '^$x')) w
  where season is not null group by season, rider_norm) x
where rk <= 100
on conflict do nothing;

-- STEP 5a..5h. Barrel horse money per year into the scratch table, one eighth of horses at a time (k = 0..7).
insert into horsegpt_read.work_horse_year
select 'barrel_horses', yr, horse_key, max(horse_name), sum(payout), count(*)
from (select extract(year from horsegpt_read.d(r.event_date))::int yr, r.horse_key, r.horse_name, r.payout
      from barrel_db.results r
      where r.horse_key is not null and r.payout > 0 and horsegpt_read.d(r.event_date) is not null
        and abs(hashtext(r.horse_key)) % 8 = 0   -- 0, then 1 .. 7
        and not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)) b
group by yr, horse_key;

-- STEP 6a..6d. Every other discipline: horse money per year into the scratch table, one quarter at a time (k = 0..3).
insert into horsegpt_read.work_horse_year
select 'eq_' || r.discipline_id, e.year, r.horse_id::text, max(coalesce(h.name, r.horse_name_raw)), sum(r.payout), count(*)
from equine_db.results r join equine_db.events e on e.id = r.event_id left join equine_db.horses h on h.id = r.horse_id
where r.horse_id is not null and r.payout > 0 and e.year is not null and r.status::text <> 'rejected'
  and r.horse_id % 4 = 0   -- 0, then 1 .. 3
group by r.discipline_id, e.year, r.horse_id;

-- STEP 7. Rank the scratch table into boards (top 100 per board and year), then drop it.
insert into horsegpt_read.leaderboards
select board, yr, rk, 'horse', case when board = 'barrel_horses' then 'barrel' else 'equine' end, horse_key, coalesce(horse, horse_key),
       null, money, n
from (select w.*, row_number() over (partition by board, yr order by money desc, horse_key)::int rk
      from horsegpt_read.work_horse_year w) x
where rk <= 100
on conflict do nothing;
drop table horsegpt_read.work_horse_year;

-- STEP 8. Discipline counts.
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
where d.status::text <> 'rejected' and d.merged_into is null
on conflict (discipline_id) do nothing;

-- STEP 9. Check: expect barrel_events in the tens of thousands, leaderboards in the thousands, discipline_counts ~50.
select (select count(*) from horsegpt_read.barrel_events) barrel_events,
       (select count(*) from horsegpt_read.leaderboards) leaderboards,
       (select count(distinct board) from horsegpt_read.leaderboards) boards,
       (select count(*) from horsegpt_read.discipline_counts) discipline_counts;
