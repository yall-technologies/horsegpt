-- Undoes 20261229040000. Put the older web version back first: the new one reads these rows.
delete from horsegpt.setting_definitions where key in ('chat_guided_flow', 'chat_guided_choices', 'chat_guided_reply_tokens', 'chat_guided_unknown');
delete from horsegpt.system_settings where key in ('chat_guided_flow', 'chat_guided_choices', 'chat_guided_reply_tokens', 'chat_guided_unknown');
delete from horsegpt.prompts where key = 'chat.guided_pick';
