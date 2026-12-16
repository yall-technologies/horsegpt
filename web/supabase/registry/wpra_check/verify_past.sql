\pset pager off
select o.season, count(*) official_top100, count(*) filter (where b.money = o.money and b.rank = o.rank) board_exact
 from barrel_db.wpra_world_standings o left join horsegpt_read.leaderboards b on b.board='wpra_barrels' and b.season=o.season and b.ref=o.rider_norm
 where o.rank<=100 group by 1 order by 1;
select season, count(*) riders, count(*) filter (where money = official_money) our_sum_exact,
       count(*) filter (where official_rank<=50 and money = official_money) top50_our_exact
 from horsegpt_read.wpra_season_money where official_money is not null group by 1 order by 1;
select board, season, count(*) from horsegpt_read.leaderboards where board in ('wpra_barrels','barrel_horses') group by 1,2 order by 1,2;
select season, rank, name, money from horsegpt_read.leaderboards where board='wpra_barrels' and season in (2024,2025) and rank<=3 order by 1,2;
