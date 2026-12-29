-- Undo of 20261226169920_horsegpt_ai_adapter.sql. Put the older code back FIRST: the new code needs these settings.
-- Lost: the waits Admin set, which models were put behind the look-up preset, and whole account names in the usage list (the first 30 letters stay).
drop function if exists horsegpt.ai_pool_waits(text);
drop function if exists horsegpt.admin_set_preset_model_wait(text, uuid, int, text, int);
alter table horsegpt.ai_preset_models drop column if exists timeout_ms;
alter table horsegpt.ai_usage drop column if exists provider_label;
delete from horsegpt.ai_presets where slug = 'embed';
delete from horsegpt.setting_definitions where key in ('ai_first_word_seconds', 'ai_whole_reply_seconds', 'ai_paper_reply_seconds', 'ai_chat_answer_seconds', 'ai_use_embed');
delete from horsegpt.system_settings where key in ('ai_first_word_seconds', 'ai_whole_reply_seconds', 'ai_paper_reply_seconds', 'ai_chat_answer_seconds', 'ai_use_embed');
