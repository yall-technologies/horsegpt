-- 20261216w: refresh_summaries() keeps WPRA official standings board (20261216n parts A, B, C) instead of the old calendar-year sum.
-- Undo: UNDO_20261216w_refresh_summaries_wpra_lockin.sql (the old definition).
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
  -- WPRA (20261216n part A, B) + barrel horses by WPRA season (part C).
truncate horsegpt_read.wpra_season_money;
insert into horsegpt_read.wpra_season_money (season, rider_norm, rider, money, results)
select season, rider_norm, max(rider), sum(payoff), count(*)
from (select horsegpt_read.season_for('wpra', horsegpt_read.d(p.start_date), p.rodeo_label, p.sanction_kind) season,
             p.rider_norm, p.rider, p.payoff
      from barrel_db.wpra_placings p, horsegpt_read.season_rules r
      where r.assoc = 'wpra' and p.payoff > 0 and p.rider_norm is not null
        and coalesce(p.class_name,'') !~* coalesce(r.exclude_class_regex, '^$x')
        and (coalesce(p.place,'') <> '' or coalesce(p.class_name,'') ~* coalesce(r.unplaced_counts_regex, '^$x'))) w
where season is not null group by season, rider_norm;
-- Official figures beside ours (riders with no rows of ours get a row too).
insert into horsegpt_read.wpra_season_money (season, rider_norm, rider, money, results, official_rank, official_money)
select o.season, o.rider_norm, o.name, null, null, o.rank, o.money from barrel_db.wpra_world_standings o
where o.rider_norm is not null
on conflict (season, rider_norm) do update set official_rank = excluded.official_rank, official_money = excluded.official_money;

-- B. wpra_barrels board: official standings where published, else our sum (top 100).
delete from horsegpt_read.leaderboards where board = 'wpra_barrels';
insert into horsegpt_read.leaderboards
select 'wpra_barrels', o.season, o.rank, 'rider', 'barrel', o.rider_norm, o.name, o.hometown, o.money, m.results
from barrel_db.wpra_world_standings o
left join horsegpt_read.wpra_season_money m on m.season = o.season and m.rider_norm = o.rider_norm
where o.rank <= 100
on conflict do nothing;
insert into horsegpt_read.leaderboards
select 'wpra_barrels', season, rk, 'rider', 'barrel', rider_norm, rider, null, money, results from (
  select m.*, row_number() over (partition by season order by money desc, rider_norm)::int rk
  from horsegpt_read.wpra_season_money m
  where m.money is not null and m.season not in (select distinct season from barrel_db.wpra_world_standings)) x
where rk <= 100
on conflict do nothing;

-- C. barrel_horses board by WPRA season window (all barrel sources count; NFR to the season that just ended).
delete from horsegpt_read.leaderboards where board = 'barrel_horses';
insert into horsegpt_read.leaderboards
select 'barrel_horses', yr, rk, 'horse', 'barrel', horse_key, coalesce(horse, horse_key), null, money, n from (
  select yr, horse_key, max(horse_name) horse, sum(payout) money, count(*) n,
         row_number() over (partition by yr order by sum(payout) desc, horse_key)::int rk
  from (select horsegpt_read.season_for('wpra', horsegpt_read.d(r.event_date), r.event_name, 'all') yr,
               r.horse_key, r.horse_name, r.payout
        from barrel_db.results r
        where r.horse_key is not null and r.payout > 0 and horsegpt_read.d(r.event_date) is not null
          and not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)) b
  where yr is not null group by yr, horse_key) x
where rk <= 100
on conflict do nothing;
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
