-- Dec 19 2026: a quality rule can say which rows it applies to (row_filter: a SQL condition on the loaded table,
-- null = every row). First use: Equipe rider_name at the same 98% line, measured only on rows that can have a
-- rider (not horse-only STANDINGS classes, not team container starts). The general rider_name rule is unchanged.
-- Undo: UNDO_20261219_pipeline_quality_row_filter.sql.
alter table pipeline.quality_rules add column if not exists row_filter text;
comment on column pipeline.quality_rules.row_filter is
  'SQL condition on the loaded table limiting which rows the rule measures; null = all rows. Admin-set only.';
insert into pipeline.quality_rules (source_slug, field, min_fill_pct, note, row_filter)
select 'equipe_online', 'rider_name', 98,
       'Riders are expected only where a class has riders: horse-only standings and team container rows excluded',
       'class_name !~* ''standings'' and start_id not in (select team_start_id from raw.equipe_team_members)'
where not exists (select 1 from pipeline.quality_rules where source_slug = 'equipe_online' and field = 'rider_name');
