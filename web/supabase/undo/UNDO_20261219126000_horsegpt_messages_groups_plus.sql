-- Undo for 20261219126000_horsegpt_messages_groups_plus.sql (Messages M13 / W27). Puts mentions back to @name and
-- @all, removes the new functions and switches. The new columns and the invite link table stay (unused).
create or replace function horsegpt.dm_fill_mentions() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare t record; v_sender uuid := horsegpt.user_of_link(new.sender_link); r record;
begin
  if new.body is null or position('@' in new.body) = 0 then return new; end if;
  select th.kind into t from horsegpt_lockbox.dm_threads th where th.id = new.thread_id;
  if t.kind in ('group', 'team') and new.body ~* '(^|[^[:alnum:]_])@all([^[:alnum:]_]|$)' then
    insert into horsegpt_lockbox.dm_mentions (message_id, link_id, kind)
    select new.id, m.link_id, 'all' from horsegpt_lockbox.dm_members m
    where m.thread_id = new.thread_id and m.link_id <> new.sender_link and m.state = 'accepted'
    on conflict do nothing;
  end if;
  insert into horsegpt_lockbox.dm_mentions (message_id, link_id, kind)
  select distinct new.id, l.link_id, 'person'
  from regexp_matches(new.body, '@([A-Za-z0-9_.-]{2,40})', 'g') h(x)
  join horsegpt.accounts a on a.public_handle = lower(h.x[1])
  join horsegpt_lockbox.links l on l.user_id = a.user_id
  where l.link_id <> new.sender_link and horsegpt.dm_thread_access_for(a.user_id, new.thread_id)
  on conflict do nothing;
  for r in select mn.link_id, horsegpt.user_of_link(mn.link_id) uid from horsegpt_lockbox.dm_mentions mn
           where mn.message_id = new.id loop
    if not exists (select 1 from horsegpt.blocks b where (b.blocker = r.uid and b.blocked = v_sender)
                                                      or (b.blocker = v_sender and b.blocked = r.uid))
       and coalesce((select m.notify_level from horsegpt_lockbox.dm_members m
                     where m.thread_id = new.thread_id and m.link_id = r.link_id), 'all') <> 'none' then
      perform horsegpt.notify(r.uid, 'messages', 'mention', 'You were mentioned', null,
                              '/messages/' || new.thread_id, v_sender, 'thread', new.thread_id);
    end if;
  end loop;
  return new;
end $$;
drop function if exists horsegpt.dm_invite_join(text);
drop function if exists horsegpt.dm_invite_open(text);
drop function if exists horsegpt.dm_invite_link(uuid, boolean);
drop function if exists horsegpt.dm_welcome(uuid);
drop function if exists horsegpt.dm_welcome_set(uuid, text);
drop function if exists horsegpt.dm_chat_members(uuid);
drop function if exists horsegpt.dm_label_set(uuid, uuid, text, text);
drop function if exists horsegpt.dm_is_chat_admin(uuid);
delete from horsegpt.feature_switches where key in ('messages_labels_on', 'messages_role_mentions_on', 'messages_invite_links_on',
  'messages_welcome_on');
