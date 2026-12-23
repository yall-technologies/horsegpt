-- Every row gets its own UUID: adds row_uuid to the 2 large tables (about 1.5 million and 0.5 million rows; each is rewritten once) whose key is a word or a number.
-- The existing keys keep working. New rows get theirs by default.
-- Undo: web/supabase/undo/UNDO_20261223075400_horsegpt_row_uuids_large.sql

alter table horsegpt.fact_change_log add column if not exists row_uuid uuid not null default gen_random_uuid();
create unique index if not exists fact_change_log_row_uuid_uidx on horsegpt.fact_change_log (row_uuid);
alter table horsegpt.wiki_subject_index add column if not exists row_uuid uuid not null default gen_random_uuid();
create unique index if not exists wiki_subject_index_row_uuid_uidx on horsegpt.wiki_subject_index (row_uuid);
