-- Rename a chat from the sidebar. Like the other chat door functions, it only touches the
-- signed-in member's own chats (matched through their lockbox link).
create or replace function horsegpt.chat_rename(p_conversation uuid, p_title text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_title text := left(btrim(coalesce(p_title, '')), 120);
begin
  if horsegpt_lockbox.my_link() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_title = '' then raise exception 'HG_BAD_TITLE: type a name for this chat' using errcode = '22023'; end if;
  update horsegpt_lockbox.conversations c set title = v_title
  where c.id = p_conversation and c.link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Chat not found' using errcode = '42501'; end if;
end $$;

revoke all on function horsegpt.chat_rename(uuid, text) from public, anon;
grant execute on function horsegpt.chat_rename(uuid, text) to authenticated;
