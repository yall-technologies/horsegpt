-- Reading: the list of chats, one chat, search, files, who read it, saved messages. Every function answers only for the signed-in member. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226170200_horsegpt_messages_reading.sql

-- What I may know about the other person: their read time and whether they are active, only when both of us allow it and never for anyone under 18.
create or replace function horsegpt._msg_shows(p_what text, p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on(case p_what when 'receipts' then 'message_receipts' else 'message_presence' end)
     and not exists (select 1 from horsegpt_lockbox.msg_prefs s where s.link_id in (horsegpt._msg_link(p_a), horsegpt._msg_link(p_b))
                       and not case p_what when 'receipts' then s.receipts else s.presence end)
     and not (horsegpt.is_minor_account(p_a) or horsegpt.is_minor_account(p_b));
$$;

-- Phone numbers and emails stay covered in every private or page chat with someone under 18, and in all private chats while Admin's switch is on.
create or replace function horsegpt._msg_covers(p_kind text, p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select p_kind in ('direct', 'page') and (horsegpt.is_minor_account(p_a) or horsegpt.is_minor_account(p_b) or (p_kind = 'direct' and horsegpt.flag_on('message_hides_contacts')));
$$;

-- The older questions about how far someone has read follow the same rule.
create or replace function horsegpt.dm_thread_seen(p_thread uuid) returns timestamptz language sql stable security definer set search_path = '' as $$
  select m.last_read_at from horsegpt_lockbox.dm_members m
   where m.thread_id = p_thread and m.link_id = horsegpt._msg_link(horsegpt.dm_other(p_thread)) and horsegpt._msg_shows('receipts', (select auth.uid()), horsegpt.dm_other(p_thread));
$$;
create or replace function horsegpt.dm_thread_card(p_thread uuid)
returns table (thread_id uuid, other_id uuid, other_name text, other_member_no bigint, i_follow boolean, follows_me boolean, blocked boolean, can_message text, other_read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, o.uid, coalesce(horsegpt.display_name(o.uid), 'Member'), horsegpt.member_no_of(o.uid),
         horsegpt.follows_member((select auth.uid()), o.uid), horsegpt.follows_member(o.uid, (select auth.uid())),
         horsegpt.blocked_by_me(o.uid), horsegpt.dm_can_message(o.uid),
         case when not horsegpt.blocked_either(o.uid) then horsegpt.dm_thread_seen(t.id) end
    from horsegpt_lockbox.dm_threads t cross join lateral (select horsegpt.dm_other(t.id) as uid) o
   where t.id = p_thread and o.uid is not null and horsegpt.is_member();
$$;

-- Did this member mute the chat? Until a time (kept with the chat), or for good (kept with the muted groups and chats of the safety page).
create or replace function horsegpt._msg_muted_until(p_user uuid, p_chat uuid) returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when horsegpt.starter_switch_on('mute_everywhere') then
    case when exists (select 1 from horsegpt.muted_places m where m.muter = p_user and m.target_id = p_chat) then 'infinity'::timestamptz
         else (select s.muted_until from horsegpt_lockbox.msg_state s where s.chat = p_chat and s.link_id = horsegpt._msg_link(p_user) and s.muted_until > now()) end end;
$$;

-- Does this chat stay quiet for this member? 'all', 'mentions', 'none' or 'muted'.
create or replace function horsegpt._msg_alerts(p_user uuid, p_chat uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when a.alerts <> 'none' and horsegpt._msg_muted_until(p_user, p_chat) is not null then 'muted' else a.alerts end
    from (select coalesce((select s.alerts from horsegpt_lockbox.msg_state s where s.chat = p_chat and s.link_id = horsegpt._msg_link(p_user)), 'all') as alerts) a;
$$;

-- A group muted on its own page is quiet in Messages too: its chat has the group's id.
create or replace function horsegpt.muted_place(p_user uuid, p_ref_kind text, p_ref_id uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select horsegpt.starter_switch_on('mute_everywhere') and exists (select 1 from horsegpt.muted_places m where m.muter = p_user
    and ((p_ref_kind = 'thread' and m.target_id = p_ref_id)
      or (p_ref_kind = 'group_post' and m.target_kind = 'group'
          and m.target_id = (select p.group_id from horsegpt.group_posts p where p.id = p_ref_id))));
$$;

create or replace function horsegpt._msg_last_read(p_chat uuid, p_kind text) returns timestamptz language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'group' then (select coalesce(g.chat_read_at, g.joined_at) from horsegpt.group_members g where g.group_id = p_chat and g.user_id = (select auth.uid()))
    when 'barn' then coalesce((select s.last_read_at from horsegpt_lockbox.msg_state s where s.chat = p_chat and s.link_id = horsegpt_lockbox.my_link()),
      (select b.accepted_at from horsegpt.barn_members b where b.barn_id = p_chat and b.user_id = (select auth.uid()) and b.removed_at is null limit 1))
    else (select m.last_read_at from horsegpt_lockbox.dm_members m where m.thread_id = p_chat and m.link_id = horsegpt_lockbox.my_link()) end;
$$;

-- Every chat I am in, without its messages.
create or replace function horsegpt._msg_mine() returns table (chat uuid, kind text, title text, other_id uuid, page_id uuid, my_page boolean, state text, link text, photo text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, case when t.page_id is null and t.page_link is null then 'direct' else 'page' end,
         coalesce(n.nickname, case when (t.page_id is not null or t.page_link is not null) and t.page_link is distinct from me.link_id then coalesce(p.name, 'Closed page') end, horsegpt.display_name(o.uid), 'Member'),
         o.uid, t.page_id, coalesce(t.page_link = me.link_id and p.owner_id = (select auth.uid()), false), me.state, p.slug,
         case when t.page_id is null and t.page_link is null then (select a.photo_path from horsegpt.accounts a where a.user_id = o.uid and a.status = 'active' and horsegpt.field_visible(o.uid, 'photo'))
              when t.page_link is distinct from me.link_id then p.photo_path end, t.last_message_at
    from horsegpt_lockbox.dm_members me join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
    cross join lateral (select horsegpt.user_of_link(m.link_id) as uid from horsegpt_lockbox.dm_members m where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
    left join horsegpt.profiles p on p.id = t.page_id
    left join horsegpt_lockbox.msg_state n on n.chat = t.id and n.link_id = me.link_id
   where me.link_id = horsegpt_lockbox.my_link() and horsegpt.is_member() and me.state <> 'declined' and not horsegpt.blocked_by_me(o.uid)
  union all
  select g.id, 'group', g.name, null, null, false, 'accepted', g.slug, null, coalesce(m.joined_at, g.created_at)
    from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id
   where m.user_id = (select auth.uid()) and m.status = 'active' and horsegpt.is_member() and horsegpt.group_visible(g.id)
  union all
  select b.id, 'barn', b.name, null, b.id, b.owner_id = (select auth.uid()), 'accepted', b.slug, b.photo_path, b.created_at
    from (select p.* from horsegpt.profiles p where p.owner_id = (select auth.uid()) and p.kind in ('farm', 'business')
          union select p.* from horsegpt.profiles p join horsegpt.barn_members m on m.barn_id = p.id and m.user_id = (select auth.uid())) b
   where horsegpt.is_member() and horsegpt._barn_access((select auth.uid()), b.id, 'team')
     and (exists (select 1 from horsegpt.barn_messages x where x.barn_id = b.id and x.to_user_id is null)
          or exists (select 1 from horsegpt._msg_people(b.id) as w (id) where w.id <> (select auth.uid())));
$$;

create or replace function horsegpt.msg_inbox(p_box text default 'main', p_kind text default null, p_q text default null, p_unread boolean default false, p_limit int default 100)
returns table (chat uuid, kind text, title text, other_id uuid, link text, photo text, my_page boolean, page_name text, preview text, last_at timestamptz,
  last_mine boolean, last_by text, seen boolean, unread int, pinned boolean, muted boolean, archived boolean, state text, covers boolean)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select c.*, s.pinned_at, s.archived_at, s.marked_unread, horsegpt._msg_alerts((select auth.uid()), c.chat) in ('muted', 'none') as quiet
      from horsegpt._msg_mine() c left join horsegpt_lockbox.msg_state s on s.chat = c.chat and s.link_id = horsegpt_lockbox.my_link()
     where (p_kind is null or c.kind = p_kind)
       and (nullif(btrim(p_q), '') is null or position(lower(btrim(p_q)) in lower(c.title)) > 0)
  ), full_rows as (
    select m.*, l.body, l.mine as l_mine, l.sender as l_sender, l.created_at as l_at,
           (select count(*)::int from horsegpt._msg_slice(m.chat, m.kind, null, horsegpt._msg_last_read(m.chat, m.kind), 99) u where not u.mine) as n
      from mine m left join lateral (select * from horsegpt._msg_slice(m.chat, m.kind, null, null, 1)) l on true
     where case p_box when 'requests' then m.state = 'request'
                      when 'archived' then m.state <> 'request' and m.archived_at is not null and (l.created_at is null or l.created_at <= m.archived_at)
                      else m.state <> 'request' and (m.archived_at is null or l.created_at > m.archived_at) end
       and (l.created_at is not null or m.kind in ('group', 'barn') or m.at > now() - interval '1 day')
  )
  select f.chat, f.kind, f.title, f.other_id, f.link, f.photo, f.my_page, case when f.kind = 'page' then (select p.name from horsegpt.profiles p where p.id = f.page_id) end,
         left(f.body, 140), coalesce(f.l_at, f.at), coalesce(f.l_mine, false),
         case when f.kind in ('group', 'barn') and not f.l_mine then horsegpt.safe_name(f.l_sender) end,
         coalesce(f.kind in ('direct', 'page') and f.l_mine and horsegpt._msg_shows('receipts', (select auth.uid()), f.other_id)
           and (select m.last_read_at >= f.l_at from horsegpt_lockbox.dm_members m where m.thread_id = f.chat and m.link_id = horsegpt._msg_link(f.other_id)), false),
         case when f.n = 0 and f.marked_unread then 1 else f.n end, f.pinned_at is not null, f.quiet, f.archived_at is not null, f.state,
         coalesce(horsegpt._msg_covers(f.kind, (select auth.uid()), f.other_id), false)
    from full_rows f
   where not coalesce(p_unread, false) or f.n > 0 or f.marked_unread
   order by f.pinned_at is null, coalesce(f.l_at, f.at) desc
   limit greatest(1, least(coalesce(p_limit, 100), 200));
$$;

-- The number on the Messages button: chats with something new, muted ones left out.
create or replace function horsegpt.msg_unread() returns table (chats int, requests int) language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from horsegpt.msg_inbox('main', null, null, true, 200) i where not i.muted),
         (select count(*)::int from horsegpt.msg_inbox('requests', null, null, false, 200));
$$;

-- The top of an open chat.
create or replace function horsegpt.msg_head(p_chat uuid)
returns table (chat uuid, kind text, title text, other_id uuid, link text, photo text, page_id uuid, page_name text, my_page boolean, can_send text, state text, people int,
  nickname text, alerts text, muted_until timestamptz, pinned boolean, archived boolean, other_read_at timestamptz, active_now boolean, blocked boolean,
  covers_contacts boolean, can_manage boolean, started_at timestamptz, last_read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.chat, c.kind, c.title, c.other_id, c.link, c.photo, c.page_id, case when c.kind = 'page' then (select p.name from horsegpt.profiles p where p.id = c.page_id) end,
         c.my_page, horsegpt._msg_may((select auth.uid()), c.chat), c.state,
         (select count(*)::int from horsegpt._msg_people(c.chat)), s.nickname, horsegpt._msg_alerts((select auth.uid()), c.chat), horsegpt._msg_muted_until((select auth.uid()), c.chat),
         s.pinned_at is not null, s.archived_at is not null,
         case when c.other_id is not null and horsegpt._msg_shows('receipts', (select auth.uid()), c.other_id) then
           (select m.last_read_at from horsegpt_lockbox.dm_members m where m.thread_id = c.chat and m.link_id = horsegpt._msg_link(c.other_id)) end,
         coalesce(c.other_id is not null and horsegpt._msg_shows('presence', (select auth.uid()), c.other_id) and not horsegpt.blocked_either(c.other_id)
           and exists (select 1 from horsegpt_lockbox.msg_prefs f where f.link_id = horsegpt._msg_link(c.other_id)
                         and f.last_seen_at > now() - make_interval(mins => horsegpt.setting_int('online_shows_minutes', 5))), false),
         coalesce(horsegpt.blocked_by_me(c.other_id), false),
         coalesce(horsegpt._msg_covers(c.kind, (select auth.uid()), c.other_id), false),
         case c.kind when 'group' then horsegpt.group_admin(c.chat) when 'barn' then horsegpt._barn_access((select auth.uid()), c.chat, 'manage') else false end,
         case when c.kind in ('direct', 'page') then (select t.created_at from horsegpt_lockbox.dm_threads t where t.id = c.chat) end,
         horsegpt._msg_last_read(c.chat, c.kind)
    from horsegpt._msg_mine() c left join horsegpt_lockbox.msg_state s on s.chat = c.chat and s.link_id = horsegpt_lockbox.my_link()
   where c.chat = p_chat;
$$;

create or replace function horsegpt.msg_list(p_chat uuid, p_before timestamptz default null, p_after timestamptz default null, p_limit int default 40, p_only text default null)
returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, attachments jsonb, card jsonb, reply jsonb, reactions jsonb, votes jsonb,
  edited_at timestamptz, pinned boolean, saved boolean, automatic boolean, hidden boolean, for_me boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.sender, case when k.kind = 'page' then horsegpt._msg_name(p_chat, s.sender) else horsegpt.safe_name(s.sender) end, s.mine,
         case when x.no_text then null else s.body end, s.attachments, s.card,
         case when x.reply_to is not null then coalesce((select jsonb_build_object('id', x.reply_to, 'name', horsegpt._msg_name(p_chat, o.sender), 'body', left(o.body, 160))
             from horsegpt._msg_one(x.reply_to) o where o.chat = p_chat and not o.hidden and not horsegpt.blocked_either(o.sender)
              and (k.kind <> 'group' or o.sender = (select auth.uid()) or horsegpt.group_shows(p_chat, o.sender))
              and (k.kind <> 'barn' or o.sender = (select auth.uid()) or horsegpt.barn_chat_shows(p_chat, o.sender))), jsonb_build_object('id', null)) end,
         coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'n', r.n, 'mine', r.me) order by r.n desc, r.kind)
             from (select q.kind, count(*) as n, bool_or(q.link_id = horsegpt_lockbox.my_link()) as me from horsegpt_lockbox.msg_reactions q where q.message_id = s.id group by q.kind) r), '[]'::jsonb),
         case when s.card ->> 'kind' in ('poll', 'checklist') then coalesce((select jsonb_agg(jsonb_build_object('choice', v.choice, 'n', v.n, 'mine', v.me, 'names', v.names) order by v.choice)
             from (select q.choice, count(*) as n, bool_or(q.link_id = horsegpt_lockbox.my_link()) as me,
                          coalesce((array_agg(horsegpt._msg_name(p_chat, horsegpt.user_of_link(q.link_id)) order by q.created_at)
                            filter (where not horsegpt.blocked_either(horsegpt.user_of_link(q.link_id))))[1:5], '{}') as names
                     from horsegpt_lockbox.msg_votes q where q.message_id = s.id group by q.choice) v), '[]'::jsonb) end,
         x.edited_at, x.pinned_at is not null, exists (select 1 from horsegpt_lockbox.msg_saved v where v.message_id = s.id and v.link_id = horsegpt_lockbox.my_link()),
         coalesce(x.automatic, false), s.hidden, coalesce(not s.mine and (x.mentions_all or (select auth.uid()) = any (x.mentions)), false), s.created_at
    from (select horsegpt.msg_kind(p_chat) as kind) k
   cross join lateral horsegpt._msg_slice(p_chat, k.kind, p_before, p_after, case when p_only is null then greatest(1, least(coalesce(p_limit, 40), 200)) else 2000 end, null, coalesce(p_only = 'files', false)) s
    left join horsegpt_lockbox.msg_extras x on x.message_id = s.id
   where k.kind is not null and (p_only is distinct from 'pinned' or x.pinned_at is not null)
     and (k.kind not in ('direct', 'page') or not horsegpt.blocked_by_me(horsegpt.dm_other(p_chat)))
   order by s.created_at desc limit greatest(1, least(coalesce(p_limit, 40), 200));
$$;

-- One small answer an open chat asks for every few seconds: when anything changed, who is typing, and how far the other person has read.
create or replace function horsegpt.msg_pulse(p_chat uuid) returns table (changed_at timestamptz, typing text[], other_read_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_kind text := horsegpt.msg_kind(p_chat); v_link uuid := horsegpt_lockbox.my_link(); v_me uuid := (select auth.uid());
begin
  if v_kind is null then return; end if;
  insert into horsegpt_lockbox.msg_prefs (link_id, last_seen_at) values (v_link, now())
    on conflict (link_id) do update set last_seen_at = now() where msg_prefs.last_seen_at is null or msg_prefs.last_seen_at < now() - interval '1 minute';
  return query select (select b.changed_at from horsegpt_lockbox.msg_beat b where b.chat = p_chat),
    array(select horsegpt._msg_name(p_chat, l.user_id) from horsegpt_lockbox.msg_state s join horsegpt_lockbox.links l on l.link_id = s.link_id
           where s.chat = p_chat and s.link_id <> v_link and s.typing_at > now() - make_interval(secs => horsegpt.setting_int('typing_shows_seconds', 6))
             and horsegpt._msg_shows('presence', v_me, l.user_id) and not horsegpt.blocked_either(l.user_id) limit 3),
    horsegpt.dm_thread_seen(p_chat);
end $$;

create or replace function horsegpt.msg_typing(p_chat uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt._msg_may((select auth.uid()), p_chat) <> 'ok' then return; end if;
  insert into horsegpt_lockbox.msg_state (chat, link_id, typing_at) values (p_chat, horsegpt_lockbox.my_link(), now())
    on conflict (chat, link_id) do update set typing_at = now();
end $$;

create or replace function horsegpt.msg_read(p_chat uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_kind text := horsegpt.msg_kind(p_chat);
begin
  if v_kind is null then return; end if;
  if v_kind in ('direct', 'page') then perform horsegpt.dm_mark_read(p_chat);
  elsif v_kind = 'group' then perform horsegpt.group_chat_mark_read(p_chat); end if;
  insert into horsegpt_lockbox.msg_state (chat, link_id, last_read_at) values (p_chat, horsegpt_lockbox.my_link(), now())
    on conflict (chat, link_id) do update set last_read_at = now(), marked_unread = false;
  update horsegpt.notifications set read_at = now() where user_id = (select auth.uid()) and ref_kind = 'thread' and ref_id = p_chat and read_at is null;
end $$;

create or replace function horsegpt.msg_search(p_q text, p_chat uuid default null)
returns table (id uuid, chat uuid, kind text, title text, sender_name text, mine boolean, body text, created_at timestamptz, covers boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, c.chat, c.kind, c.title, horsegpt._msg_name(c.chat, s.sender), s.mine, left(s.body, 300), s.created_at,
         coalesce(horsegpt._msg_covers(c.kind, (select auth.uid()), c.other_id), false)
    from horsegpt._msg_mine() c cross join lateral horsegpt._msg_slice(c.chat, c.kind, null, null, 30, btrim(p_q)) s
   where char_length(btrim(coalesce(p_q, ''))) >= 2 and (p_chat is null or c.chat = p_chat) and c.state <> 'request'
   order by s.created_at desc limit 60;
$$;

-- Who is in the chat, and how far each has read when both allow it.
create or replace function horsegpt.msg_people(p_chat uuid) returns table (user_id uuid, name text, role text, is_me boolean, can_message boolean, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select w.id, horsegpt._msg_name(p_chat, w.id), coalesce(g.role, case when p.owner_id = w.id then 'owner' else b.role::text end, 'member'), w.id = (select auth.uid()),
         w.id <> (select auth.uid()) and horsegpt.dm_can_message(w.id) = 'ok',
         case when w.id <> (select auth.uid()) and horsegpt._msg_shows('receipts', (select auth.uid()), w.id) then
           coalesce(g.chat_read_at, d.last_read_at, s.last_read_at) end
    from horsegpt._msg_people(p_chat) as w (id)
    left join horsegpt.group_members g on g.group_id = p_chat and g.user_id = w.id
    left join horsegpt.profiles p on p.id = p_chat
    left join lateral (select m.role from horsegpt.barn_members m where m.barn_id = p_chat and m.user_id = w.id and m.removed_at is null limit 1) b on true
    left join horsegpt_lockbox.dm_members d on d.thread_id = p_chat and d.link_id = horsegpt._msg_link(w.id)
    left join horsegpt_lockbox.msg_state s on s.chat = p_chat and s.link_id = horsegpt._msg_link(w.id)
   where horsegpt.msg_kind(p_chat) is not null and not horsegpt.blocked_either(w.id)
   order by 2 limit 1000;
$$;

create or replace function horsegpt.msg_saved_list() returns table (id uuid, chat uuid, title text, sender_name text, mine boolean, body text, created_at timestamptz, covers boolean)
language sql stable security definer set search_path = '' as $$
  select o.id, c.chat, c.title, horsegpt._msg_name(c.chat, o.sender), o.sender = (select auth.uid()), left(o.body, 500), o.created_at,
         coalesce(horsegpt._msg_covers(c.kind, (select auth.uid()), c.other_id), false)
    from horsegpt_lockbox.msg_saved v join horsegpt._msg_mine() c on c.chat = v.chat
   cross join lateral (select v.message_id as id, m.sender, m.body, m.created_at from horsegpt._msg_one(v.message_id) m) o
   where v.link_id = horsegpt_lockbox.my_link() and horsegpt._msg_seen(v.message_id) is not null
   order by v.created_at desc limit 200;
$$;

create or replace function horsegpt.msg_history(p_id uuid) returns table (body text, replaced_at timestamptz) language sql stable security definer set search_path = '' as $$
  select e.body, e.replaced_at from horsegpt_lockbox.msg_edits e where e.message_id = p_id and horsegpt._msg_seen(p_id) is not null order by e.replaced_at desc limit 50;
$$;

create or replace function horsegpt.msg_my_prefs() returns table (receipts boolean, presence boolean, who text) language sql stable security definer set search_path = '' as $$
  select coalesce(p.receipts, true), coalesce(p.presence, true), coalesce(p.who, 'everyone')
    from (select 1) one left join horsegpt_lockbox.msg_prefs p on p.link_id = horsegpt_lockbox.my_link() where horsegpt.is_member();
$$;

-- The older screens read through these until the new ones are live: a deleted message is gone there too, for its sender as well.
CREATE OR REPLACE FUNCTION horsegpt.dm_messages(p_thread uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, mine boolean, body text, attachments jsonb, card jsonb, created_at timestamp with time zone, hidden boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.id, d.sender_link = horsegpt_lockbox.my_link(), d.body, d.attachments, d.card, d.created_at, d.hidden_at is not null
  from horsegpt_lockbox.dm_messages d
  where d.thread_id = p_thread
    and exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link())
    and not horsegpt.blocked_by_me(horsegpt.dm_other(p_thread))
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link()) and not exists (select 1 from horsegpt_lockbox.msg_extras x where x.message_id = d.id and x.deleted_at is not null)
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.group_chat_messages(p_group uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, sender uuid, sender_name text, mine boolean, body text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)),
         d.sender_link = horsegpt_lockbox.my_link(), d.body, d.created_at
  from horsegpt_lockbox.group_messages d
  where d.group_id = p_group and horsegpt.in_group(p_group)
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link()) and not exists (select 1 from horsegpt_lockbox.msg_extras x where x.message_id = d.id and x.deleted_at is not null)
    and horsegpt.account_active(horsegpt.user_of_link(d.sender_link))
    and not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link))
    and (d.sender_link = horsegpt_lockbox.my_link() or horsegpt.group_shows(p_group, horsegpt.user_of_link(d.sender_link)))
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_threads()
 RETURNS TABLE(thread_id uuid, other_user uuid, other_name text, last_message_at timestamp with time zone, preview text, unread integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.id, o.uid, horsegpt.display_name(o.uid), t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) and not exists (select 1 from horsegpt_lockbox.msg_extras x where x.message_id = d.id and x.deleted_at is not null) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz))
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where me.link_id = horsegpt_lockbox.my_link() and not horsegpt.blocked_by_me(o.uid)
  order by t.last_message_at desc limit 200;
$function$;

-- Who may call them
revoke all on function horsegpt._msg_shows(text, uuid, uuid), horsegpt._msg_covers(text, uuid, uuid), horsegpt._msg_alerts(uuid, uuid), horsegpt._msg_muted_until(uuid, uuid), horsegpt._msg_last_read(uuid, text), horsegpt._msg_mine(), horsegpt.msg_inbox(text, text, text, boolean, int), horsegpt.msg_unread(), horsegpt.msg_head(uuid), horsegpt.msg_list(uuid, timestamptz, timestamptz, int, text), horsegpt.msg_pulse(uuid), horsegpt.msg_typing(uuid), horsegpt.msg_read(uuid), horsegpt.msg_search(text, uuid), horsegpt.msg_people(uuid), horsegpt.msg_saved_list(), horsegpt.msg_history(uuid), horsegpt.msg_my_prefs() from public, anon, authenticated;
grant execute on function horsegpt.msg_inbox(text, text, text, boolean, int), horsegpt.msg_unread(), horsegpt.msg_head(uuid), horsegpt.msg_list(uuid, timestamptz, timestamptz, int, text), horsegpt.msg_pulse(uuid), horsegpt.msg_typing(uuid), horsegpt.msg_read(uuid), horsegpt.msg_search(text, uuid), horsegpt.msg_people(uuid), horsegpt.msg_saved_list(), horsegpt.msg_history(uuid), horsegpt.msg_my_prefs() to authenticated;

-- The safety page's list of what I muted. A chat with a page carries the page's name, never the name of the person who answers for it.
CREATE OR REPLACE FUNCTION horsegpt.social_my_mutes()
 RETURNS TABLE(target_kind text, target_id uuid, name text, member_no bigint, slug text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.target_kind, m.target_id,
         case m.target_kind when 'member' then coalesce(horsegpt.display_name(m.target_id), 'A member')
              when 'group' then coalesce((select g.name from horsegpt.groups g where g.id = m.target_id and horsegpt.group_visible(g.id)), 'A group')
              when 'chat' then coalesce('Chat with ' || coalesce((select c.title from horsegpt._msg_mine() c where c.chat = m.target_id),
                case when not exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = m.target_id and (t.page_id is not null or t.page_link is not null))
                     then horsegpt.display_name(horsegpt.chat_other(m.target_id)) end), 'A private chat')
              else coalesce((select p.name from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)), 'A page') end,
         case when m.target_kind = 'member' then horsegpt.member_no_of(m.target_id) end,
         case m.target_kind
              when 'profile' then (select p.slug from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id))
              when 'group' then (select g.slug from horsegpt.groups g where g.id = m.target_id and horsegpt.group_visible(g.id)) end,
         m.created_at
  from (select x.muter, x.target_kind, x.target_id, x.created_at from horsegpt.mutes x
        union all select y.muter, y.target_kind, y.target_id, y.created_at from horsegpt.muted_places y) m
  where m.muter = (select auth.uid()) and horsegpt.is_member()
  order by m.created_at desc limit horsegpt.setting_int('mute_list_rows');
$function$;

-- The scam check also reads the words on a card: a poll's question and choices, a place, a shared page.
create or replace function horsegpt._msg_card_words(p_card jsonb) returns text language sql immutable set search_path = '' as $$
  select string_agg(v #>> '{}', chr(10)) from jsonb_path_query(coalesce(p_card, '{}'::jsonb), 'strict $.** ? (@.type() == "string")') v;
$$;
create or replace function horsegpt.chat_warnings(p_chat uuid) returns table (message_id uuid, why text[]) language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_other uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_chat and m.link_id = v_link) then
    v_other := horsegpt.dm_other(p_chat);
    if horsegpt.blocked_by_me(v_other) then return; end if;
    return query select q.id, q.found from (select d.id, horsegpt.scam_reasons(concat_ws(chr(10), d.body, horsegpt._msg_card_words(coalesce(x.card, d.card)))) found
      from horsegpt_lockbox.dm_messages d left join horsegpt_lockbox.msg_extras x on x.message_id = d.id
      where d.thread_id = p_chat and d.sender_link <> v_link and d.hidden_at is null order by d.created_at desc limit horsegpt.setting_int('scam_chat_messages')) q where cardinality(q.found) > 0;
  else
    select case when b.member_a = v_me then b.member_b else b.member_a end into v_other from horsegpt.barnline_threads b where b.id = p_chat and v_me in (b.member_a, b.member_b);
    if v_other is null then return; end if;
    return query select q.id, q.found from (select b.id, horsegpt.scam_reasons(b.body) found from horsegpt.barnline_messages b
      where b.thread_id = p_chat and b.sender_id <> v_me order by b.created_at desc limit horsegpt.setting_int('scam_chat_messages')) q where cardinality(q.found) > 0;
  end if;
  return query select null::uuid, array[w.why] from horsegpt.accounts a, lateral (select horsegpt.scam_sign_why('copied name') why) w
    where a.user_id = v_other and w.why is not null and horsegpt.copies_verified_name(a.first_name || ' ' || a.last_name, v_other);
end $$;
revoke all on function horsegpt._msg_card_words(jsonb) from public, anon, authenticated;
