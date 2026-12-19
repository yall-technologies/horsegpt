-- Undo for 20261219134000_horsegpt_messages_page_channels_plus.sql (Messages W35). Removes the new functions, settings
-- and switches. Questions, answers, QR tokens, suggestions and kept translations stay (unused).
drop function if exists horsegpt.page_directory(text, text);
drop function if exists horsegpt.page_translation_put(uuid, text, text);
drop function if exists horsegpt.page_translations_get(uuid[], text);
drop function if exists horsegpt.page_suggestion_decide(uuid, boolean, text);
drop function if exists horsegpt.page_suggestions_list(uuid);
drop function if exists horsegpt.page_suggest(uuid, text, jsonb);
drop function if exists horsegpt.page_qr_open(text);
drop function if exists horsegpt.page_qr_token(uuid, boolean);
drop function if exists horsegpt.page_question_close(uuid);
drop function if exists horsegpt.page_questions_for(uuid[]);
drop function if exists horsegpt.page_answer(uuid, integer, text);
drop function if exists horsegpt.page_question_ok(uuid);
drop function if exists horsegpt.page_question_ask(uuid, text, jsonb);
drop function if exists horsegpt.page_update_media(uuid, text, jsonb, uuid);
delete from horsegpt.feature_switches where key in ('messages_page_questions_on', 'messages_page_qr_on', 'messages_page_suggestions_on',
  'messages_page_translate_on', 'messages_page_directory_on');
delete from horsegpt.system_settings where key in ('messages_suggestions_daily_limit', 'messages_page_directory_size');
