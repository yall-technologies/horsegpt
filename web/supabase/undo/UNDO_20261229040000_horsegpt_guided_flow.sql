-- Undoes 20261229040000. Put the older web version back first: the new one reads these rows.
-- If 20261226091600 is on too, keep the four word lists (the last four names in each list): it reads them as well.
delete from horsegpt.setting_definitions where key in ('chat_guided_flow', 'chat_guided_choices', 'chat_guided_reply_tokens', 'chat_guided_seconds', 'chat_guided_instruction', 'chat_guided_unknown', 'chat_question_starts', 'chat_order_starts', 'chat_order_words', 'chat_hello_words');
delete from horsegpt.system_settings where key in ('chat_guided_flow', 'chat_guided_choices', 'chat_guided_reply_tokens', 'chat_guided_seconds', 'chat_guided_instruction', 'chat_guided_unknown', 'chat_question_starts', 'chat_order_starts', 'chat_order_words', 'chat_hello_words');
