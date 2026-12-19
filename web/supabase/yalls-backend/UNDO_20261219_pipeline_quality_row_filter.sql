-- Undo for 20261219_pipeline_quality_row_filter.sql: removes the Equipe rule, then the column.
delete from pipeline.quality_rules where source_slug = 'equipe_online' and field = 'rider_name' and row_filter is not null;
alter table pipeline.quality_rules drop column if exists row_filter;
