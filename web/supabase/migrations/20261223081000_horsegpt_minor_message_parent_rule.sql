-- Kinnon, Dec 23 2026 (Decision log D-44, "the parent rule"), the same in every message system:
--   13 to 17: an adult and a teen can message only if the teen follows them or shares a team AND a linked parent can see it.
--   Under 13: only their own parent. Kids with kids: follow or share a team, as before.
-- Every send is checked, not only the first one. Group invites and ride-video shares keep their old rule (contact_can_reach).
-- Changes no member data.

create or replace function horsegpt.is_linked_parent(p_parent uuid, p_minor uuid) returns boolean
    language sql stable security definer
    set search_path to ''
    as $$
  select exists (select 1 from horsegpt_lockbox.guardian_links g
                 join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link
                 join horsegpt_lockbox.links lm on lm.link_id = g.minor_link
                 where g.approved_at is not null and g.ended_at is null
                   and lm.user_id = p_minor and (p_parent is null or lp.user_id = p_parent)
                   and horsegpt.account_active(lp.user_id));
$$;
comment on function horsegpt.is_linked_parent(uuid, uuid) is
  'True when p_parent is an approved, active linked parent of p_minor. p_parent null: true when the minor has any linked parent.';
revoke all on function horsegpt.is_linked_parent(uuid, uuid) from public, anon, authenticated;

-- A teen who gave an age range but no birthday counts as a minor too.
CREATE OR REPLACE FUNCTION horsegpt.is_minor_account(p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.accounts a where a.user_id = p_user
                 and (a.adult_on > current_date
                      or (a.adult_on is null and (a.age_group = '13_17' or a.is_18_plus is false))));
$function$;

create or replace function horsegpt.youth_message_rule(p_from uuid, p_to uuid) returns text
    language sql stable security definer
    set search_path to ''
    as $$
  select case
    when not m.from_minor and not m.to_minor then 'ok'
    when horsegpt.is_linked_parent(p_from, p_to) or horsegpt.is_linked_parent(p_to, p_from) then 'ok'
    when horsegpt.is_under_13_account(p_from) or horsegpt.is_under_13_account(p_to) then 'youth_rule'
    when not m.same_team and ((m.from_minor and not horsegpt.follows_member(p_from, p_to))
                              or (m.to_minor and not horsegpt.follows_member(p_to, p_from))) then 'youth_rule'
    when m.from_minor <> m.to_minor
         and not horsegpt.is_linked_parent(null, case when m.from_minor then p_from else p_to end) then 'youth_rule'
    else 'ok' end
  from (select horsegpt.is_minor_account(p_from) as from_minor, horsegpt.is_minor_account(p_to) as to_minor,
               horsegpt.share_team(p_from, p_to) as same_team) m;
$$;
revoke all on function horsegpt.youth_message_rule(uuid, uuid) from public, anon, authenticated;

-- The old rule, unchanged, for group invites and ride-video shares.
CREATE OR REPLACE FUNCTION horsegpt.contact_can_reach(p_other uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    when horsegpt.is_minor_account(p_other)
         and not (horsegpt.follows_member(p_other, (select auth.uid())) or horsegpt.share_team(p_other, (select auth.uid())))
      then 'youth_rule'
    when horsegpt.is_minor_account((select auth.uid()))
         and not (horsegpt.follows_member((select auth.uid()), p_other) or horsegpt.share_team(p_other, (select auth.uid())))
      then 'youth_rule'
    else 'ok' end;
$function$;
revoke all on function horsegpt.contact_can_reach(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION horsegpt.dm_can_message(p_other uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    else horsegpt.youth_message_rule((select auth.uid()), p_other) end;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.group_invite(p_group uuid, p_member_no bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_user uuid; v_why text; v_slug text; v_name text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null then raise exception 'HG_NOT_FOUND: no member with that number' using errcode = '22023'; end if;
  v_why := horsegpt.contact_can_reach(v_user);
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
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.group_invite_owners(p_group uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    where u is not null and u <> v_me and horsegpt.account_active(u) and horsegpt.contact_can_reach(u) = 'ok'
      and not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = u)
  loop
    insert into horsegpt.group_members (group_id, user_id, role, status, invited_by) values (p_group, r.u, 'member', 'invited', v_me);
    perform horsegpt.notify(r.u, 'invites', 'group_invite', 'You''re invited to ' || g.name, null, '/groups/' || g.slug, v_me, 'group', p_group);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_video_shares()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_why text;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from horsegpt.training_logs l
                   where l.id = new.training_log_id and l.rider_id = new.owner_id and l.video_path is not null) then
      raise exception 'HG_NO_VIDEO: share one of your own rides that has a video' using errcode = '22023';
    end if;
    v_why := horsegpt.contact_can_reach(new.coach_id);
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
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.learn_voice_send(p_rider_no bigint, p_title text, p_path text, p_seconds integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_rider uuid; v_rule text; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select a.user_id into v_rider from horsegpt.accounts a where a.member_no = p_rider_no;
  if v_rider is null then raise exception 'HG_NO_MEMBER: no member has that number' using errcode = '22023'; end if;
  v_rule := horsegpt.dm_can_message(v_rider);
  if v_rule = 'self' then raise exception 'HG_SELF: you cannot send a note to yourself' using errcode = '22023'; end if;
  -- a linked parent can't play voice notes yet, so an adult who isn't the parent can't send one to a minor
  if v_rule = 'youth_rule' or (horsegpt.is_minor_account(v_rider) <> horsegpt.is_minor_account(v_uid)
                               and not horsegpt.is_linked_parent(v_uid, v_rider)
                               and not horsegpt.is_linked_parent(v_rider, v_uid)) then
    raise exception 'HG_YOUTH_RULE: riders under 18 get voice notes only from their own parent or friends under 18' using errcode = '42501';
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
  if (select count(*) from horsegpt.barn_messages m where m.sender_id = v_me and m.created_at > now() - interval '1 day') >= 500 then
    raise exception 'HG_RATE_LIMIT: 500 messages a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.barn_messages (barn_id, sender_id, to_user_id, animal_id, body)
  values (p_barn, v_me, p_to, p_animal, left(btrim(p_body), 4000)) returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.barnline_open_thread(p_other uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_a uuid; v_b uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_other is null or p_other = v_uid then raise exception 'Pick another member' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_other) then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if exists (
    select 1 from horsegpt.blocks b
     where (b.blocker = v_uid and b.blocked = p_other) or (b.blocker = p_other and b.blocked = v_uid)
  ) then
    raise exception 'This chat is blocked' using errcode = '42501';
  end if;
  if horsegpt.youth_message_rule(v_uid, p_other) <> 'ok' then
    raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
  end if;
  if v_uid < p_other then v_a := v_uid; v_b := p_other; else v_a := p_other; v_b := v_uid; end if;
  insert into horsegpt.barnline_threads (member_a, member_b) values (v_a, v_b)
  on conflict (member_a, member_b) do nothing;
  select t.id into v_id from horsegpt.barnline_threads t where t.member_a = v_a and t.member_b = v_b;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.barnline_send(p_thread uuid, p_body text, p_warned boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_other uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select case when t.member_a = v_uid then t.member_b else t.member_a end into v_other
    from horsegpt.barnline_threads t where t.id = p_thread and (t.member_a = v_uid or t.member_b = v_uid);
  if v_other is null then
    raise exception 'Thread closed' using errcode = '42501';
  end if;
  if horsegpt.blocked_either(v_other) then raise exception 'This chat is blocked' using errcode = '42501'; end if;
  if horsegpt.youth_message_rule(v_uid, v_other) <> 'ok' then
    raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
  end if;
  insert into horsegpt.barnline_messages (thread_id, sender_id, body, scrub_warned)
  values (p_thread, v_uid, btrim(p_body), coalesce(p_warned, false))
  returning id into v_id;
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
      select case when b.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, b.created_at, b.thread_id,
             left(horsegpt.safe_name(case when t.member_a = p_teen then t.member_b else t.member_a end) || ': ' || b.body, 500)
        from horsegpt.barnline_messages b join horsegpt.barnline_threads t on t.id = b.thread_id
       where p_teen in (t.member_a, t.member_b)
      union all
      select case when m.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(case when m.sender_id = p_teen then m.to_user_id else m.sender_id end) || ': ' || m.body, 500)
        from horsegpt.barn_messages m where m.to_user_id is not null and p_teen in (m.sender_id, m.to_user_id)
    ) x order by 2 desc limit v_n;
end $function$;
