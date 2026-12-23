-- Undo for 20261223075400_horsegpt_row_uuids_large.sql.
alter table horsegpt.wiki_subject_index drop column if exists row_uuid;
alter table horsegpt.fact_change_log drop column if exists row_uuid;
