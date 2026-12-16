-- 20261216n refresh: rebuild wpra_season_money, the wpra_barrels board and the barrel_horses board.
-- Same as refresh steps 4 and 5/7 (barrel_horses part) in 20261216_horsegpt_results_refresh_steps.sql.
begin;
-- A. Our rule-based season money for every rider.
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
commit;
