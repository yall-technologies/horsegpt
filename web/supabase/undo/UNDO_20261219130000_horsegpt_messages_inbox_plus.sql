-- Undo for 20261219130000_horsegpt_messages_inbox_plus.sql (Messages W31). Puts dm_wants_alert and dm_inbox_ex back to
-- their earlier bodies, removes the auto-reply trigger, the new functions, setting, switches and prompt. The spam
-- columns, folder and page tool tables stay (unused).
drop trigger if exists dm_page_auto_reply on horsegpt_lockbox.dm_messages;
create or replace function horsegpt.dm_wants_alert(p_thread uuid, p_link uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((select m.notify_level = 'all' and (m.muted_until is null or m.muted_until <= now())
                   from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = p_link), true);
$$;
CREATE OR REPLACE FUNCTION horsegpt.dm_inbox_ex(p_box text default 'chats')
  returns table (thread_id uuid, kind text, title text, other_user uuid, other_name text, group_id uuid, team_id uuid,
                 page_id uuid, last_message_at timestamptz, preview text, unread integer, last_from_me boolean,
                 other_read_at timestamptz, state text, muted boolean, pinned boolean, archived boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  select t.id, t.kind,
         case t.kind when 'group' then (select g.name from horsegpt.groups g where g.id = t.group_id)
                     when 'team' then (select p.name from horsegpt.profiles p where p.id = t.team_id)
                     when 'page_channel' then (select p.name from horsegpt.profiles p where p.id = t.page_id)
                     when 'page_inbox' then case when t.customer_link = me.link_id
                                                 then (select p.name from horsegpt.profiles p where p.id = t.page_id)
                                                 else horsegpt.display_name(horsegpt.user_of_link(t.customer_link)) end
                     else coalesce(t.title, horsegpt.display_name(o.uid)) end,
         o.uid, horsegpt.display_name(o.uid), t.group_id, t.team_id, t.page_id, t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz)),
         (select d.sender_link = me.link_id from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         o.read_at, me.state, coalesce(me.muted_until > now(), false), me.pinned, me.archived
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
  left join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at read_at from horsegpt_lockbox.dm_members m
                     where t.kind = 'direct' and m.thread_id = t.id and m.link_id <> me.link_id limit 1) o on true
  where me.link_id = horsegpt_lockbox.my_link()
    and horsegpt.dm_thread_access(t.id)
    and (o.uid is null or not horsegpt.blocked_by_me(o.uid))
    and case coalesce(p_box, 'chats')
          when 'requests' then t.kind = 'direct' and me.state = 'request'
          when 'archived' then me.archived and me.state = 'accepted'
          when 'groups' then t.kind <> 'direct' and not me.archived
          else t.kind = 'direct' and me.state = 'accepted' and not me.archived end
  order by me.pinned desc, t.last_message_at desc limit 200;
$$;
drop function if exists horsegpt.dm_assistant_post(uuid, text);
drop function if exists horsegpt.dm_assistant_pending();
drop function if exists horsegpt.dm_page_auto_reply();
drop function if exists horsegpt.page_tool_set(uuid, text, jsonb);
drop function if exists horsegpt.page_tools_get(uuid);
drop function if exists horsegpt.dm_folder_put(uuid, uuid, boolean);
drop function if exists horsegpt.dm_folder_remove(uuid);
drop function if exists horsegpt.dm_folder_save(uuid, text, text);
drop function if exists horsegpt.dm_folders_list();
drop function if exists horsegpt.dm_spam_set(uuid, boolean);
drop function if exists horsegpt.dm_inbox_view(text, text, uuid);
delete from horsegpt.prompts where key = 'messages.page_assistant';
delete from horsegpt.feature_switches where key in ('messages_folders_on', 'messages_spam_on', 'messages_page_tools_on', 'messages_page_assistant_on');
delete from horsegpt.system_settings where key = 'messages_page_assistant_wait_seconds';
