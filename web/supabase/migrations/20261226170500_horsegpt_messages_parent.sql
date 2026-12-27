-- A linked parent sees every kind of chat a child is in, deleted messages included, and can turn private messages or group chats off. Every look is written down.
-- Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226170500_horsegpt_messages_parent.sql
-- A child leaves a group or barn chat, or is taken out: the moment is noted, so the parent keeps reading what was said until then.
create or replace function horsegpt.keep_left_chat() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := to_jsonb(old); n jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) end; v_kind text := tg_argv[0]; v_chat uuid := coalesce(o ->> 'group_id', o ->> 'barn_id')::uuid;
begin
  if horsegpt._in_team_chat(v_kind, o) and not coalesce(horsegpt._in_team_chat(v_kind, n), false) and horsegpt.is_minor_account(old.user_id) then
    insert into horsegpt_lockbox.minor_chats_left (minor_link, chat, kind, title, left_at)
    select l.link_id, v_chat, v_kind, coalesce(case v_kind when 'group' then (select g.name from horsegpt.groups g where g.id = v_chat) else (select p.name from horsegpt.profiles p where p.id = v_chat) end, 'A deleted chat'), clock_timestamp()
      from horsegpt_lockbox.links l where l.user_id = old.user_id
    on conflict (minor_link, chat) do update set left_at = excluded.left_at, title = excluded.title;
  end if;
  return null;
end $$;
-- Whether a group's or barn's member row lets that person read the shared chat.
create or replace function horsegpt._in_team_chat(p_kind text, m jsonb) returns boolean language sql immutable set search_path = '' as $$
  select case when m is null then false when p_kind = 'group' then m ->> 'status' = 'active'
    else m ->> 'accepted_at' is not null and m ->> 'removed_at' is null and (coalesce((m ->> 'acts_for_owner')::boolean, false) or m ->> 'role' in ('manager', 'staff', 'trainer')) end;
$$;
create or replace trigger group_members_left after delete or update of status on horsegpt.group_members for each row execute function horsegpt.keep_left_chat('group');
create or replace trigger barn_members_left after delete or update of accepted_at, removed_at, acts_for_owner, role on horsegpt.barn_members for each row execute function horsegpt.keep_left_chat('barn');
-- Children already taken off a barn team before this day.
insert into horsegpt_lockbox.minor_chats_left (minor_link, chat, kind, title, left_at)
select l.link_id, m.barn_id, 'barn', p.name, m.removed_at from horsegpt.barn_members m join horsegpt.profiles p on p.id = m.barn_id join horsegpt_lockbox.links l on l.user_id = m.user_id
 where m.removed_at is not null and m.accepted_at is not null and m.role in ('manager', 'staff', 'trainer') and horsegpt.is_minor_account(m.user_id)
on conflict do nothing;

-- Every chat a child is or was in, and until when its messages were theirs to read. A barn owner who blocks the child ends it that moment.
create or replace function horsegpt._parent_chats(p_teen uuid) returns table (chat uuid, kind text, until timestamptz) language sql stable security definer set search_path = '' as $$
  select distinct on (q.chat) q.chat, q.kind, q.until from (
    select t.id as chat, case when t.page_id is null and t.page_link is null then 'direct' else 'page' end as kind, 'infinity'::timestamptz as until
      from horsegpt_lockbox.dm_members m join horsegpt_lockbox.dm_threads t on t.id = m.thread_id where m.link_id = horsegpt._msg_link(p_teen)
    union all select m.group_id, 'group', 'infinity' from horsegpt.group_members m where m.user_id = p_teen and m.status = 'active'
    union all select p.id, 'barn', 'infinity' from horsegpt.profiles p where p.owner_id = p_teen and p.kind in ('farm', 'business')
    union all select m.barn_id, 'barn', coalesce((select min(b.created_at) from horsegpt.blocks b where b.blocker = p.owner_id and b.blocked = p_teen), 'infinity')
      from horsegpt.barn_members m join horsegpt.profiles p on p.id = m.barn_id where m.user_id = p_teen and horsegpt._in_team_chat('barn', to_jsonb(m))
    union all select x.chat, x.kind, x.left_at from horsegpt_lockbox.minor_chats_left x where x.minor_link = horsegpt._msg_link(p_teen)) q
  order by q.chat, q.until desc;
$$;
revoke all on function horsegpt.keep_left_chat(), horsegpt._in_team_chat(text, jsonb), horsegpt._parent_chats(uuid) from public, anon, authenticated;

create or replace function horsegpt.guardian_msg_chats(p_teen uuid) returns table (chat uuid, kind text, title text, last_at timestamptz, messages int, left_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query
    select t.id, case when t.page_id is null and t.page_link is null then 'direct' else 'page' end,
           coalesce((select p.name from horsegpt.profiles p where p.id = t.page_id and t.page_link is distinct from v_t) || ' (page), ', '')
             || coalesce((select a.first_name || ' ' || a.last_name from horsegpt_lockbox.dm_members o join horsegpt.accounts a on a.user_id = horsegpt.user_of_link(o.link_id)
                           where o.thread_id = t.id and o.link_id <> v_t limit 1), 'A closed account'),
           t.last_message_at, (select count(*)::int from horsegpt_lockbox.dm_messages d where d.thread_id = t.id) + (select count(*)::int from horsegpt_lockbox.msg_removed r where r.chat = t.id), null::timestamptz
      from horsegpt_lockbox.dm_members m join horsegpt_lockbox.dm_threads t on t.id = m.thread_id where m.link_id = v_t
    union all
    select c.chat, c.kind, coalesce((select g.name from horsegpt.groups g where g.id = c.chat), (select p.name from horsegpt.profiles p where p.id = c.chat),
             (select x.title from horsegpt_lockbox.minor_chats_left x where x.chat = c.chat and x.minor_link = v_t)), n.last_at, n.messages, nullif(c.until, 'infinity')
      from horsegpt._parent_chats(p_teen) c
      cross join lateral (select max(q.at) as last_at, count(*)::int as messages from (
        select d.created_at as at from horsegpt_lockbox.group_messages d where c.kind = 'group' and d.group_id = c.chat
        union all select d.created_at from horsegpt.barn_messages d where c.kind = 'barn' and d.barn_id = c.chat and d.to_user_id is null
        union all select r.created_at from horsegpt_lockbox.msg_removed r where r.chat = c.chat and (r.to_user is null or r.to_user = p_teen or r.sender_link = v_t)) q where q.at <= c.until) n
     where c.kind in ('group', 'barn')
    order by 4 desc nulls last;
end $$;

create or replace function horsegpt.guardian_msg_list(p_teen uuid, p_chat uuid, p_before timestamptz default null, p_limit int default 100)
returns table (id uuid, from_teen boolean, sender_name text, body text, attachments jsonb, card jsonb, created_at timestamptz, removed boolean, edited_at timestamptz, earlier jsonb)
language plpgsql security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_kind text; v_until timestamptz;
begin
  select c.kind, c.until into v_kind, v_until from horsegpt._parent_chats(p_teen) c where c.chat = p_chat;
  if v_t is null or v_kind is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what, ref) values (horsegpt_lockbox.my_link(), v_t, 'chat', p_chat);
  return query
    select q.id, q.link = v_t, coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = horsegpt.user_of_link(q.link)), 'A closed account'),
           case when x.no_text then null else q.body end, case when q.files = '[]'::jsonb then coalesce(x.attachments, '[]'::jsonb) else q.files end, coalesce(x.card, q.card), q.at,
           q.gone or x.deleted_at is not null, x.edited_at,
           q.before || coalesce((select jsonb_agg(e.body order by e.replaced_at) from horsegpt_lockbox.msg_edits e where e.message_id = q.id), '[]'::jsonb)
      from (select d.id, d.sender_link as link, d.body, d.attachments as files, d.card, d.created_at as at, d.hidden_at is not null as gone, '[]'::jsonb as before from horsegpt_lockbox.dm_messages d
             where v_kind in ('direct', 'page') and d.thread_id = p_chat
            union all select d.id, d.sender_link, d.body, '[]'::jsonb, null, d.created_at, d.hidden_at is not null, '[]'::jsonb from horsegpt_lockbox.group_messages d where v_kind = 'group' and d.group_id = p_chat
            union all select d.id, horsegpt._msg_link(d.sender_id), d.body, '[]'::jsonb, null, d.created_at, d.hidden_at is not null, '[]'::jsonb from horsegpt.barn_messages d
             where v_kind = 'barn' and d.barn_id = p_chat and d.to_user_id is null
            union all select r.message_id, r.sender_link, r.body, r.attachments, r.card, r.created_at, true, r.earlier from horsegpt_lockbox.msg_removed r
             where r.chat = p_chat and (r.to_user is null or r.to_user = p_teen or r.sender_link = v_t)) q
      left join horsegpt_lockbox.msg_extras x on x.message_id = q.id
     where q.at < coalesce(p_before, 'infinity'::timestamptz) and (q.at <= v_until or v_until = 'infinity')
     order by q.at desc limit greatest(1, least(coalesce(p_limit, 100), 300));
end $$;

create or replace function horsegpt.guardian_msg_rules(p_teen uuid) returns table (private_off boolean, groups_off boolean, set_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query select coalesce(r.private_off, false), coalesce(r.groups_off, false), r.set_at
    from (select 1) one left join horsegpt_lockbox.minor_message_rules r on r.minor_link = v_t;
end $$;

create or replace function horsegpt.guardian_msg_rules_set(p_teen uuid, p_private_off boolean, p_groups_off boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can change this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.minor_message_rules (minor_link, private_off, groups_off, set_by) values (v_t, coalesce(p_private_off, false), coalesce(p_groups_off, false), horsegpt_lockbox.my_link())
    on conflict (minor_link) do update set private_off = excluded.private_off, groups_off = excluded.groups_off, set_by = excluded.set_by, set_at = now();
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'message rules');
  perform horsegpt.notify(p_teen, 'safety', 'parent_message_rules', case when p_private_off or p_groups_off then 'Your parent changed who you can message' else 'Your parent turned your messages back on' end,
                          null, '/messages', horsegpt.user_of_link(horsegpt_lockbox.my_link()), null, null);
end $$;

-- The parent's activity list, with what was said in a chat until the child left it. The rest is unchanged.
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
    with chats as materialized (select * from horsegpt._parent_chats(p_teen))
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
      select 'group_message', g.created_at, g.group_id, left(case when x.deleted_at is null then coalesce(g.body, '') else horsegpt._kept_words(g.body) end, 500)
        from horsegpt_lockbox.group_messages g left join horsegpt_lockbox.msg_extras x on x.message_id = g.id where g.sender_link = v_t
      union all
      select 'group_message_received', g.created_at, g.group_id,
             left(horsegpt.safe_name(horsegpt.user_of_link(g.sender_link)) || ': ' || case when x.deleted_at is null then coalesce(g.body, '') else horsegpt._kept_words(g.body) end, 500)
        from horsegpt_lockbox.group_messages g left join horsegpt_lockbox.msg_extras x on x.message_id = g.id
        join chats gm on gm.chat = g.group_id and gm.kind = 'group' and g.created_at <= gm.until
       where g.sender_link <> v_t and (g.hidden_at is null or x.deleted_at is not null)
      union all
      select case when p.author = p_teen then 'group_message' else 'group_message_received' end, p.created_at, p.group_id,
             left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, ''), 500)
        from horsegpt.group_posts p
        join chats gm on gm.chat = p.group_id and gm.kind = 'group' and p.created_at <= gm.until
       where p.hidden_at is null
      union all
      select 'group_message_received', p.created_at, p.group_id, left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, 'Photo or video'), 500)
        from horsegpt.posts p join chats gm on gm.chat = p.group_id and gm.kind = 'group' and p.created_at <= gm.until
       where p.state = 'live' and p.hidden_at is null and p.author <> p_teen
      union all
      select case when m.sender_id = p_teen then 'group_message' else 'group_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(m.sender_id) || ': ' || m.body, 500)
        from horsegpt.barn_messages m
       where m.to_user_id is null and (m.sender_id = p_teen or exists (select 1 from chats c where c.chat = m.barn_id and c.kind = 'barn' and m.created_at <= c.until))
      union all
      select 'direct_message', d.created_at, d.thread_id, left(case when x.deleted_at is null then coalesce(d.body, '') else horsegpt._kept_words(d.body) end, 500)
        from horsegpt_lockbox.dm_messages d left join horsegpt_lockbox.msg_extras x on x.message_id = d.id where d.sender_link = v_t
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

-- Who may call them
revoke all on function horsegpt.guardian_msg_chats(uuid), horsegpt.guardian_msg_list(uuid, uuid, timestamptz, int), horsegpt.guardian_msg_rules(uuid), horsegpt.guardian_msg_rules_set(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function horsegpt.guardian_msg_chats(uuid), horsegpt.guardian_msg_list(uuid, uuid, timestamptz, int), horsegpt.guardian_msg_rules(uuid), horsegpt.guardian_msg_rules_set(uuid, boolean, boolean) to authenticated;
