-- A deleted message stays readable for a linked parent of someone under 18 in the chat, and for staff when it was reported or hidden.
-- Private, group and barn messages alike, also when the whole group or barn page is deleted. Members see no difference. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261225139908_horsegpt_kept_messages.sql
create table if not exists horsegpt_lockbox.msg_removed (
  message_id uuid primary key,
  chat uuid not null,
  sender_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  body text not null,
  attachments jsonb not null default '[]'::jsonb,
  card jsonb,
  to_user uuid,
  place text not null default 'barn' check (place in ('dm', 'group', 'barn')),
  minors uuid[] not null default '{}',
  by_sender boolean not null default false,
  created_at timestamptz not null,
  removed_at timestamptz not null default now()
);
create index if not exists msg_removed_chat_idx on horsegpt_lockbox.msg_removed (chat, created_at desc);
create index if not exists msg_removed_sender_idx on horsegpt_lockbox.msg_removed (sender_link);
create index if not exists msg_removed_minors_idx on horsegpt_lockbox.msg_removed using gin (minors);
alter table horsegpt_lockbox.msg_removed enable row level security;
alter table horsegpt_lockbox.msg_removed force row level security;
revoke all on horsegpt_lockbox.msg_removed from public, anon, authenticated;

create or replace function horsegpt._kept_words(p_body text) returns text language sql immutable set search_path = '' as $$
  select '(deleted) ' || coalesce(nullif(p_body, ''), '(photo or file)');
$$;

-- Who in a chat is under 18 right now. A message to one person has no team behind it: pass no place, only the two people.
create or replace function horsegpt._kept_for(p_place text, p_chat uuid, p_links uuid[]) returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct l.link_id), '{}') from (
    select unnest(p_links) as link_id
    union all select m.link_id from horsegpt_lockbox.dm_members m where p_place = 'dm' and m.thread_id = p_chat
    union all select l.link_id from horsegpt.group_members m join horsegpt_lockbox.links l on l.user_id = m.user_id where p_place = 'group' and m.group_id = p_chat and m.status = 'active'
    union all select l.link_id from horsegpt.profiles p join horsegpt_lockbox.links l on l.user_id = p.owner_id where p_place = 'barn' and p.id = p_chat
    union all select l.link_id from horsegpt.barn_members m join horsegpt_lockbox.links l on l.user_id = m.user_id where p_place = 'barn' and m.barn_id = p_chat and horsegpt._barn_access(m.user_id, p_chat, 'team')
  ) w join horsegpt_lockbox.links l on l.link_id = w.link_id
  where horsegpt.is_minor_account(l.user_id)
     or exists (select 1 from horsegpt_lockbox.guardian_links g where g.minor_link = l.link_id and g.approved_at is not null and g.ended_at is null);
$$;

-- One message is taken away, by any door. A cascade is left to the two functions below, which still know who was in the chat.
create or replace function horsegpt.keep_removed_message() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := to_jsonb(old); v_place text := tg_argv[0]; v_chat uuid; v_link uuid; v_to uuid; v_minors uuid[];
begin
  if pg_trigger_depth() > 1 then return old; end if;
  v_chat := coalesce(o ->> 'thread_id', o ->> 'group_id', o ->> 'barn_id')::uuid;
  v_to := (o ->> 'to_user_id')::uuid;
  select l.link_id into v_link from horsegpt_lockbox.links l where l.link_id = (o ->> 'sender_link')::uuid or l.user_id = (o ->> 'sender_id')::uuid;
  if v_link is null then return old; end if;
  v_minors := horsegpt._kept_for(case when v_to is null then v_place end, v_chat, array[v_link, (select l.link_id from horsegpt_lockbox.links l where l.user_id = v_to)]);
  if v_minors <> '{}' or o ->> 'hidden_at' is not null
     or exists (select 1 from horsegpt.reports r where r.target_id = old.id and r.target_kind in ('message', 'group_message') and r.status = 'open') then
    insert into horsegpt_lockbox.msg_removed (message_id, chat, sender_link, body, attachments, card, to_user, place, minors, by_sender, created_at)
    values (old.id, v_chat, v_link, coalesce(o ->> 'body', ''), coalesce(o -> 'attachments', '[]'::jsonb), nullif(o -> 'card', 'null'::jsonb), v_to, v_place, v_minors, coalesce((select auth.uid()) = horsegpt.user_of_link(v_link), false), old.created_at)
    on conflict do nothing;
  end if;
  return old;
end $$;
create or replace trigger dm_messages_keep before delete on horsegpt_lockbox.dm_messages for each row execute function horsegpt.keep_removed_message('dm');
create or replace trigger group_messages_keep before delete on horsegpt_lockbox.group_messages for each row execute function horsegpt.keep_removed_message('group');
create or replace trigger barn_messages_keep before delete on horsegpt.barn_messages for each row execute function horsegpt.keep_removed_message('barn');

-- A whole group is deleted: its messages go with it, so the copies are made first.
create or replace function horsegpt.keep_group_messages() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_team uuid[] := horsegpt._kept_for('group', old.id, '{}');
begin
  insert into horsegpt_lockbox.msg_removed (message_id, chat, sender_link, body, place, minors, by_sender, created_at)
  select d.id, d.group_id, d.sender_link, d.body, 'group', v_team || horsegpt._kept_for(null, null, array[d.sender_link]), coalesce((select auth.uid()) = l.user_id, false), d.created_at
    from horsegpt_lockbox.group_messages d join horsegpt_lockbox.links l on l.link_id = d.sender_link
   where d.group_id = old.id and (v_team || horsegpt._kept_for(null, null, array[d.sender_link]) <> '{}' or d.hidden_at is not null
     or exists (select 1 from horsegpt.reports r where r.target_id = d.id and r.target_kind = 'group_message' and r.status = 'open'))
  on conflict do nothing;
  return old;
end $$;
create or replace trigger groups_keep_messages before delete on horsegpt.groups for each row execute function horsegpt.keep_group_messages();

-- The same for a barn's page.
create or replace function horsegpt.keep_barn_messages() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_team uuid[] := horsegpt._kept_for('barn', old.id, '{}');
begin
  insert into horsegpt_lockbox.msg_removed (message_id, chat, sender_link, body, to_user, place, minors, by_sender, created_at)
  select q.id, old.id, q.link_id, q.body, q.to_user_id, 'barn', q.minors, coalesce((select auth.uid()) = q.sender_id, false), q.created_at from (
    select b.*, l.link_id, case when b.to_user_id is null then v_team else '{}' end
             || horsegpt._kept_for(null, null, array[l.link_id, (select t.link_id from horsegpt_lockbox.links t where t.user_id = b.to_user_id)]) as minors
      from horsegpt.barn_messages b join horsegpt_lockbox.links l on l.user_id = b.sender_id where b.barn_id = old.id) q
   where q.minors <> '{}'
  on conflict do nothing;
  return old;
end $$;
create or replace trigger profiles_keep_messages before delete on horsegpt.profiles for each row execute function horsegpt.keep_barn_messages();
revoke all on function horsegpt._kept_words(text), horsegpt._kept_for(text, uuid, uuid[]), horsegpt.keep_removed_message(), horsegpt.keep_group_messages(), horsegpt.keep_barn_messages() from public, anon, authenticated;

-- The parent's three lists and staff's two, as they were, with the kept copies added.
CREATE OR REPLACE FUNCTION horsegpt.guardian_teen_dm_messages(p_teen uuid, p_thread uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 100)
 RETURNS TABLE(id uuid, from_teen boolean, body text, attachments jsonb, created_at timestamp with time zone, hidden boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null or not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_t) then
    raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what, ref)
  values (horsegpt_lockbox.my_link(), v_t, 'dm_thread', p_thread);
  return query
    select q.* from (
      select d.id, d.sender_link = v_t, d.body, d.attachments, d.created_at as at, d.hidden_at is not null
        from horsegpt_lockbox.dm_messages d where d.thread_id = p_thread
      union all
      select r.message_id, r.sender_link = v_t, horsegpt._kept_words(r.body), r.attachments, r.created_at, false
        from horsegpt_lockbox.msg_removed r where r.chat = p_thread) q
    where q.at < coalesce(p_before, 'infinity'::timestamptz)
    order by q.at desc
    limit greatest(1, least(coalesce(p_limit, 100), 500));
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.guardian_teen_dm_threads(p_teen uuid)
 RETURNS TABLE(thread_id uuid, other_user uuid, other_name text, last_message_at timestamp with time zone, messages bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query
    select t.id, horsegpt.user_of_link(o.link_id),
           (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = horsegpt.user_of_link(o.link_id)),
           t.last_message_at, (select count(*) from horsegpt_lockbox.dm_messages d where d.thread_id = t.id) + (select count(*) from horsegpt_lockbox.msg_removed r where r.chat = t.id)
    from horsegpt_lockbox.dm_members m
    join horsegpt_lockbox.dm_threads t on t.id = m.thread_id
    left join lateral (select x.link_id from horsegpt_lockbox.dm_members x
                       where x.thread_id = t.id and x.link_id <> v_t limit 1) o on true
    where m.link_id = v_t
    order by t.last_message_at desc nulls last;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.guardian_teen_activity(p_teen uuid, p_limit integer DEFAULT 100)
 RETURNS TABLE(kind text, at timestamp with time zone, ref uuid, detail text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    -- The newest of each kind, so a busy group never pushes who the teen follows off the page.
    select y.kind, y.at, y.ref, y.detail from (
     select x.*, row_number() over (partition by x.kind order by x.at desc) as nth from (
      select 'follows'::text as kind, f.created_at as at, f.target_id as ref,
             f.target_kind || ': ' || coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a
                                                where f.target_kind = 'member' and a.user_id = f.target_id),
                                               (select p.name from horsegpt.profiles p where p.id = f.target_id), '') as detail
        from horsegpt.follows f where f.follower = p_teen
      union all
      select 'followed_by', f.created_at, f.follower,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = f.follower), '')
        from horsegpt.follows f where f.target_kind = 'member' and f.target_id = p_teen
      union all
      select 'post', p.created_at, p.id, case when p.kind = 'story' then 'Story: ' else '' end || case when p.state in ('draft', 'scheduled', 'archived', 'deleted') then '(' || p.state || ') ' else '' end
             || left(coalesce(p.body, 'Photo or video'), 500) from horsegpt.posts p where p.author = p_teen
      union all
      select 'comment', c.created_at, c.post_id, left(c.body, 500) from horsegpt.post_comments c where c.author = p_teen
      union all
      select 'comment_received', c.created_at, c.post_id, left(horsegpt.safe_name(c.author) || ': ' || c.body, 500)
        from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.author = p_teen and c.author <> p_teen and c.hidden_at is null
      union all
      select 'group_message', g.created_at, g.group_id, left(coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g where g.sender_link = v_t
      union all
      select 'group_message_received', g.created_at, g.group_id,
             left(horsegpt.safe_name(horsegpt.user_of_link(g.sender_link)) || ': ' || coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g
        join horsegpt.group_members gm on gm.group_id = g.group_id and gm.user_id = p_teen and gm.status = 'active'
       where g.sender_link <> v_t and g.hidden_at is null
      union all
      select case when p.author = p_teen then 'group_message' else 'group_message_received' end, p.created_at, p.group_id,
             left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, ''), 500)
        from horsegpt.group_posts p
        join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.hidden_at is null
      union all
      select 'group_message_received', p.created_at, p.group_id, left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, 'Photo or video'), 500)
        from horsegpt.posts p join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.state = 'live' and p.hidden_at is null and p.author <> p_teen
      union all
      select case when m.sender_id = p_teen then 'group_message' else 'group_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(m.sender_id) || ': ' || m.body, 500)
        from horsegpt.barn_messages m
       where m.to_user_id is null and (m.sender_id = p_teen or horsegpt._barn_access(p_teen, m.barn_id, 'team'))
      union all
      select 'direct_message', d.created_at, d.thread_id, left(coalesce(d.body, ''), 500)
        from horsegpt_lockbox.dm_messages d where d.sender_link = v_t
      union all
      select case when b.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, b.created_at, b.thread_id,
             left(horsegpt.safe_name(case when t.member_a = p_teen then t.member_b else t.member_a end) || ': ' || b.body, 500)
        from horsegpt.barnline_messages b join horsegpt.barnline_threads t on t.id = b.thread_id
       where p_teen in (t.member_a, t.member_b)
      union all
      select case when m.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(case when m.sender_id = p_teen then m.to_user_id else m.sender_id end) || ': ' || m.body, 500)
        from horsegpt.barn_messages m where m.to_user_id is not null and p_teen in (m.sender_id, m.to_user_id)
      union all
      -- What was taken away while the teen was part of it. A private chat shows the other side's messages on its own page.
      select case when k.place = 'dm' or k.to_user is not null then 'direct_message' else 'group_message' end || case when k.sender_link = v_t then '' else '_received' end, k.created_at, k.chat,
             left(horsegpt.safe_name(horsegpt.user_of_link(k.sender_link)) || ': ' || horsegpt._kept_words(k.body), 500)
        from horsegpt_lockbox.msg_removed k where v_t = any (k.minors) and (k.place <> 'dm' or k.sender_link = v_t)
      union all
      select case when p_teen = r.asker_id then 'money_request' else 'money_request_received' end, r.created_at, r.id,
             left(horsegpt.safe_name(case when p_teen = r.asker_id then r.payer_id else r.asker_id end) || ': ' || horsegpt.cash_dollars(r.amount_cents) || coalesce(', ' || r.note, ''), 500)
        from horsegpt.cash_requests r where p_teen in (r.asker_id, r.payer_id)
      union all
      select case when p_teen = c.from_owner_id then 'money_sent' else 'money_received' end, c.finished_at, c.id,
             left(horsegpt.safe_name(case when p_teen = c.from_owner_id then c.to_owner_id else c.from_owner_id end) || ': ' || horsegpt.cash_dollars(c.amount_cents) || coalesce(', ' || c.note, ''), 500)
        from horsegpt.cash_transfers c where p_teen in (c.from_owner_id, c.to_owner_id) and c.accepted_at is not null and c.status = 'released'
     ) x) y where y.nth <= v_n order by y.at desc;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.admin_reported_message(p_report uuid)
 RETURNS TABLE(message_id uuid, sender uuid, sender_name text, body text, attachments jsonb, created_at timestamp with time zone, hidden boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can read reported messages' using errcode = '42501'; end if;
  return query
    select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.display_name(horsegpt.user_of_link(d.sender_link)),
           d.body, d.attachments, d.created_at, d.hidden_at is not null
    from horsegpt.reports r join horsegpt_lockbox.dm_messages d on d.id = r.target_id
    where r.id = p_report and r.target_kind = 'message'
    union all
    select k.message_id, horsegpt.user_of_link(k.sender_link), horsegpt.display_name(horsegpt.user_of_link(k.sender_link)),
           horsegpt._kept_words(k.body), k.attachments, k.created_at, true
    from horsegpt.reports r join horsegpt_lockbox.msg_removed k on k.message_id = r.target_id
    where r.id = p_report and r.target_kind = 'message';
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.admin_reported_group_item(p_report uuid)
 RETURNS TABLE(kind text, author uuid, author_name text, body text, created_at timestamp with time zone, hidden boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can read reported items' using errcode = '42501'; end if;
  return query
    select r.target_kind, coalesce(horsegpt.user_of_link(coalesce(gm.sender_link, k.sender_link)), mp.user_id, ba.sender_id),
           horsegpt.display_name(coalesce(horsegpt.user_of_link(coalesce(gm.sender_link, k.sender_link)), mp.user_id, ba.sender_id)),
           coalesce(gm.body, horsegpt._kept_words(k.body), mp.about, ba.title || chr(10) || ba.body),
           coalesce(gm.created_at, k.created_at, mp.updated_at, ba.created_at),
           coalesce(gm.hidden_at, k.removed_at, mp.hidden_at, ba.hidden_at) is not null
    from horsegpt.reports r
    left join horsegpt_lockbox.group_messages gm on r.target_kind = 'group_message' and gm.id = r.target_id
    left join horsegpt_lockbox.msg_removed k on r.target_kind = 'group_message' and k.message_id = r.target_id
    left join horsegpt.meet_profiles mp on r.target_kind = 'meet_profile' and mp.user_id = r.target_id
    left join horsegpt.barn_announcements ba on r.target_kind = 'barn_announcement' and ba.id = r.target_id
    where r.id = p_report and r.target_kind in ('group_message', 'meet_profile', 'barn_announcement');
end $function$;
