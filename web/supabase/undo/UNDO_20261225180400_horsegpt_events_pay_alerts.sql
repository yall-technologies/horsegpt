-- Undo of 20261225180400_horsegpt_events_pay_alerts.sql. Put the older web version back first.
delete from core.node_sources where home_table in ('event_payments', 'event_notices');
drop trigger if exists entries_paid_how on horsegpt.entries;
drop function if exists horsegpt.entry_paid_how();
alter table horsegpt.entries drop column if exists paid_how;
drop function if exists horsegpt.event_owed_by(uuid, uuid);
drop function if exists horsegpt.my_event_owed(uuid);
drop function if exists horsegpt.record_event_payment(text, uuid, uuid, integer, text, text);
drop function if exists horsegpt.refund_event_payment(text);
drop function if exists horsegpt.event_search_save(text, jsonb, boolean);
drop function if exists horsegpt.event_fits(horsegpt.events, jsonb);
drop function if exists horsegpt.event_tell(uuid, text, text, uuid, text, text, text);
drop function if exists horsegpt.event_notices_run();
alter table horsegpt.saved_alerts drop column if exists filters, drop column if exists weekly;
delete from horsegpt.setting_definitions where app_id = 'events-entries' and key = 'event_pay_parts_max';
delete from horsegpt.system_settings where key = 'event_pay_parts_max';
delete from horsegpt.feature_flags where key = 'event_card_pay';
drop table if exists horsegpt.event_notices;
drop table if exists horsegpt.event_payments;
