-- Undoes 20261225139995. Put the older web version back first: the new one reads these rows.
delete from horsegpt.setting_definitions where key in ('chat_question_starts', 'chat_order_starts', 'chat_order_words', 'chat_hello_words', 'chat_own_lookups', 'chat_button_lookups', 'chat_line_general');
delete from horsegpt.system_settings where key in ('chat_question_starts', 'chat_order_starts', 'chat_order_words', 'chat_hello_words', 'chat_own_lookups', 'chat_button_lookups', 'chat_line_general');
delete from horsegpt.prompts where key = 'chat.app_help';
