-- Undo for 20261219_pipeline_quality_row_filter_json.sql: drops the JSON check and puts the old value back.
-- Only useful together with the old quality.py; the current quality.py refuses non-JSON filters.
alter table pipeline.settings drop constraint if exists settings_quality_timeout_min;
delete from pipeline.settings where key = 'quality_check_timeout_s';
alter table pipeline.quality_rules drop constraint if exists quality_rules_row_filter_json;
update pipeline.quality_rules q set row_filter = b.row_filter
  from pipeline.bak_20261219_row_filter b
 where q.source_slug = b.source_slug and q.field = b.field;
comment on column pipeline.quality_rules.row_filter is
  'SQL condition on the loaded table limiting which rows the rule measures; null = all rows. Admin-set only.';
drop table if exists pipeline.bak_20261219_row_filter;
