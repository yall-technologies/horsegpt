-- Undo for 20261219080400_horsegpt_ai_accounts_pool.sql. Removes only what that file added: the four AI account
-- settings, the account, model and preset tables, their functions, and the Vault keys it stored.
begin;
do $$ begin
  if to_regclass('vault.secrets') is not null then
    execute 'delete from vault.secrets where name like ''horsegpt\_ai\_account\_%''';
  end if;
end $$;
drop function if exists horsegpt.ai_account_report(uuid, boolean, text);
drop function if exists horsegpt.ai_pool(text);
drop function if exists horsegpt.ai_search_accounts();
drop function if exists horsegpt.ai_account_secret(uuid);
drop function if exists horsegpt.admin_set_preset_model(text, uuid, int, text);
drop function if exists horsegpt.admin_save_ai_preset(text, text, text, boolean, int, text);
drop function if exists horsegpt.admin_save_ai_model(uuid, text, text, boolean, boolean, text);
drop function if exists horsegpt.admin_set_ai_account_key(uuid, text, text);
drop function if exists horsegpt.admin_save_ai_account(uuid, text, text, int, boolean, text);
drop function if exists horsegpt.ai_admin_guard(text);
drop table if exists horsegpt.ai_preset_models;
drop table if exists horsegpt.ai_presets;
drop table if exists horsegpt.ai_models;
drop table if exists horsegpt.ai_accounts;
delete from horsegpt.system_settings where key in
  ('ai_account_cooldown_seconds', 'ai_account_failures_to_trip', 'ai_max_tries', 'ai_model_list_wait_seconds');
commit;
