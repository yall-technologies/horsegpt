-- Undo for 20261219_load_saddlebook_nbha.sql: removes only the rows that load added (by their source label)
-- and clears the flag it put on the earlier thin SaddleBook rows.
delete from barrel_db.results where source_view in ('saddlebook_full', 'nbha_show_results');
update barrel_db.results set dup_reason = null where dup_reason = 'replaced_by_sb_full_20261219';
