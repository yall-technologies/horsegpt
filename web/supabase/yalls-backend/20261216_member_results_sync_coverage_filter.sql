CREATE OR REPLACE FUNCTION horsegpt_read.refresh_results_coverage()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  truncate horsegpt_read.results_coverage_by_source;

  -- equine_db: every discipline except barrels/PRCA/roping owners (no overlap with prca_db: sources are ipra/nira/cpra/abcra)
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select r.discipline_id, 'equine_db', 'results', count(*), count(distinct r.event_id), min(e.year), max(e.year)
  from equine_db.results r left join equine_db.events e on e.id = r.event_id
  where r.status::text not in ('rejected','community_pending','under_appeal') and r.discipline_id is not null
  group by r.discipline_id;

  -- barrel_db.results: all barrel rows EXCEPT the two copies already counted elsewhere
  --   source_view 'fact_runs'  = copy of prca_db.runs GB (93,058 rows)
  --   source_view 'abcra_apra' = copy of equine_db raw_abcra_apra rows
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select 'barrel_racing', 'barrel_db', 'results', count(*), count(distinct coalesce(source_platform,'')||':'||coalesce(source_event_id, event_name||event_date)),
         min(case when event_date ~ '^\d{4}' then left(event_date,4)::int end),
         max(case when event_date ~ '^\d{4}' then left(event_date,4)::int end)
  from barrel_db.results
  where coalesce(source_view,'') not in ('fact_runs','abcra_apra');

  -- prca_db: runs (2024-27) + history_results (older seasons); team roping runs split by role
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  with d(code, id) as (values ('TR','team_roping'),('TD','tie_down_roping'),('LB','breakaway_roping'),('SR','steer_roping'),
       ('SW','steer_wrestling'),('BB','bareback'),('SB','saddle_bronc'),('BR','bull_riding'),('GB','barrel_racing'))
  select x.id, 'prca_db', x.t, count(*), count(distinct x.rodeo_id), min(x.season), max(x.season)
  from (
    select case when r.event_code='TR' and r.role like 'HEADER%' then 'team_roping_heading'
                when r.event_code='TR' and r.role like 'HEELER%' then 'team_roping_heeling' else d.id end id,
           'runs' t, r.rodeo_id, r.season
    from prca_db.runs r join d on d.code = r.event_code
    union all
    select d.id, 'history_results', h.rodeo_id, h.season
    from prca_db.history_results h join d on d.code = h.event_code
  ) x group by x.id, x.t;

  -- roping_db: non-PRCA roping sources (same rules as roping_db.equine_results_map)
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select id, 'roping_db', t, count(*), count(distinct ev), min(y), max(y) from (
    select 'breakaway_roping' id, 'wpra_breakaway' t, w.wpra_rodeo_id::text ev, nullif(left(regexp_replace(w.season::text,'\D','','g'),4),'')::int y from roping_db.wpra_breakaway w
    union all select case when coalesce(x.heeler,'')<>'' then 'team_roping_heading' else 'team_roping' end, 'riata_results', x.year||':'||x.event, nullif(left(regexp_replace(x.year::text,'\D','','g'),4),'')::int from roping_db.riata_results x
    union all select 'team_roping_heeling', 'riata_results', x.year||':'||x.event, nullif(left(regexp_replace(x.year::text,'\D','','g'),4),'')::int from roping_db.riata_results x where coalesce(x.heeler,'')<>''
    union all select case when g.class_name ~* 'tie|calf' then 'tie_down_roping' when g.class_name ~* 'breakaway' then 'breakaway_roping'
                          when g.class_name ~* 'head' then 'team_roping_heading' when g.class_name ~* 'heel' then 'team_roping_heeling' else 'team_roping' end,
                     'gbf_results', g.year||':'||g.event, nullif(left(regexp_replace(g.year::text,'\D','','g'),4),'')::int from roping_db.gbf_results g
    union all select 'team_roping_heading', 'jackpot_results', j.association||':'||j.event_id, null::int from roping_db.jackpot_results j
    union all select 'team_roping_heeling', 'jackpot_results', j.association||':'||j.event_id, null::int from roping_db.jackpot_results j
  ) u group by id, t;

  -- Rollups for umbrella disciplines (kept apart: source_db = 'rollup', never added to rows_direct)
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select 'racing', 'rollup', 'all racing_* disciplines', coalesce(sum(rows),0), sum(events), min(first_year), max(last_year)
  from horsegpt_read.results_coverage_by_source where discipline_id like 'racing\_%' and source_db <> 'rollup';
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select 'rodeo', 'rollup', 'all rodeo event disciplines', coalesce(sum(c.rows),0), sum(c.events), min(c.first_year), max(c.last_year)
  from horsegpt_read.results_coverage_by_source c join equine_db.disciplines k on k.id = c.discipline_id
  where c.source_db <> 'rollup' and k.id <> 'rodeo' and k.family in ('rodeo_timed','rodeo_rough_stock');
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select 'youth_rodeo', 'rollup', 'equine_db rows from college/high school/junior rodeo sources', count(*), count(distinct r.event_id), min(e.year), max(e.year)
  from equine_db.results r join equine_db.sources so on so.id = r.source_id left join equine_db.events e on e.id = r.event_id
  where so.slug ~* '^(nira|nhsra|njhra|youth|hs_|college)' and r.status::text not in ('rejected','community_pending','under_appeal');
end $function$

;
