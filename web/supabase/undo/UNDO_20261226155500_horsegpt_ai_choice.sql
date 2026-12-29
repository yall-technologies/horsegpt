-- Undo of 20261226155500_horsegpt_ai_choice.sql. Put the older code back FIRST: the new code needs these settings, and without them it reads nothing.
-- The older code uses the built-in cloud accounts again whenever no account is added in Admin. What Admin changed in these settings is lost.
drop function if exists horsegpt.extraction_wait(uuid);
drop function if exists horsegpt.admin_set_ai_account_place(uuid, text, text);
alter table horsegpt.ai_accounts drop constraint if exists ai_accounts_own_not_ollama_com;
alter table horsegpt.ai_accounts drop column if exists runs_on;
alter table horsegpt.system_settings drop constraint if exists system_settings_ai_use;
delete from horsegpt.setting_definitions where key like 'ai\_use\_%' or key like 'ai\_builtin\_model\_%';
delete from horsegpt.system_settings where key like 'ai\_use\_%' or key like 'ai\_builtin\_model\_%';
delete from horsegpt.feature_flags where key = 'cloud_ai';
