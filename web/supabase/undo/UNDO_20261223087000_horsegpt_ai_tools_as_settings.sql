-- Undo of 20261223087000_horsegpt_ai_tools_as_settings.sql. Put the older web version back first: the new one reads these columns.
drop index if exists horsegpt.known_facts_subject_trgm;
delete from horsegpt.setting_definitions where key in ('ai_platform_first_key', 'ai_emergency_words');
delete from horsegpt.system_settings where key in ('ai_platform_first_key', 'ai_emergency_words');
drop function if exists horsegpt.ai_save_tool(text, boolean, text[], text[], text[], text);
alter table horsegpt.ai_tool_registry
  drop column if exists always_on, drop column if exists ai_tools, drop column if exists words, drop column if exists pages;
CREATE OR REPLACE FUNCTION horsegpt.chat_add_message(p_conversation uuid, p_role text, p_content text, p_citations jsonb DEFAULT '[]'::jsonb, p_actions jsonb DEFAULT '[]'::jsonb, p_model text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid; v_acc text;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_acc := horsegpt_lockbox.conv_access(p_conversation);
  if v_acc is null then raise exception 'Chat not found' using errcode = '42501'; end if;
  if v_acc = 'viewer' then raise exception 'HG_VIEW_ONLY: you can read this project but not add to it' using errcode = '42501'; end if;
  if p_role = 'user' then
    if horsegpt.chat_quota() <> 'ok' then
      raise exception 'HG_CHAT_LIMIT: too many questions; wait and try again' using errcode = '54000';
    end if;
    insert into horsegpt_lockbox.question_log (link_id) values (v_link);
  end if;
  insert into horsegpt_lockbox.messages (conversation_id, link_id, role, content, citations, actions, model)
  values (p_conversation, v_link, p_role, p_content, coalesce(p_citations, '[]'::jsonb),
          coalesce(p_actions, '[]'::jsonb), p_model)
  returning id into v_id;
  update horsegpt_lockbox.conversations set updated_at = now() where id = p_conversation;
  return v_id;
end $function$;
notify pgrst, 'reload schema';
