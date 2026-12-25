-- Undo of 20261225_pipeline_swap_fields.sql. The four sites' names are then not checked for swapped columns.
delete from pipeline.quality_rules where note = 'swap fields: this site''s own name column';
