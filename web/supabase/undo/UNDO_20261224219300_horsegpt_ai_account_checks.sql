-- Undoes 20261224219300. The AI accounts are no longer checked on a timer and the last looks are gone. Notices already sent stay.
drop function if exists horsegpt.svc_ai_accounts_due();
drop function if exists horsegpt.svc_ai_accounts_checked(jsonb);
drop table if exists horsegpt.ai_account_checks;
delete from core.node_sources where home_table = 'ai_account_checks';
delete from horsegpt.setting_definitions where key in ('ai_check_minutes', 'ai_check_tries');
delete from horsegpt.system_settings where key in ('ai_check_minutes', 'ai_check_tries');
