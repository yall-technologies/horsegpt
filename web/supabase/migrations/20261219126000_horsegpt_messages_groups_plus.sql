-- Messages (BarnLine) change file M13 for build package W27: member labels, role mentions, invite links, welcome
-- note, owner hand-over (BarnLine spec v2, DB change M13 groups_plus).
--   1. dm_members.label (a member's tag in this chat: Vet, Farrier, Owner) and nickname (what they're called here;
--      W36 shows it). Members set their own; chat admins set anyone's.
--   2. Role mentions: "@vet" alerts everyone tagged Vet in that group or team chat (same alert rules as @name).
--   3. dm_threads.welcome_text: chat admins write a welcome note shown at the top of the chat.
--   4. Invite links (dm_invite_links): a chat admin makes or resets a link for a group chat; opening it asks the Group
--      to let me in with the Group's own rule (open: in at once; ask-to-join: a request the group admins answer;
--      invite-only: refused). That Group rule IS the join approval, so there is no second gate. invite_ref stays empty
--      until InviteClub's door brings in people who aren't members yet (join-up).
--   5. Owner hand-over is NOT in this file: changing a member's role column reads to the database pipeline as a
--      role change and is refused, so it waits for a decision (Groups' own function, or a pipeline rule for the
--      role column).
--   6. dm_chat_members: the people in a chat with role, tag and nickname (chat info).
--   Switches messages_labels_on, messages_role_mentions_on, messages_invite_links_on, messages_welcome_on.
-- Undo: undo/UNDO_20261219126000_horsegpt_messages_groups_plus.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

alter table horsegpt_lockbox.dm_members
  add column if not exists label text check (label is null or char_length(label) between 1 and 40),
  add column if not exists nickname text check (nickname is null or char_length(nickname) between 1 and 40);
alter table horsegpt_lockbox.dm_threads
  add column if not exists welcome_text text check (welcome_text is null or char_length(welcome_text) <= 1000);

create table if not exists horsegpt_lockbox.dm_invite_links (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{16,64}$'),
  created_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  invite_ref uuid);
create unique index if not exists dm_invite_links_one_live on horsegpt_lockbox.dm_invite_links (thread_id) where revoked_at is null;
alter table horsegpt_lockbox.dm_invite_links enable row level security;
revoke all on horsegpt_lockbox.dm_invite_links from public, anon, authenticated;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_labels_on', true, true, 'Messages: off hides member tags in chats.'),
  ('messages_role_mentions_on', true, true, 'Messages: off stops @tag mentions (for example @vet).'),
  ('messages_invite_links_on', true, true, 'Messages: off hides group chat invite links; old links stop working.'),
  ('messages_welcome_on', true, true, 'Messages: off hides welcome notes.')
on conflict (key) do nothing;

-- Chat admin: the chat's owner or admin role, or the Group's owner or admin, or the page owner for a team chat.
create function horsegpt.dm_is_chat_admin(p_thread uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select horsegpt.dm_thread_access(p_thread) and (
    exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link()
            and m.state = 'accepted' and m.role in ('owner', 'admin'))
    or exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = p_thread and (
                 (t.kind = 'group' and horsegpt.group_role(t.group_id) in ('owner', 'admin'))
              or (t.kind = 'team' and exists (select 1 from horsegpt.profiles p where p.id = t.team_id and p.owner_id = (select auth.uid()))))));
$$;
alter function horsegpt.dm_is_chat_admin(uuid) owner to postgres;
revoke all on function horsegpt.dm_is_chat_admin(uuid) from public, anon;
grant execute on function horsegpt.dm_is_chat_admin(uuid) to authenticated, service_role;

-- 1. Tag and nickname: mine, or anyone's when I'm a chat admin. Empty clears.
create function horsegpt.dm_label_set(p_thread uuid, p_link uuid, p_label text, p_nickname text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_who uuid := coalesce(p_link, horsegpt_lockbox.my_link());
begin
  if v_me is null or not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  if v_who <> v_me and not horsegpt.dm_is_chat_admin(p_thread) then raise exception 'HG_NOT_ALLOWED: chat admins only' using errcode = '42501'; end if;
  update horsegpt_lockbox.dm_members set label = nullif(btrim(coalesce(p_label, '')), ''), nickname = nullif(btrim(coalesce(p_nickname, '')), '')
   where thread_id = p_thread and link_id = v_who;
  if not found then raise exception 'HG_NOT_FOUND: that person has not opened this chat yet' using errcode = '22023'; end if;
end $$;
alter function horsegpt.dm_label_set(uuid, uuid, text, text) owner to postgres;
revoke all on function horsegpt.dm_label_set(uuid, uuid, text, text) from public, anon;
grant execute on function horsegpt.dm_label_set(uuid, uuid, text, text) to authenticated, service_role;

-- 6. People in a chat (members who opened it), admins first.
create function horsegpt.dm_chat_members(p_thread uuid)
  returns table (link uuid, name text, handle text, role text, label text, nickname text, me boolean)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  return query
  select m.link_id, horsegpt.safe_name(l.user_id), a.public_handle, m.role, m.label, m.nickname, m.link_id = horsegpt_lockbox.my_link()
    from horsegpt_lockbox.dm_members m join horsegpt_lockbox.links l on l.link_id = m.link_id
    left join horsegpt.accounts a on a.user_id = l.user_id
   where m.thread_id = p_thread and m.state = 'accepted' and horsegpt.dm_thread_access_for(l.user_id, p_thread)
   order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, horsegpt.safe_name(l.user_id);
end $$;
alter function horsegpt.dm_chat_members(uuid) owner to postgres;
revoke all on function horsegpt.dm_chat_members(uuid) from public, anon;
grant execute on function horsegpt.dm_chat_members(uuid) to authenticated, service_role;

-- 3. Welcome note.
create function horsegpt.dm_welcome_set(p_thread uuid, p_text text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not horsegpt.dm_is_chat_admin(p_thread) then raise exception 'HG_NOT_ALLOWED: chat admins only' using errcode = '42501'; end if;
  update horsegpt_lockbox.dm_threads set welcome_text = nullif(btrim(coalesce(p_text, '')), '') where id = p_thread;
end $$;
alter function horsegpt.dm_welcome_set(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_welcome_set(uuid, text) from public, anon;
grant execute on function horsegpt.dm_welcome_set(uuid, text) to authenticated, service_role;

create function horsegpt.dm_welcome(p_thread uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select t.welcome_text from horsegpt_lockbox.dm_threads t
   where t.id = p_thread and horsegpt.dm_thread_access(p_thread) and horsegpt.dm_switch_on('messages_welcome_on');
$$;
alter function horsegpt.dm_welcome(uuid) owner to postgres;
revoke all on function horsegpt.dm_welcome(uuid) from public, anon;
grant execute on function horsegpt.dm_welcome(uuid) to authenticated, service_role;

-- 4. Invite links for group chats (one live link per chat; reset makes a new one and the old stops working).
create function horsegpt.dm_invite_link(p_thread uuid, p_reset boolean default false) returns text
  language plpgsql security definer set search_path = ''
as $$
declare v_token text;
begin
  if not horsegpt.dm_switch_on('messages_invite_links_on') then raise exception 'HG_LINKS_OFF' using errcode = '42501'; end if;
  if not horsegpt.dm_is_chat_admin(p_thread) then raise exception 'HG_NOT_ALLOWED: chat admins only' using errcode = '42501'; end if;
  if (select t.kind from horsegpt_lockbox.dm_threads t where t.id = p_thread) <> 'group' then
    raise exception 'HG_GROUPS_ONLY: invite links are for group chats' using errcode = '22023';
  end if;
  if p_reset then update horsegpt_lockbox.dm_invite_links set revoked_at = now() where thread_id = p_thread and revoked_at is null; end if;
  select l.token into v_token from horsegpt_lockbox.dm_invite_links l where l.thread_id = p_thread and l.revoked_at is null;
  if v_token is null then
    v_token := replace(gen_random_uuid()::text, '-', '');
    insert into horsegpt_lockbox.dm_invite_links (thread_id, token, created_by) values (p_thread, v_token, horsegpt_lockbox.my_link());
  end if;
  return v_token;
end $$;
alter function horsegpt.dm_invite_link(uuid, boolean) owner to postgres;
revoke all on function horsegpt.dm_invite_link(uuid, boolean) from public, anon;
grant execute on function horsegpt.dm_invite_link(uuid, boolean) to authenticated, service_role;

-- What an invite link opens to (name, members, whether I'm in). Only live links, only signed-in members.
create function horsegpt.dm_invite_open(p_token text)
  returns table (thread_id uuid, group_id uuid, name text, members integer, join_rule text, in_it boolean)
  language sql stable security definer set search_path = ''
as $$
  select t.id, g.id, g.name, (select count(*)::int from horsegpt.group_members gm where gm.group_id = g.id and gm.status = 'active'),
         g.join_rule, horsegpt.in_group(g.id)
    from horsegpt_lockbox.dm_invite_links l
    join horsegpt_lockbox.dm_threads t on t.id = l.thread_id and t.kind = 'group'
    join horsegpt.groups g on g.id = t.group_id
   where l.token = p_token and l.revoked_at is null and horsegpt.is_member() and horsegpt.dm_switch_on('messages_invite_links_on');
$$;
alter function horsegpt.dm_invite_open(text) owner to postgres;
revoke all on function horsegpt.dm_invite_open(text) from public, anon;
grant execute on function horsegpt.dm_invite_open(text) to authenticated, service_role;

-- Join through a link: the Group's own rule decides (open: in; ask-to-join: request; invite-only: the link counts as
-- the invite, because a chat admin made it). Returns 'active' or 'requested'.
create function horsegpt.dm_invite_join(p_token text) returns text
  language plpgsql security definer set search_path = ''
as $$
declare v_group uuid; v_rule text; v_status text;
begin
  select o.group_id, o.join_rule into v_group, v_rule from horsegpt.dm_invite_open(p_token) o;
  if v_group is null then raise exception 'HG_LINK_GONE: this invite link no longer works' using errcode = '22023'; end if;
  if v_rule = 'invite' and not horsegpt.in_group(v_group) then
    insert into horsegpt.group_members (group_id, user_id, role, status)
    values (v_group, (select auth.uid()), 'member', 'invited') on conflict (group_id, user_id) do nothing;
  end if;
  v_status := horsegpt.group_join(v_group, null);
  if v_status = 'active' then perform horsegpt.dm_group_open(v_group); end if;
  return v_status;
end $$;
alter function horsegpt.dm_invite_join(text) owner to postgres;
revoke all on function horsegpt.dm_invite_join(text) from public, anon;
grant execute on function horsegpt.dm_invite_join(text) to authenticated, service_role;

-- 2. Mentions: @name, @all, and now @tag (everyone tagged that in this group or team chat).
CREATE OR REPLACE FUNCTION horsegpt.dm_fill_mentions() returns trigger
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
  if t.kind in ('group', 'team') and horsegpt.dm_switch_on('messages_role_mentions_on') then
    insert into horsegpt_lockbox.dm_mentions (message_id, link_id, kind)
    select distinct new.id, m.link_id, 'person'
    from regexp_matches(new.body, '@([A-Za-z0-9_.-]{2,40})', 'g') h(x)
    join horsegpt_lockbox.dm_members m on m.thread_id = new.thread_id and m.state = 'accepted' and lower(m.label) = lower(h.x[1])
    where m.link_id <> new.sender_link
    on conflict do nothing;
  end if;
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
