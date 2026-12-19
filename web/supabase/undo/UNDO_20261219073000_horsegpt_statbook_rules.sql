-- Undo for migrations/20261219073000_horsegpt_statbook_rules.sql (StatBook rules as data). Removes only what that file
-- added: its settings and switch rows, the two new tables, the new functions, its source rows and the results_key column.
-- Admin changes made meanwhile stay in audit_log. Nothing else changes.

drop function if exists horsegpt.admin_set_results_source(text, boolean, boolean, text);
drop function if exists horsegpt.results_sources();
drop function if exists horsegpt.results_owner_active(uuid);
delete from horsegpt.data_sources where results_key in ('barrel', 'wpra', 'prca', 'equine', 'rider_added', 'producer_upload');
drop index if exists horsegpt.data_sources_results_key_uq;
alter table horsegpt.data_sources drop column if exists results_key;
alter table horsegpt.data_sources drop column if exists results_latest_on, drop column if exists results_rows, drop column if exists results_changed_at;

drop function if exists horsegpt.admin_set_result_audience_default(text, text, text);
drop function if exists horsegpt.result_audience_default(text);
drop table if exists horsegpt.result_audience_defaults;

drop function if exists horsegpt.admin_set_results_list_item(text, text, text, jsonb, int, boolean, text);
drop table if exists horsegpt.results_lists;

drop function if exists horsegpt.results_settings();
drop function if exists horsegpt.results_switch_on(text);
drop function if exists horsegpt.results_switches();
delete from horsegpt.feature_flags
 where key like 'results\_%' or key in ('app_results_standings', 'visitors_results', 'ai_tool_search_published_results',
   'ai_tool_standings', 'ai_tool_find_past_events', 'ai_tool_event_placings', 'ai_tool_sire_progeny', 'ai_tool_sales_and_payouts',
   'ai_tool_chances_of_placing', 'ai_tool_where_to_enter', 'ai_tool_confirm_my_horse');
delete from horsegpt.system_settings where key like 'results\_%';
