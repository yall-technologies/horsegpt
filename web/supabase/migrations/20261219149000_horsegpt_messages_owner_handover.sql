-- Messages (BarnLine) change file M13b for build package W27: chat owner hand-over (BarnLine spec v2, DB change M13
-- groups_plus, item 5, left out of 20261219126000 until the database checker could tell a role COLUMN write from a
-- role switch; Kinnon approved narrowing the checker Dec 19 16:26 UTC).
--   1. dm_owner_handover(thread, person): the chat's owner hands ownership to another person in the chat who has
--      opened it. The old owner stays on as a chat admin. Written to audit_log (messages.owner_handover).
--   2. A Group's own owner stays a chat admin through the Group (dm_is_chat_admin), so handing over a group chat
--      never locks the Group's owner out.
--   Switch messages_owner_handover_on (Admin Studio; off stops hand-overs).
-- Undo: undo/UNDO_20261219149000_horsegpt_messages_owner_handover.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_owner_handover_on', true, true, 'Messages: off stops chat owners handing ownership to someone else.')
on conflict (key) do nothing;

create function horsegpt.dm_owner_handover(p_thread uuid, p_link uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_to_user uuid;
begin
  if v_me is null or not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  if not horsegpt.dm_switch_on('messages_owner_handover_on') then raise exception 'HG_OFF: hand-over is turned off' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_me
                   and m.state = 'accepted' and m.role = 'owner') then
    raise exception 'HG_NOT_ALLOWED: only the chat owner can hand it over' using errcode = '42501';
  end if;
  if p_link is null or p_link = v_me then raise exception 'HG_PICK_SOMEONE: pick another person in the chat' using errcode = '22023'; end if;
  select l.user_id into v_to_user from horsegpt_lockbox.dm_members m join horsegpt_lockbox.links l on l.link_id = m.link_id
   where m.thread_id = p_thread and m.link_id = p_link and m.state = 'accepted';
  if v_to_user is null or not horsegpt.dm_thread_access_for(v_to_user, p_thread) then
    raise exception 'HG_NOT_FOUND: that person has not opened this chat yet' using errcode = '22023';
  end if;
  update horsegpt_lockbox.dm_members set role = 'admin' where thread_id = p_thread and link_id = v_me;
  update horsegpt_lockbox.dm_members set role = 'owner' where thread_id = p_thread and link_id = p_link;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, reason)
  values ((select auth.uid()), 'messages.owner_handover', 'chat', p_thread::text, 'to ' || v_to_user::text);
end $$;
alter function horsegpt.dm_owner_handover(uuid, uuid) owner to postgres;
revoke all on function horsegpt.dm_owner_handover(uuid, uuid) from public, anon;
grant execute on function horsegpt.dm_owner_handover(uuid, uuid) to authenticated, service_role;
