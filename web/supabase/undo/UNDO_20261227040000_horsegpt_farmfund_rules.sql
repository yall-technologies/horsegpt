-- Undo of 20261227040000_horsegpt_farmfund_rules.sql. Admin changes to these settings are lost.
drop function if exists horsegpt.fund_word(text, text);
delete from horsegpt.ai_tool_registry where tool_key = 'farm_programs';
delete from horsegpt.feature_flags where key = 'app_farmfund';
delete from horsegpt.setting_definitions where key like 'farmfund\_%' and app_id = 'farm-funding';
delete from horsegpt.system_settings where key like 'farmfund\_%';
