-- Undoes 20261224231000. The web version that reads these rows answers without them, so either can go first.
delete from horsegpt.prompts where key = 'chat.thinking';
delete from horsegpt.setting_definitions where key in ('chat_thinking', 'chat_thinking_words', 'chat_thinking_lookup_words');
delete from horsegpt.system_settings where key in ('chat_thinking', 'chat_thinking_words', 'chat_thinking_lookup_words');
