-- Person pickers send a public handle, never a member number. Some older functions still take a member number
-- (group invites, voice notes), so the server turns the picked handle into the number here. Same visibility rule as member_by_handle
-- (under-18s and members the caller can't see come back empty).
create or replace function horsegpt.member_no_by_handle(p_handle text)
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := horsegpt.member_by_handle(p_handle); v_no bigint;
begin
  if v_user is null then return null; end if;
  select a.member_no into v_no from horsegpt.accounts a where a.user_id = v_user;
  return v_no;
end $$;
revoke all on function horsegpt.member_no_by_handle(text) from public, anon;
grant execute on function horsegpt.member_no_by_handle(text) to authenticated;
