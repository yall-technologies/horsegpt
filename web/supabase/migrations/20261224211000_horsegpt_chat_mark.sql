-- An open chat or the inbox asks "did anything change?" and gets a short mark, so it can catch up by itself after a lost signal.
-- The mark says nothing about who wrote or what. Someone who isn't in the chat gets nothing back.
-- Adds one setting and one read-only function. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224211000_horsegpt_chat_mark.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('chat_check_seconds', '10'::jsonb, false, false, 'How often an open chat or the inbox asks whether there is a new message. It also asks right away when the signal comes back.', 'integer', 5, 300, null, false, 'Open chats look for new messages every', 'Messages', 'seconds')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'messages', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'chat_check_seconds'
on conflict (key) do nothing;

-- p_chat is a private conversation or a group; null is my whole inbox. It covers the newest 50 messages, one screen; a message taken down changes it too, so it disappears.
create or replace function horsegpt.chat_mark(p_chat uuid default null)
returns table (mark text, every_seconds integer) language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_link uuid;
  v text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_link := horsegpt_lockbox.my_link();
  if p_chat is null then
    select concat_ws('|', (select max(t.last_message_at) from horsegpt_lockbox.dm_members m join horsegpt_lockbox.dm_threads t on t.id = m.thread_id where m.link_id = v_link),
                          (select max(m.last_read_at) from horsegpt_lockbox.dm_members m where m.link_id = v_link),
                          (select max(b.created_at) from horsegpt.barnline_threads b where v_me in (b.member_a, b.member_b)), 'inbox') into v;
  elsif exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_chat and m.link_id = v_link) then
    if horsegpt.blocked_by_me(horsegpt.dm_other(p_chat)) then return; end if;
    select string_agg(q.id::text || (q.hidden_at is not null), ',') into v from (select d.id, d.hidden_at from horsegpt_lockbox.dm_messages d where d.thread_id = p_chat order by d.created_at desc, d.id limit 50) q;
  elsif exists (select 1 from horsegpt.barnline_threads b where b.id = p_chat and v_me in (b.member_a, b.member_b)) then
    select string_agg(q.id::text, ',') into v from (select b.id from horsegpt.barnline_messages b where b.thread_id = p_chat order by b.created_at desc, b.id limit 50) q;
  elsif horsegpt.in_group(p_chat) then
    select string_agg(q.id::text || (q.hidden_at is not null), ',') into v from (select d.id, d.hidden_at from horsegpt_lockbox.group_messages d where d.group_id = p_chat order by d.created_at desc, d.id limit 50) q;
  else
    return;
  end if;
  return query select md5(coalesce(v, 'empty')), coalesce(horsegpt.setting_int('chat_check_seconds'), 10);
end $$;
revoke all on function horsegpt.chat_mark(uuid) from public, anon;
grant execute on function horsegpt.chat_mark(uuid) to authenticated;
