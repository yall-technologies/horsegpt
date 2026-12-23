-- The large search index gets a UUID on every row. The six history logs may never be changed (their own triggers refuse
-- it), so their old rows stay exactly as written and every new row gets a UUID from now on.
-- Undo: web/supabase/undo/UNDO_20261223075400_horsegpt_row_uuids_large.sql

alter table horsegpt.wiki_subject_index add column if not exists row_uuid uuid;
alter table horsegpt.wiki_subject_index alter column row_uuid set default gen_random_uuid();
update horsegpt.wiki_subject_index set row_uuid = gen_random_uuid() where row_uuid is null;
create unique index if not exists wiki_subject_index_row_uuid_uidx on horsegpt.wiki_subject_index (row_uuid);
alter table horsegpt.wiki_subject_index alter column row_uuid set not null;

alter table horsegpt.audit_log add column if not exists row_uuid uuid;
alter table horsegpt.audit_log alter column row_uuid set default gen_random_uuid();
create unique index if not exists audit_log_row_uuid_uidx on horsegpt.audit_log (row_uuid);

alter table horsegpt.data_fix_events add column if not exists row_uuid uuid;
alter table horsegpt.data_fix_events alter column row_uuid set default gen_random_uuid();
create unique index if not exists data_fix_events_row_uuid_uidx on horsegpt.data_fix_events (row_uuid);

alter table horsegpt.fact_change_log add column if not exists row_uuid uuid;
alter table horsegpt.fact_change_log alter column row_uuid set default gen_random_uuid();
create unique index if not exists fact_change_log_row_uuid_uidx on horsegpt.fact_change_log (row_uuid);

alter table horsegpt.people_history add column if not exists row_uuid uuid;
alter table horsegpt.people_history alter column row_uuid set default gen_random_uuid();
create unique index if not exists people_history_row_uuid_uidx on horsegpt.people_history (row_uuid);

alter table horsegpt.sale_events add column if not exists row_uuid uuid;
alter table horsegpt.sale_events alter column row_uuid set default gen_random_uuid();
create unique index if not exists sale_events_row_uuid_uidx on horsegpt.sale_events (row_uuid);

alter table horsegpt.sport_result_upload_log add column if not exists row_uuid uuid;
alter table horsegpt.sport_result_upload_log alter column row_uuid set default gen_random_uuid();
create unique index if not exists sport_result_upload_log_row_uuid_uidx on horsegpt.sport_result_upload_log (row_uuid);
