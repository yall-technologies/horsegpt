-- Undo of 20261227050000_horsegpt_legal_library.sql. Put the older web version back first, and undo 050200 and 050100 before this. Changed wording in the library is lost.
drop function if exists horsegpt.admin_legal_template(text, jsonb, text);
drop function if exists horsegpt.admin_legal_notice(text, jsonb, text);
drop table if exists horsegpt.legal_notices;
drop table if exists horsegpt.legal_templates;
delete from horsegpt.feature_flags where key in ('papers_library', 'papers_care_plans', 'papers_state_signs');
delete from horsegpt.setting_definitions where key in ('papers_advice_note', 'papers_draft_note', 'papers_new_per_day', 'papers_sends_per_day', 'papers_remind_days');
delete from horsegpt.system_settings where key in ('papers_advice_note', 'papers_draft_note', 'papers_new_per_day', 'papers_sends_per_day', 'papers_remind_days');
delete from core.node_sources where home_table in ('legal_templates', 'legal_notices');
delete from horsegpt.ai_tool_registry where tool_key = 'papers_draft';
