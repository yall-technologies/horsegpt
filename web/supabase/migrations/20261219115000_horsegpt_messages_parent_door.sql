-- Messages (BarnLine) change file M6: the linked parent's door (BarnLine spec v2, DB change M6; build package W11).
-- Kinnon's rule: a linked parent sees a minor's messages and activity. Since M3, a minor's chats include group, team
-- and page conversations, so the parent view must cover them too.
--   1. dm_thread_access_for(user, thread): the same access rule as dm_thread_access, for a named member (used only
--      inside the parent functions; no member can call it).
--   2. guardian_teen_dm_threads lists every conversation the teen can read (1:1, group, team, page), named by the
--      other person or the group, team or page; the list itself is now logged in guardian_views.
--   3. guardian_teen_dm_messages opens any of those conversations (logged, as today).
--   4. New guardian_teen_dm_messages_ex: the same with each sender's name (for group chats). Accounts' screen switches
--      to it in the join-up batch.
-- Return shapes are unchanged, so Accounts' parent screen keeps working before the switch.
-- Undo: undo/UNDO_20261219115000_horsegpt_messages_parent_door.sql (restores the old bodies).
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

-- 1. Access for a named member.
create function horsegpt.dm_thread_access_for(p_user uuid, p_thread uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case t.kind
      when 'direct' then exists (select 1 from horsegpt_lockbox.dm_members m join horsegpt_lockbox.links l on l.link_id = m.link_id
                                 where m.thread_id = t.id and l.user_id = p_user)
      when 'group' then exists (select 1 from horsegpt.group_members gm
                                where gm.group_id = t.group_id and gm.user_id = p_user and gm.status = 'active')
      when 'team' then exists (select 1 from horsegpt.org_members om
                               where om.profile_id = t.team_id and om.user_id = p_user and om.status = 'active')
                       or exists (select 1 from horsegpt.profiles p where p.id = t.team_id and p.owner_id = p_user)
      when 'page_channel' then exists (select 1 from horsegpt.follows f where f.follower = p_user
                                       and f.target_kind = 'profile' and f.target_id = t.page_id)
      when 'page_inbox' then exists (select 1 from horsegpt_lockbox.links l where l.link_id = t.customer_link and l.user_id = p_user)
      else false end
    from horsegpt_lockbox.dm_threads t where t.id = p_thread), false);
$$;
alter function horsegpt.dm_thread_access_for(uuid, uuid) owner to postgres;
revoke all on function horsegpt.dm_thread_access_for(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.dm_thread_access_for(uuid, uuid) to service_role;

-- 2. Every conversation the teen can read.
CREATE OR REPLACE FUNCTION "horsegpt"."guardian_teen_dm_threads"("p_teen" "uuid") RETURNS TABLE("thread_id" "uuid", "other_user" "uuid", "other_name" "text", "last_message_at" timestamp with time zone, "messages" bigint)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'dm_threads');
  return query
    select t.id,
           case when t.kind = 'direct' then horsegpt.user_of_link(o.link_id) end,
           case t.kind
             when 'direct' then (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = horsegpt.user_of_link(o.link_id))
             when 'group' then 'Group chat: ' || coalesce((select g.name from horsegpt.groups g where g.id = t.group_id), '')
             when 'team' then 'Team chat: ' || coalesce((select p.name from horsegpt.profiles p where p.id = t.team_id), '')
             when 'page_channel' then 'Page updates: ' || coalesce((select p.name from horsegpt.profiles p where p.id = t.page_id), '')
             else 'Page inbox: ' || coalesce((select p.name from horsegpt.profiles p where p.id = t.page_id), '') end,
           t.last_message_at, (select count(*) from horsegpt_lockbox.dm_messages d where d.thread_id = t.id)
    from horsegpt_lockbox.dm_threads t
    left join lateral (select x.link_id from horsegpt_lockbox.dm_members x
                       where t.kind = 'direct' and x.thread_id = t.id and x.link_id <> v_t limit 1) o on true
    where horsegpt.dm_thread_access_for(p_teen, t.id)
      and (t.kind <> 'direct' or exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = t.id and m.link_id = v_t))
    order by t.last_message_at desc nulls last;
end $$;

-- 3. Open one of them (logged).
CREATE OR REPLACE FUNCTION "horsegpt"."guardian_teen_dm_messages"("p_teen" "uuid", "p_thread" "uuid", "p_before" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_limit" integer DEFAULT 100) RETURNS TABLE("id" "uuid", "from_teen" boolean, "body" "text", "attachments" "jsonb", "created_at" timestamp with time zone, "hidden" boolean)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null or not horsegpt.dm_thread_access_for(p_teen, p_thread) then
    raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what, ref)
  values (horsegpt_lockbox.my_link(), v_t, 'dm_thread', p_thread);
  return query
    select d.id, d.sender_link = v_t, d.body, d.attachments, d.created_at, d.hidden_at is not null
    from horsegpt_lockbox.dm_messages d
    where d.thread_id = p_thread and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
    order by d.created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 500));
end $$;

-- 4. The same with each sender's name.
create function horsegpt.guardian_teen_dm_messages_ex(p_teen uuid, p_thread uuid, p_before timestamptz default null,
                                                     p_limit integer default null)
  returns table (id uuid, from_teen boolean, sender_name text, body text, attachments jsonb, created_at timestamptz, hidden boolean)
  language plpgsql security definer set search_path = ''
as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_page int := horsegpt.setting_int('messages_thread_page');
begin
  if v_t is null or not horsegpt.dm_thread_access_for(p_teen, p_thread) then
    raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what, ref)
  values (horsegpt_lockbox.my_link(), v_t, 'dm_thread', p_thread);
  return query
    select d.id, d.sender_link = v_t, horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)), d.body, d.attachments,
           d.created_at, d.hidden_at is not null
    from horsegpt_lockbox.dm_messages d
    where d.thread_id = p_thread and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
    order by d.created_at desc
    limit greatest(1, least(coalesce(p_limit, v_page), v_page));
end $$;
alter function horsegpt.guardian_teen_dm_messages_ex(uuid, uuid, timestamptz, integer) owner to postgres;
revoke all on function horsegpt.guardian_teen_dm_messages_ex(uuid, uuid, timestamptz, integer) from public, anon;
grant execute on function horsegpt.guardian_teen_dm_messages_ex(uuid, uuid, timestamptz, integer) to authenticated, service_role;
