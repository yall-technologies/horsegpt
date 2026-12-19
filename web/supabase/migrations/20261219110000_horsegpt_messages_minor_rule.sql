-- Messages (BarnLine) change file M2: the minor rule and parent controls (BarnLine spec v2, Sections 3.2 and 6.4;
-- stop-ship BL-11). Kinnon's rule: no adult-to-minor private messages; a minor's own linked parent may message them.
-- Today dm_can_message lets an adult and a minor message when the minor follows the adult or they share a team.
-- Undo: undo/UNDO_20261219110000_horsegpt_messages_minor_rule.sql (restores the old body; the new table stays unused,
-- so this file creates it only if missing and a redo after the undo works).
--
-- What it does, in order:
--   1. horsegpt_lockbox.minor_message_controls: one row per minor, set by a linked parent (messages on, child can read).
--      Lockbox pattern: no member grants, no policies; read and written only through security-definer functions.
--   2. dm_is_minor(user) and dm_is_linked_parent(parent, minor): the two facts the rule needs.
--   3. dm_can_message(other) replaced (same name and arguments, so every caller keeps working):
--        adult and minor, either direction, and the adult is not that minor's approved, unended linked parent -> youth_rule
--        a minor whose parent turned messages off, either direction, except with that parent                 -> messages_off
--      Blocks, self, signed-out and closed accounts work as before. Minor to minor and adult to adult are not limited.
--      The refusal word stays 'youth_rule' because the app and other apps already show a line for it.
--   4. guardian_message_controls_set(teen, messages_on, child_can_read): the linked parent's switch, logged.
--   5. Coach video shares, coach voice notes and group invites move to their own check (youth_contact_check), unchanged
--      from before plus the linked parent; the parent's activity view lists coach shares and voice notes.
-- Built-in check: dm thread and message counts are the same before and after.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create temp table _m2_before as
select (select count(*) from horsegpt_lockbox.dm_threads) threads,
       (select count(*) from horsegpt_lockbox.dm_messages) messages;

-- 1. Parent controls for a minor's messages.
create table if not exists horsegpt_lockbox.minor_message_controls (
  minor_link uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  messages_on boolean not null default true,
  child_can_read boolean not null default true,
  set_by uuid not null references horsegpt_lockbox.links (link_id),
  set_at timestamptz not null default now()
);
alter table horsegpt_lockbox.minor_message_controls owner to postgres;
alter table horsegpt_lockbox.minor_message_controls enable row level security;
alter table horsegpt_lockbox.minor_message_controls force row level security;
revoke all on horsegpt_lockbox.minor_message_controls from public, anon, authenticated;
grant all on horsegpt_lockbox.minor_message_controls to service_role;

-- 2. Who is a minor, and who is a minor's linked parent.
create function horsegpt.dm_is_minor(p_user uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt.accounts a
                 where a.user_id = p_user
                   and (a.adult_on > current_date or a.age_group = '13_17'));
$$;
alter function horsegpt.dm_is_minor(uuid) owner to postgres;

create function horsegpt.dm_is_linked_parent(p_parent uuid, p_minor uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt_lockbox.guardian_links g
                 join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link
                 join horsegpt_lockbox.links lm on lm.link_id = g.minor_link
                 where lp.user_id = p_parent and lm.user_id = p_minor
                   and g.approved_at is not null and g.ended_at is null)
     and not horsegpt.dm_is_minor(p_parent);
$$;
alter function horsegpt.dm_is_linked_parent(uuid, uuid) owner to postgres;

create function horsegpt.dm_messages_off(p_minor uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt_lockbox.minor_message_controls c
                 join horsegpt_lockbox.links l on l.link_id = c.minor_link
                 where l.user_id = p_minor and c.messages_on is false)
     and horsegpt.dm_is_minor(p_minor);
$$;
alter function horsegpt.dm_messages_off(uuid) owner to postgres;

-- 3. The rule. Same signature as before, so dm_open, dm_send and every other caller use it unchanged.
create or replace function horsegpt.dm_can_message(p_other uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    when horsegpt.dm_is_minor(p_other) <> horsegpt.dm_is_minor((select auth.uid()))
         and not horsegpt.dm_is_linked_parent((select auth.uid()), p_other)
         and not horsegpt.dm_is_linked_parent(p_other, (select auth.uid()))
      then 'youth_rule'
    when horsegpt.dm_messages_off(p_other) and not horsegpt.dm_is_linked_parent((select auth.uid()), p_other)
      then 'messages_off'
    when horsegpt.dm_messages_off((select auth.uid())) and not horsegpt.dm_is_linked_parent(p_other, (select auth.uid()))
      then 'messages_off'
    else 'ok' end;
$$;

-- 4. The linked parent's switch for one teen. Logged in audit_log (no message text).
create function horsegpt.guardian_message_controls_set(p_teen uuid, p_messages_on boolean, p_child_can_read boolean)
  returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can change this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.minor_message_controls (minor_link, messages_on, child_can_read, set_by, set_at)
  values (v_t, coalesce(p_messages_on, true), coalesce(p_child_can_read, true), v_me, now())
  on conflict (minor_link) do update
    set messages_on = excluded.messages_on, child_can_read = excluded.child_can_read,
        set_by = excluded.set_by, set_at = excluded.set_at;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'messages.parent_control', 'minor', v_t::text,
          jsonb_build_object('messages_on', coalesce(p_messages_on, true), 'child_can_read', coalesce(p_child_can_read, true)));
end $$;
alter function horsegpt.guardian_message_controls_set(uuid, boolean, boolean) owner to postgres;

create function horsegpt.guardian_message_controls(p_teen uuid)
  returns table (messages_on boolean, child_can_read boolean, set_at timestamptz)
  language plpgsql stable security definer set search_path = ''
as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query
    select coalesce(c.messages_on, true), coalesce(c.child_can_read, true), c.set_at
    from (select 1) one left join horsegpt_lockbox.minor_message_controls c on c.minor_link = v_t;
end $$;
alter function horsegpt.guardian_message_controls(uuid) owner to postgres;

revoke all on function horsegpt.dm_is_minor(uuid) from public, anon;
grant execute on function horsegpt.dm_is_minor(uuid) to authenticated, service_role;
revoke all on function horsegpt.dm_is_linked_parent(uuid, uuid) from public, anon;
grant execute on function horsegpt.dm_is_linked_parent(uuid, uuid) to authenticated, service_role;
revoke all on function horsegpt.dm_messages_off(uuid) from public, anon;
grant execute on function horsegpt.dm_messages_off(uuid) to authenticated, service_role;
revoke all on function horsegpt.guardian_message_controls_set(uuid, boolean, boolean) from public, anon;
grant execute on function horsegpt.guardian_message_controls_set(uuid, boolean, boolean) to authenticated, service_role;
revoke all on function horsegpt.guardian_message_controls(uuid) from public, anon;
grant execute on function horsegpt.guardian_message_controls(uuid) to authenticated, service_role;


-- 5. Kinnon's rule covers private messages only (coordinator, Dec 19 11:21 UTC). Coach ride-video shares, coach voice
--    notes and group invites keep their own check, exactly as before M2 (a minor reaches an adult they follow or share a
--    team with), plus the minor's linked parent; no new limit on them. The linked parent sees both in the teen's activity.
create function horsegpt.youth_contact_check(p_other uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    when horsegpt.dm_is_linked_parent((select auth.uid()), p_other) or horsegpt.dm_is_linked_parent(p_other, (select auth.uid()))
      then 'ok'
    when horsegpt.is_minor_account(p_other)
         and not (horsegpt.follows_member(p_other, (select auth.uid())) or horsegpt.share_team(p_other, (select auth.uid())))
      then 'youth_rule'
    when horsegpt.is_minor_account((select auth.uid()))
         and not (horsegpt.follows_member((select auth.uid()), p_other) or horsegpt.share_team(p_other, (select auth.uid())))
      then 'youth_rule'
    else 'ok' end;
$$;
alter function horsegpt.youth_contact_check(uuid) owner to postgres;
revoke all on function horsegpt.youth_contact_check(uuid) from public, anon;
grant execute on function horsegpt.youth_contact_check(uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION "horsegpt"."guard_video_shares"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_why text;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from horsegpt.training_logs l
                   where l.id = new.training_log_id and l.rider_id = new.owner_id and l.video_path is not null) then
      raise exception 'HG_NO_VIDEO: share one of your own rides that has a video' using errcode = '22023';
    end if;
    v_why := horsegpt.youth_contact_check(new.coach_id);
    if v_why <> 'ok' then
      raise exception 'HG_COACH_NOT_ALLOWED: %', v_why using errcode = '42501';
    end if;
    if (select count(*) from horsegpt.video_shares s where s.owner_id = new.owner_id and s.created_at > now() - interval '1 day') >= 30 then
      raise exception 'HG_SHARE_LIMIT: 30 shares a day' using errcode = '54000';
    end if;
    perform horsegpt.notify(new.coach_id, 'messages', 'video_shared', horsegpt.display_name(new.owner_id) || ' shared a ride video with you',
      left(new.note, 300), '/coaching/' || new.training_log_id, new.owner_id, 'training_log', new.training_log_id);
  else
    if new.training_log_id is distinct from old.training_log_id or new.owner_id is distinct from old.owner_id
       or new.coach_id is distinct from old.coach_id or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."learn_voice_send"("p_rider_no" bigint, "p_title" "text", "p_path" "text", "p_seconds" integer) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_uid uuid := (select auth.uid()); v_rider uuid; v_rule text; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select a.user_id into v_rider from horsegpt.accounts a where a.member_no = p_rider_no;
  if v_rider is null then raise exception 'HG_NO_MEMBER: no member has that number' using errcode = '22023'; end if;
  v_rule := horsegpt.youth_contact_check(v_rider);
  if v_rule = 'self' then raise exception 'HG_SELF: you cannot send a note to yourself' using errcode = '22023'; end if;
  if v_rule = 'youth_rule' then
    raise exception 'HG_YOUTH_RULE: riders under 18 only get notes from people they follow or share a team with' using errcode = '42501';
  end if;
  if v_rule <> 'ok' then raise exception 'HG_UNAVAILABLE: that member cannot get notes right now' using errcode = '42501'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_uid::text or p_path ~ '\.\.'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'learn-media' and o.name = p_path) then
    raise exception 'HG_FILE: record the note again' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.learn_voice_notes n where n.coach_id = v_uid and n.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_RATE_LIMIT: 50 voice notes a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.learn_voice_notes (coach_id, rider_id, title, file_path, seconds)
  values (v_uid, v_rider, coalesce(nullif(btrim(p_title), ''), 'Voice note'), p_path, p_seconds)
  returning id into v_id;
  return v_id;
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."group_invite"("p_group" "uuid", "p_member_no" bigint) RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := (select auth.uid()); v_user uuid; v_why text; v_slug text; v_name text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null then raise exception 'HG_NOT_FOUND: no member with that number' using errcode = '22023'; end if;
  v_why := horsegpt.youth_contact_check(v_user);
  if v_why = 'youth_rule' then
    raise exception 'HG_YOUTH_RULE: this member is under 18; they can join by asking, or be invited by someone they follow' using errcode = '42501';
  elsif v_why <> 'ok' then
    raise exception 'HG_NOT_FOUND: you can''t invite this member' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.group_members m where m.invited_by = v_me and m.created_at > now() - interval '1 day') >= 100 then
    raise exception 'HG_RATE_LIMIT: 100 invites a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.group_members (group_id, user_id, role, status, invited_by) values (p_group, v_user, 'member', 'invited', v_me)
  on conflict (group_id, user_id) do update set status = case when horsegpt.group_members.status = 'requested' then 'active'
                                                              else horsegpt.group_members.status end,
                                                joined_at = case when horsegpt.group_members.status = 'requested' then now()
                                                                 else horsegpt.group_members.joined_at end;
  select g.slug, g.name into v_slug, v_name from horsegpt.groups g where g.id = p_group;
  perform horsegpt.notify(v_user, 'invites', 'group_invite', 'You''re invited to ' || v_name, null, '/groups/' || v_slug, v_me, 'group', p_group);
  return 'invited';
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."group_invite_owners"("p_group" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := (select auth.uid()); g horsegpt.groups%rowtype; v_n int := 0; r record;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select * into g from horsegpt.groups where id = p_group;
  if g.kind <> 'ownership' or g.animal_id is null then raise exception 'HG_BAD_KIND: ownership groups only' using errcode = '22023'; end if;
  for r in
    select distinct u from (
      select a.owner_id u from horsegpt.animals a where a.id = g.animal_id
      union select t.party_user_id from horsegpt.animal_ties t
        where t.animal_id = g.animal_id and t.role in ('owner', 'co_owner') and t.status = 'active' and t.party_user_id is not null
      union select s.user_id from horsegpt.horse_shares s
        where s.animal_id = g.animal_id and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())) x
    where u is not null and u <> v_me and horsegpt.account_active(u) and horsegpt.youth_contact_check(u) = 'ok'
      and not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = u)
  loop
    insert into horsegpt.group_members (group_id, user_id, role, status, invited_by) values (p_group, r.u, 'member', 'invited', v_me);
    perform horsegpt.notify(r.u, 'invites', 'group_invite', 'You''re invited to ' || g.name, null, '/groups/' || g.slug, v_me, 'group', p_group);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."guardian_teen_activity"("p_teen" "uuid", "p_limit" integer DEFAULT 100) RETURNS TABLE("kind" "text", "at" timestamp with time zone, "ref" "uuid", "detail" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    select * from (
      select 'follows'::text, f.created_at, f.target_id,
             f.target_kind || ': ' || coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a
                                                where f.target_kind = 'member' and a.user_id = f.target_id),
                                               (select p.name from horsegpt.profiles p where p.id = f.target_id), '')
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
      select 'direct_message', d.created_at, d.thread_id, left(coalesce(d.body, ''), 500)
        from horsegpt_lockbox.dm_messages d where d.sender_link = v_t
      union all
      select 'coach_video_share', s.created_at, s.training_log_id,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = s.coach_id), '')
        from horsegpt.video_shares s where s.owner_id = p_teen
      union all
      select 'coach_voice_note', n.created_at, n.id,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = n.coach_id), '')
               || ': ' || coalesce(n.title, '')
        from horsegpt.learn_voice_notes n where n.rider_id = p_teen
    ) x order by 2 desc limit v_n;
end $$;

do $$
declare b record;
begin
  select * into b from _m2_before;
  if b.threads <> (select count(*) from horsegpt_lockbox.dm_threads)
     or b.messages <> (select count(*) from horsegpt_lockbox.dm_messages) then
    raise exception 'M2 check failed: message counts changed';
  end if;
end $$;
