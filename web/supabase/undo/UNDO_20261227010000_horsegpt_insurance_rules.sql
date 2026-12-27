-- Undo of 20261227010000_horsegpt_insurance_rules.sql. Put the older web version back first: the new one reads these settings.
drop function if exists horsegpt.cover_word(text, text);
delete from horsegpt.ai_tool_registry where tool_key = 'insurance_and_claims';
delete from horsegpt.prompts where key = 'insurance.paper_read';
delete from horsegpt.setting_definitions where app_id = 'insurance' and key like 'insurance\_%';
delete from horsegpt.system_settings where category = 'Insurance' and key like 'insurance\_%';
delete from horsegpt.feature_flags where key in ('insurance_clock', 'insurance_badge', 'insurance_badge_default', 'insurance_value_check', 'insurance_packet_links', 'insurance_quotes', 'insurance_paper_read');
