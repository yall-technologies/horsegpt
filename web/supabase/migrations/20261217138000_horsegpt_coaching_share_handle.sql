-- Share a ride with a coach picked by name: the picker sends the coach's public handle, never a member number.
-- Same checks as coaching_share (it is called with the caller's own rights); unknown or hidden handle = not found.
-- Undo: drop function horsegpt.coaching_share_handle(uuid, text, text);
create or replace function horsegpt.coaching_share_handle(p_log uuid, p_handle text, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := horsegpt.member_by_handle(p_handle); v_no bigint;
begin
  if v_user is null then raise exception 'coach not found'; end if;
  select a.member_no into v_no from horsegpt.accounts a where a.user_id = v_user;
  return horsegpt.coaching_share(p_log, v_no, p_note);
end $$;
revoke all on function horsegpt.coaching_share_handle(uuid, text, text) from public, anon;
grant execute on function horsegpt.coaching_share_handle(uuid, text, text) to authenticated;
