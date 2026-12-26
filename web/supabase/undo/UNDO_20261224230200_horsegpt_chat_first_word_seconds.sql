-- Undoes 20261224230200. Put the older web version back first: the new one reads this setting.
delete from horsegpt.setting_definitions where key = 'chat_first_word_seconds';
delete from horsegpt.system_settings where key = 'chat_first_word_seconds';
