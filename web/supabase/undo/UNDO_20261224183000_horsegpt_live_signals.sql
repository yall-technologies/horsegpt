-- Undo of 20261224183000_horsegpt_live_signals.sql. Undo this branch's code first: the app calls these functions.
-- The counts are dropped with their table. They hold no names, phones or emails.
drop function if exists horsegpt.admin_signals(integer);
drop function if exists horsegpt.signal_speed(timestamptz, text, text, numeric);
drop function if exists horsegpt.svc_signal_crash(text);
drop function if exists horsegpt.signals_note(jsonb);
delete from core.node_sources where home_table = 'signal_minutes';
drop table if exists horsegpt.signal_minutes;
delete from horsegpt.slo_rules where rule_key in ('signal_speed_ms', 'signal_failed_per_1000', 'signal_db_full_percent');
delete from horsegpt.setting_definitions where key in ('signals_sample_percent', 'signals_sends_per_hour');
delete from horsegpt.system_settings where key in ('signals_sample_percent', 'signals_sends_per_hour');
