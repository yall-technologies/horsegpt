-- Undo: take these Messages functions away. Put the older code back first. The BarnLine chats that were copied go from Messages; their first rows were never touched.
delete from horsegpt_lockbox.dm_messages d using horsegpt.barnline_messages b where b.id = d.id;
delete from horsegpt_lockbox.dm_threads t using horsegpt.barnline_threads b where b.id = t.id and not exists (select 1 from horsegpt_lockbox.dm_messages d where d.thread_id = t.id);
-- The functions as they were before.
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
CREATE OR REPLACE FUNCTION horsegpt.dm_member_request_state()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me_link uuid := horsegpt_lockbox.my_link(); v_other uuid;
begin
  if v_me_link is not null and new.link_id <> v_me_link then
    v_other := horsegpt.user_of_link(new.link_id);
    if not (horsegpt.follows_member(v_other, (select auth.uid())) or horsegpt.share_team(v_other, (select auth.uid()))) then
      new.state := 'request';
      new.state_at := now();
    end if;
  end if;
  return new;
end $function$;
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
CREATE OR REPLACE FUNCTION horsegpt.dm_open(p_user uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_other uuid; v_t uuid; v_why text := horsegpt.dm_can_message(p_user);
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  select l.link_id into v_other from horsegpt_lockbox.links l where l.user_id = p_user;
  select a.thread_id into v_t from horsegpt_lockbox.dm_members a
    join horsegpt_lockbox.dm_members b on b.thread_id = a.thread_id and b.link_id = v_other
   where a.link_id = v_me limit 1;
  if v_t is null then
    insert into horsegpt_lockbox.dm_threads default values returning id into v_t;
    insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_me), (v_t, v_other);
  end if;
  return v_t;
end $function$;
-- Functions
drop function if exists horsegpt.msg_my_pages();
drop function if exists horsegpt.page_updates_seen();
drop function if exists horsegpt.page_updates(uuid, timestamptz);
drop function if exists horsegpt.page_update_remove(uuid);
drop function if exists horsegpt.page_update_send(uuid, text);
drop function if exists horsegpt.page_reply_remove(uuid);
drop function if exists horsegpt.page_reply_save(uuid, uuid, text, text, text);
drop function if exists horsegpt.page_reply_list(uuid);
drop function if exists horsegpt.page_reply_setup_save(uuid, text, boolean, text);
drop function if exists horsegpt.page_reply_setup_get(uuid);
drop function if exists horsegpt._msg_page_answers(uuid, uuid, uuid, text);
drop function if exists horsegpt.msg_open_follower(uuid, uuid);
drop function if exists horsegpt.msg_open_page(uuid);
drop function if exists horsegpt._msg_pair(uuid, uuid);
drop function if exists horsegpt._msg_expected(uuid, uuid);
