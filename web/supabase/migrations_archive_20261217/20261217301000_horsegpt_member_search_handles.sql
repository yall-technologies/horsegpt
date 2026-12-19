-- New-message picker: find people by handle as well as name, and tell test accounts apart.
-- Before: member_search matched only name, competes-as and member number, and showed "Test B." for two different people.
-- This adds horsegpt.member_search_handles (the old member_search stays as it is). Same visibility rules:
-- blocked people and not-yet-adult accounts you are not connected to stay hidden; test accounts show for admins and
-- other test accounts (member_card -> test_row_visible), so nothing is hidden from admins.
create or replace function horsegpt.member_search_handles(p_q text, p_limit integer default 20)
returns table(user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text,
              photo_path text, public_handle text, full_name text, is_test boolean)
language plpgsql stable security definer set search_path to '' as $$
declare v_q text := lower(btrim(regexp_replace(coalesce(p_q, ''), '^@', ''))); v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
    with hits as materialized (
      select a.user_id, a.first_name, a.last_name, a.adult_on, a.public_handle, a.is_test from horsegpt.accounts a
      where a.status = 'active' and a.user_id <> v_me
        and (position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0
             or position(v_q in lower(coalesce(a.competes_as, ''))) > 0
             or position(v_q in lower(coalesce(a.public_handle, ''))) > 0
             or a.member_no::text = v_q))
    , ok as (
      select h.* from hits h
      where not horsegpt.blocked_either(h.user_id)
        and (h.adult_on is null or h.adult_on <= current_date or horsegpt.is_connected(v_me, h.user_id))
      order by h.first_name, h.last_name
      limit greatest(1, least(coalesce(p_limit, 20), 50)))
    select c.user_id, c.member_no, c.display_name, c.roles, c.city, c.residence_state, c.photo_path,
           ok.public_handle,
           case when ok.is_test then ok.first_name || ' ' || ok.last_name end,
           ok.is_test
    from ok, lateral horsegpt.member_card(ok.user_id) c
    order by ok.first_name, ok.last_name;
end $$;
revoke all on function horsegpt.member_search_handles(text, int) from public, anon;
grant execute on function horsegpt.member_search_handles(text, int) to authenticated;
