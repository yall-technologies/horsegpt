-- Undo of 20261225200100_horsegpt_app_switches.sql. Undo the code first: the front door asks app_state on every page.
-- Shares, roles and plans already set on a switch stay in its row; nothing reads them after this.
drop trigger if exists ingest_runs_import_stop on horsegpt.ingest_runs;
drop trigger if exists learn_affiliate_earnings_payout_stop on horsegpt.learn_affiliate_earnings;
drop trigger if exists creator_earnings_payout_stop on horsegpt.creator_earnings;
drop trigger if exists affiliate_ledger_payout_stop on horsegpt.affiliate_ledger;
drop function if exists horsegpt.import_stop();
drop function if exists horsegpt.payout_stop_learn();
drop function if exists horsegpt.payout_stop();
drop function if exists horsegpt.admin_switch_audiences();
drop function if exists horsegpt.admin_switch_audience(text, integer, text[], text[], text);
drop function if exists horsegpt.app_state();
update horsegpt.feature_flags set enabled = false where key = 'app_meet' and changed_by is null;
delete from horsegpt.rule_facts where source = 'switch';
delete from horsegpt.setting_definitions where key = 'maintenance_note';
delete from horsegpt.system_settings where key = 'maintenance_note';
