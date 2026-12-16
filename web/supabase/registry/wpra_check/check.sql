\pset pager off
create temp table off_raw(tb text, rank int, name text, hometown text, money numeric, rodeos int);
\copy off_raw from '/Users/superandy/equine_load/wpra_penny/official_2026.csv' csv header
create temp table off as select distinct rank, trim(regexp_replace(name,'\((G|R)\)','')) name, money from off_raw;
create temp table ours as select max(p.rider) rider, sum(payoff) money from barrel_db.wpra_placings p
 where p.payoff>0 and coalesce(p.class_name,'') !~* (select exclude_class_regex from horsegpt_read.season_rules where assoc='wpra') and horsegpt_read.season_for('wpra', horsegpt_read.d(p.start_date), p.rodeo_label, p.sanction_kind)=2026 group by p.rider_norm;
select count(*) official_riders, count(*) filter (where o.rank<=50) top50, count(*) filter (where o.rank<=50 and o2.money=o.money) top50_exact,
       count(*) filter (where o2.money=o.money) all_exact, count(*) filter (where o2.money is null) no_name_match from off o left join ours o2 on o2.rider=o.name;
select o.rank, o.name, o.money official, o2.money ours, o2.money-o.money diff from off o left join ours o2 on o2.rider=o.name
 where o.rank<=50 and o2.money is distinct from o.money order by o.rank;
select b.rank, b.name, b.money board, o.money official, b.money-o.money diff from horsegpt_read.leaderboards b left join off o on o.name=b.name
 where b.board='wpra_barrels' and b.season=2026 and b.rank<=20 order by b.rank;
