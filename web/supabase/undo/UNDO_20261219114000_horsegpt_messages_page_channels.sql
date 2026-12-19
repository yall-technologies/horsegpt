-- Undo for change file M5 (20261219114000_horsegpt_messages_page_channels.sql).
-- Removes the page functions, guards and settings rows; restores dm_thread_access, dm_inbox_ex and dm_thread_info to
-- their M3 bodies. The customer_link column, text_optins and page_updates stay (unused); dropping a table or column
-- needs Kinnon's go. Page conversations made while M5 was on stay in the table but are no longer reachable.
drop trigger if exists dm_page_inbox_notify on horsegpt_lockbox.dm_messages;
drop trigger if exists guard_dm_page_threads on horsegpt_lockbox.dm_messages;
drop function if exists horsegpt.dm_page_inbox_notify();
drop function if exists horsegpt.guard_dm_page_threads();
drop function if exists horsegpt.text_list(uuid);
drop function if exists horsegpt.text_optin_state(uuid);
drop function if exists horsegpt.text_optin_set(uuid, boolean);
drop function if exists horsegpt.page_update_reach(uuid);
drop function if exists horsegpt.page_update_send(uuid, text, boolean, uuid);
drop function if exists horsegpt.page_channel_counts(uuid);
drop function if exists horsegpt.page_text_recipients(uuid);
drop function if exists horsegpt.page_inbox(uuid);
drop function if exists horsegpt.dm_page_inbox_open(uuid);
drop function if exists horsegpt.dm_page_open(uuid);
drop function if exists horsegpt.dm_page_inbox_rule(uuid, uuid);
delete from horsegpt.system_settings
 where key in ('messages_text_consent_version', 'messages_text_consent_text', 'messages_text_sender');
drop index if exists horsegpt_lockbox.dm_threads_one_page_inbox;
drop index if exists horsegpt_lockbox.dm_threads_one_page_channel;
alter table horsegpt_lockbox.dm_threads drop constraint if exists dm_threads_customer_check;

create or replace function horsegpt.dm_thread_access(p_thread uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case t.kind
      when 'direct' then exists (select 1 from horsegpt_lockbox.dm_members m
                                 where m.thread_id = t.id and m.link_id = horsegpt_lockbox.my_link())
      when 'group' then horsegpt.in_group(t.group_id)
      when 'team' then horsegpt.is_team_member(t.team_id)
      else false end
    from horsegpt_lockbox.dm_threads t where t.id = p_thread), false);
$$;

create or replace function horsegpt.dm_inbox_ex(p_box text default 'chats')
  returns table (thread_id uuid, kind text, title text, other_user uuid, other_name text, group_id uuid, team_id uuid,
                 page_id uuid, last_message_at timestamptz, preview text, unread integer, last_from_me boolean,
                 other_read_at timestamptz, state text, muted boolean, pinned boolean, archived boolean)
  language sql stable security definer set search_path = ''
as $$
  select t.id, t.kind,
         case t.kind when 'group' then (select g.name from horsegpt.groups g where g.id = t.group_id)
                     when 'team' then (select p.name from horsegpt.profiles p where p.id = t.team_id)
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

create or replace function horsegpt.dm_thread_info(p_thread uuid)
  returns table (thread_id uuid, kind text, title text, group_id uuid, team_id uuid, page_id uuid, member_count integer,
                 muted boolean, pinned boolean, archived boolean)
  language sql stable security definer set search_path = ''
as $$
  select t.id, t.kind,
         case t.kind when 'group' then (select g.name from horsegpt.groups g where g.id = t.group_id)
                     when 'team' then (select p.name from horsegpt.profiles p where p.id = t.team_id)
                     else t.title end,
         t.group_id, t.team_id, t.page_id,
         case t.kind when 'group' then (select count(*)::int from horsegpt.group_members gm
                                        where gm.group_id = t.group_id and gm.status = 'active')
                     when 'team' then (select count(*)::int + 1 from horsegpt.org_members om
                                       where om.profile_id = t.team_id and om.status = 'active')
                     else (select count(*)::int from horsegpt_lockbox.dm_members m where m.thread_id = t.id) end,
         coalesce(me.muted_until > now(), false), coalesce(me.pinned, false), coalesce(me.archived, false)
  from horsegpt_lockbox.dm_threads t
  left join horsegpt_lockbox.dm_members me on me.thread_id = t.id and me.link_id = horsegpt_lockbox.my_link()
  where t.id = p_thread and horsegpt.dm_thread_access(t.id);
$$;
