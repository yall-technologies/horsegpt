-- Undo for 20261219133000_horsegpt_messages_safety_signals.sql (Messages W34). Removes the new functions, settings and
-- switches. member_abroad, member_time_daily and member_chat_prefs.location_notice stay (unused).
drop function if exists horsegpt.guardian_teen_insights(uuid);
drop function if exists horsegpt.dm_time_wanted();
drop function if exists horsegpt.dm_time_add(text, integer);
drop function if exists horsegpt.dm_block_and_report(uuid, text, text);
drop function if exists horsegpt.dm_new_chat_card(uuid);
drop function if exists horsegpt.dm_trust_signals(uuid, uuid);
drop function if exists horsegpt.dm_location_notice_on();
drop function if exists horsegpt.dm_location_notice_set(boolean);
drop function if exists horsegpt.dm_country_hint(text);
delete from horsegpt.feature_switches where key in ('messages_safety_card_on', 'messages_block_report_on', 'messages_location_notice_on',
  'messages_location_notice_default_on', 'messages_parent_insights_on');
delete from horsegpt.system_settings where key in ('messages_safety_card_days', 'messages_home_countries',
  'messages_time_heartbeat_max_seconds', 'messages_parent_insight_days');
