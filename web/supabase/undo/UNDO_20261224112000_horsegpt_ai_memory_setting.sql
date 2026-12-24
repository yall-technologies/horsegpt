-- Undo of 20261224112000_horsegpt_ai_memory_setting.sql. Put the code of this branch back first: the chat reads this setting. Members' notes stay.
delete from horsegpt.setting_definitions where key = 'ai_memory_max_chars';
delete from horsegpt.system_settings where key = 'ai_memory_max_chars';
