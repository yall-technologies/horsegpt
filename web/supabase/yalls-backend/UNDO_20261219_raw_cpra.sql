-- Undo for 20261219_raw_cpra.sql: drops only the two tables that load made, and its source row.
drop table raw.cpra_results_rows;
drop table raw.cpra_results_posts;
delete from pipeline.load_runs where source_slug = 'cpra';
delete from pipeline.sources where slug = 'cpra';
