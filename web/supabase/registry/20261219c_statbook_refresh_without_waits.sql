-- Results summaries refreshed without making readers wait (Dec 19, loads lane finding). The existing
-- horsegpt_read.refresh_summaries() empties barrel_events, leaderboards, wpra_season_money and discipline_counts with
-- TRUNCATE, which locks each table against every reader until the 3 to 4 minute refresh ends, so event pages,
-- standings and coverage hang while it runs (now hourly, after each load).
-- This adds ONE new function with the same body, except each TRUNCATE is a DELETE. A DELETE inside one transaction
-- does not block readers: until it commits they keep reading the old rows, then they see the new ones at once.
-- The tables, the read functions and the app stay as they are, and the old function is left untouched.
-- A second run that starts while one is going is skipped (advisory lock), so two refreshes never pile up.
-- Use: select horsegpt_read.refresh_summaries_live();   (returns false when skipped)
-- Undo: UNDO_20261219c_statbook_refresh_without_waits.sql

create function horsegpt_read.refresh_summaries_live()
returns boolean language plpgsql security definer set search_path to '' as $$
begin
  if not pg_try_advisory_xact_lock(hashtext('horsegpt_read.refresh_summaries')) then return false; end if;

  delete from horsegpt_read.barrel_events;
  insert into horsegpt_read.barrel_events
  select r.source_event_id, max(r.event_name), min(horsegpt_read.d(r.event_date)), max(r.city), max(r.state),
         max(r.source_platform), count(*),
         sum(r.payout) filter (where not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)),
         max(r.source_url)
  from barrel_db.results r where r.source_event_id is not null group by r.source_event_id;

  delete from horsegpt_read.leaderboards;
  -- PRCA world standings as published, one board per event (prca_gb = barrels, prca_tr = team roping, ...).
  insert into horsegpt_read.leaderboards
  select distinct on (s.event_code, s.season, s.rank) 'prca_' || lower(s.event_code), s.season, s.rank, 'rider', 'prca',
         regexp_replace(s.contestant_id, '\.0$', ''), s.contestant_name, s.hometown, s.earnings, null
  from prca_db.world_standings s where s.rank is not null and s.contestant_name is not null
  order by s.event_code, s.season, s.rank, s.earnings desc nulls last;

  -- WPRA season money (ours, then official figures beside it).
  delete from horsegpt_read.wpra_season_money;
  insert into horsegpt_read.wpra_season_money (season, rider_norm, rider, money, results)
  select season, rider_norm, max(rider), sum(payoff), count(*)
  from (select horsegpt_read.season_for('wpra', horsegpt_read.d(p.start_date), p.rodeo_label, p.sanction_kind) season,
               p.rider_norm, p.rider, p.payoff
        from barrel_db.wpra_placings p, horsegpt_read.season_rules r
        where r.assoc = 'wpra' and p.payoff > 0 and p.rider_norm is not null
          and coalesce(p.class_name,'') !~* coalesce(r.exclude_class_regex, '^$x')
          and (coalesce(p.place,'') <> '' or coalesce(p.class_name,'') ~* coalesce(r.unplaced_counts_regex, '^$x'))) w
  where season is not null group by season, rider_norm;
  insert into horsegpt_read.wpra_season_money (season, rider_norm, rider, money, results, official_rank, official_money)
  select o.season, o.rider_norm, o.name, null, null, o.rank, o.money from barrel_db.wpra_world_standings o
  where o.rider_norm is not null
  on conflict (season, rider_norm) do update set official_rank = excluded.official_rank, official_money = excluded.official_money;

  -- wpra_barrels board: official standings where published, else our sum (top 100).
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

  -- barrel_horses board by WPRA season window (all barrel sources count; NFR to the season that just ended).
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

  delete from horsegpt_read.discipline_counts;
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
  return true;
end $$;

revoke all on function horsegpt_read.refresh_summaries_live() from public, anon, authenticated;
