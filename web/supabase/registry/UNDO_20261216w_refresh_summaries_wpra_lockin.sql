-- Undo 20261216w: put back the pre-lockin refresh_summaries() (old calendar-year WPRA logic).
CREATE OR REPLACE FUNCTION horsegpt_read.refresh_summaries()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$

;
