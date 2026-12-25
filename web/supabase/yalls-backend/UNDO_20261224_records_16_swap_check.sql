-- Undo of 20261224_records_16_swap_check.sql. Take scripts/loads/pipeline/run_due.py back first, or every load asks for a function that is gone.
begin;
drop function pipeline.stop_swapped(text, text[], timestamptz);
delete from pipeline.settings where key in ('swap_max_pct', 'swap_min_rows');
delete from pipeline.quality_rules where source_slug is null and field = 'place' and swap_pattern is not null;
alter table pipeline.quality_rules drop column swap_pattern, drop column swap_kind;
commit;
