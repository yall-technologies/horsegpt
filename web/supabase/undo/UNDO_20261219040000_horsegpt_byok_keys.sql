-- Undo of 20261219040000_horsegpt_byok_keys.sql. Deletes every saved member AI key (they are sealed; nothing else
-- depends on them) and the billing_source column (usage rows stay; their payer label is lost).
begin;
alter table horsegpt.ai_usage drop column if exists billing_source;
drop function if exists horsegpt.byok_delete();
drop function if exists horsegpt.byok_save(text, text, text, jsonb, text, text);
drop table if exists horsegpt.ai_own_keys;
commit;
