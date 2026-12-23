-- Undo for 20261223075400_horsegpt_row_uuids_large.sql.
alter table horsegpt.sport_result_upload_log drop column if exists row_uuid;
alter table horsegpt.sale_events drop column if exists row_uuid;
alter table horsegpt.people_history drop column if exists row_uuid;
alter table horsegpt.fact_change_log drop column if exists row_uuid;
alter table horsegpt.data_fix_events drop column if exists row_uuid;
alter table horsegpt.audit_log drop column if exists row_uuid;
alter table horsegpt.wiki_subject_index drop column if exists row_uuid;
