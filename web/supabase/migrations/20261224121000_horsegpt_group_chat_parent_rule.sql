-- The parent rule (Decision log D-44, "the same in every message system") also covers shared chats: group chat, group
-- posts and the barn team chat. With only two people in one it is a private chat, so an adult and a teen need the same
-- follow or team, and a linked parent, and until then neither reads what the other wrote there. A linked parent also sees the group and barn team messages their teen gets.
-- Chats with three or more people work as before. Changes no member data.
-- Undo: web/supabase/undo/UNDO_20261224121000_horsegpt_group_chat_parent_rule.sql

-- How many messages one member can send in a day, editable in Admin. The starting numbers are the ones that were fixed in the code.
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('group_chat_messages_per_day', '200'::jsonb, false, true, 'How many group chat messages one member can send in 24 hours, all groups together.', 'integer', 1, 10000, null, false, 'Group chat messages a day', 'Messages', 'messages'),
  ('group_posts_per_day', '30'::jsonb, false, true, 'How many posts one member can put in groups in 24 hours, all groups together.', 'integer', 1, 1000, null, false, 'Group posts a day', 'Messages', 'posts'),
  ('barn_messages_per_day', '500'::jsonb, false, true, 'How many barn team messages one member can send in 24 hours, all barns together.', 'integer', 1, 10000, null, false, 'Barn team messages a day', 'Messages', 'messages'),
  ('parent_rule_chat_people', '2'::jsonb, false, true, 'A group or barn team chat with this many people or fewer follows the parent rule for private messages: an adult and a rider under 18 write to each other only when a parent is linked. 2 is the lowest.', 'integer', 2, 100, null, false, 'Chat size that follows the parent rule', 'Messages', 'people')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'messages', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value),
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('group_chat_messages_per_day', 'group_posts_per_day', 'barn_messages_per_day', 'parent_rule_chat_people')
on conflict (key) do nothing;

create or replace function horsegpt.pair_chat_rule(p_people uuid[]) returns text
    language sql stable security definer
    set search_path to ''
    as $$
  select case when count(*) >= greatest(horsegpt.setting_int('parent_rule_chat_people', 2), 2) then 'ok'
              when bool_and(horsegpt.youth_message_rule((select auth.uid()), u.id) = 'ok') is false then 'youth_rule' else 'ok' end
    from (select distinct x as id from unnest(p_people) x where x <> (select auth.uid()) and horsegpt.account_active(x)
           limit greatest(horsegpt.setting_int('parent_rule_chat_people', 2), 2)) u;
$$;
comment on function horsegpt.pair_chat_rule(uuid[]) is
  'The parent rule for a shared chat: ok, or youth_rule when it is small enough to count as private (parent_rule_chat_people) and someone in it may not be messaged by the caller.';
revoke all on function horsegpt.pair_chat_rule(uuid[]) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION horsegpt.group_chat_send(p_group uuid, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  if horsegpt.pair_chat_rule(array(select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active')) <> 'ok' then
    raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_body)), 0) = 0 then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.group_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('group_chat_messages_per_day', 200) then
    raise exception 'HG_RATE_LIMIT: % group messages a day; try again tomorrow', horsegpt.setting_int('group_chat_messages_per_day', 200) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.group_messages (group_id, sender_link, body)
  values (p_group, v_me, left(btrim(p_body), 2000)) returning id into v_id;
  update horsegpt.group_members set chat_read_at = now() where group_id = p_group and user_id = (select auth.uid());
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.group_post_add(p_group uuid, p_body text, p_share_kind text DEFAULT NULL::text, p_share jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid; r record; g horsegpt.groups%rowtype;
begin
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to post' using errcode = '42501'; end if;
  if horsegpt.pair_chat_rule(array(select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active')) <> 'ok' then
    raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.group_posts p
       where p.author = v_me and p.created_at > now() - interval '1 day') >= horsegpt.setting_int('group_posts_per_day', 30) then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('group_posts_per_day', 30) using errcode = '54000';
  end if;
  insert into horsegpt.group_posts (group_id, author, body, share_kind, share_snapshot)
  values (p_group, v_me, nullif(left(btrim(coalesce(p_body, '')), 3000), ''), p_share_kind, p_share)
  returning id into v_id;
  select * into g from horsegpt.groups where id = p_group;
  for r in select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active' and m.user_id <> v_me
             limit 500 loop
    perform horsegpt.notify(r.user_id, 'comments', 'group_post', 'New post in ' || g.name, null, '/groups/' || g.slug, v_me, 'group_post', v_id);
  end loop;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.barn_message_send(p_barn uuid, p_body text, p_to uuid DEFAULT NULL::uuid, p_animal uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt._barn_access(v_me, p_barn, 'any') then
    raise exception 'HG_NOT_ALLOWED: you are not on this barn' using errcode = '42501';
  end if;
  if p_to is null then
    if not horsegpt._barn_access(v_me, p_barn, 'team') then
      raise exception 'HG_NOT_ALLOWED: the group chat is for the barn team; send a direct message instead' using errcode = '42501';
    end if;
    if horsegpt.pair_chat_rule(array(
         select x.u from (select p.owner_id as u from horsegpt.profiles p where p.id = p_barn
                          union select m.user_id from horsegpt.barn_members m where m.barn_id = p_barn) x
          where horsegpt._barn_access(x.u, p_barn, 'team'))) <> 'ok' then
      raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
    end if;
  else
    if p_to = v_me or not horsegpt._barn_access(p_to, p_barn, 'any') then
      raise exception 'HG_NOT_ON_TEAM: that person is not on this barn' using errcode = '22023';
    end if;
    if exists (select 1 from horsegpt.blocks b where (b.blocker = p_to and b.blocked = v_me) or (b.blocker = v_me and b.blocked = p_to)) then
      raise exception 'HG_BLOCKED: you cannot message this person' using errcode = '42501';
    end if;
    if horsegpt.youth_message_rule(v_me, p_to) <> 'ok' then
      raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
    end if;
  end if;
  if p_animal is not null and not horsegpt._horse_can(v_me, p_animal, null, false) then
    raise exception 'HG_NOT_ALLOWED: pick a horse you look after' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.barn_messages m where m.sender_id = v_me and m.created_at > now() - interval '1 day') >= horsegpt.setting_int('barn_messages_per_day', 500) then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', horsegpt.setting_int('barn_messages_per_day', 500) using errcode = '54000';
  end if;
  insert into horsegpt.barn_messages (barn_id, sender_id, to_user_id, animal_id, body)
  values (p_barn, v_me, p_to, p_animal, left(btrim(p_body), 4000)) returning id into v_id;
  return v_id;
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
      select 'post', p.created_at, p.id, left(coalesce(p.body, ''), 500) from horsegpt.posts p where p.author = p_teen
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
     ) x) y where y.nth <= v_n order by y.at desc;
end $function$;

-- Someone alone in a chat can write there. If an adult does, and a teen comes in later by any road (joins, moves from client to staff, is
-- unblocked), those words would be a private message that skipped the rule. So the answer never depends on dates: while a chat is small
-- enough to count as private and the rule keeps two people apart, neither reads what the other wrote. Someone outside the chat gets true
-- here, because this only ever takes away: who may open the chat at all is decided before it.
create or replace function horsegpt.group_shows(p_group uuid, p_author uuid) returns boolean
    language sql stable security definer
    set search_path to ''
    as $$
  select horsegpt.youth_message_rule((select auth.uid()), p_author) = 'ok'
      or not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'active')
      or (select count(*) + 1 from (select 1 from horsegpt.group_members m
            where m.group_id = p_group and m.status = 'active' and m.user_id not in ((select auth.uid()), p_author) and horsegpt.account_active(m.user_id)
            limit n.people) others) >= n.people
    from (select greatest(horsegpt.setting_int('parent_rule_chat_people', 2), 2) as people) n;
$$;
comment on function horsegpt.group_shows(uuid, uuid) is 'Whether the caller sees what this person wrote in a group: yes, unless the group is small enough to count as private (parent_rule_chat_people) and the parent rule keeps the two apart.';
revoke all on function horsegpt.group_shows(uuid, uuid) from public, anon;
grant execute on function horsegpt.group_shows(uuid, uuid) to authenticated;
-- On top of the rule the table already has, never instead of it.
create policy group_posts_parent_rule on horsegpt.group_posts as restrictive for select to authenticated
  using (author = (select auth.uid()) or horsegpt.group_shows(group_id, author));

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
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link())
    and horsegpt.account_active(horsegpt.user_of_link(d.sender_link))
    and not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link))
    and (d.sender_link = horsegpt_lockbox.my_link() or horsegpt.group_shows(p_group, horsegpt.user_of_link(d.sender_link)))
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.group_post_list(p_group uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, author uuid, author_name text, body text, share_kind text, share_snapshot jsonb, created_at timestamp with time zone, mine boolean, can_delete boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, p.author, horsegpt.safe_name(p.author), p.body, p.share_kind, p.share_snapshot, p.created_at,
         p.author = (select auth.uid()), p.author = (select auth.uid()) or horsegpt.group_admin(p.group_id)
  from horsegpt.group_posts p
  where p.group_id = p_group and (horsegpt.in_group(p_group) or horsegpt.is_admin())
    and p.hidden_at is null and horsegpt.account_active(p.author) and not horsegpt.blocked_either(p.author)
    and (p.author = (select auth.uid()) or horsegpt.group_shows(p_group, p.author))
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.my_groups()
 RETURNS TABLE(id uuid, slug text, name text, kind text, member_count integer, my_role text, my_status text, last_activity timestamp with time zone, unread integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.id, g.slug, g.name, g.kind,
         (select count(*)::int from horsegpt.group_members x where x.group_id = g.id and x.status = 'active'),
         m.role, m.status,
         greatest(g.created_at,
                  (select max(p.created_at) from horsegpt.group_posts p where p.group_id = g.id and p.hidden_at is null),
                  (select max(gm.created_at) from horsegpt_lockbox.group_messages gm where gm.group_id = g.id and gm.hidden_at is null)),
         case when m.status = 'active' then
           (select count(*)::int from horsegpt_lockbox.group_messages gm
             where gm.group_id = g.id and gm.hidden_at is null and gm.sender_link <> horsegpt_lockbox.my_link()
               and gm.created_at > coalesce(m.chat_read_at, m.joined_at, '-infinity'::timestamptz)
               and horsegpt.group_shows(g.id, horsegpt.user_of_link(gm.sender_link))
               and not horsegpt.blocked_either(horsegpt.user_of_link(gm.sender_link))) else 0 end
  from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id
  where m.user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.group_visible(g.id)
  order by (m.status = 'invited') desc, 8 desc nulls last
  limit 200;
$function$;

-- The same for a barn team chat. The table's read rule calls this, so members may run it; it only ever answers about the caller.
create or replace function horsegpt.barn_chat_shows(p_barn uuid, p_author uuid) returns boolean
    language sql stable security definer
    set search_path to ''
    as $$
  select horsegpt.youth_message_rule((select auth.uid()), p_author) = 'ok'
      or not horsegpt._barn_access((select auth.uid()), p_barn, 'team')
      or (select count(*) + 1 from (select 1 from (select p.owner_id as u from horsegpt.profiles p where p.id = p_barn
                                                   union select m.user_id from horsegpt.barn_members m where m.barn_id = p_barn) x
            where x.u not in ((select auth.uid()), p_author) and horsegpt._barn_access(x.u, p_barn, 'team')
            limit n.people) others) >= n.people
    from (select greatest(horsegpt.setting_int('parent_rule_chat_people', 2), 2) as people) n;
$$;
comment on function horsegpt.barn_chat_shows(uuid, uuid) is 'Whether the caller sees what this person wrote in a barn team chat: yes, unless the team is small enough to count as private (parent_rule_chat_people) and the parent rule keeps the two apart.';
revoke all on function horsegpt.barn_chat_shows(uuid, uuid) from public, anon;
grant execute on function horsegpt.barn_chat_shows(uuid, uuid) to authenticated;
-- On top of the rule the table already has, never instead of it.
create policy barn_messages_parent_rule on horsegpt.barn_messages as restrictive for select to authenticated
  using (sender_id = (select auth.uid()) or to_user_id = (select auth.uid()) or horsegpt.barn_chat_shows(barn_id, sender_id));
