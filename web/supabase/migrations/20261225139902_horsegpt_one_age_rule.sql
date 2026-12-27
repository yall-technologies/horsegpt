-- Six name and people functions ask the one shared age rule, is_minor_account, instead of each reading one age column.
-- Only the function bodies change. No saved row, table, right or screen changes.

create or replace function horsegpt.safe_name(p_user uuid)
 returns text
 language sql
 stable security definer
 set search_path to ''
as $function$
  select case
           when a.user_id = (select auth.uid()) then horsegpt.display_name(a.user_id)
           when horsegpt.is_minor_account(a.user_id) and not horsegpt.is_connected((select auth.uid()), a.user_id)
             then 'Young rider ' || horsegpt.initials(a.first_name, a.last_name)
           else horsegpt.display_name(a.user_id) end
  from horsegpt.accounts a where a.user_id = p_user and horsegpt.is_member();
$function$;

create or replace function horsegpt.member_profile(p_user uuid)
 returns table(user_id uuid, member_no bigint, display_name text, competes_as text, roles text[], city text, residence_state text, photo_path text, member_since timestamp with time zone, is_minor boolean, followers integer, following integer, i_follow boolean, connected boolean)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select c.user_id, c.member_no, c.display_name,
         case when horsegpt.field_visible(a.user_id, 'competes_as') then a.competes_as end,
         c.roles, c.city, c.residence_state, c.photo_path, a.created_at, horsegpt.is_minor_account(a.user_id),
         (select count(*)::int from horsegpt.follows f where f.target_kind = 'member' and f.target_id = a.user_id and not f.is_private),
         (select count(*)::int from horsegpt.follows f where f.follower = a.user_id and not f.is_private),
         horsegpt.follows_member((select auth.uid()), a.user_id),
         horsegpt.is_connected((select auth.uid()), a.user_id)
  from horsegpt.member_card(p_user) c join horsegpt.accounts a on a.user_id = c.user_id
  where not horsegpt.blocked_by_me(p_user);
$function$;

create or replace function horsegpt.member_search(p_q text, p_limit integer DEFAULT 20)
 returns table(user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare v_q text := lower(btrim(coalesce(p_q, ''))); v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
    with hits as materialized (
      select a.user_id, a.first_name, a.last_name from horsegpt.accounts a
      where a.status = 'active' and a.user_id <> v_me
        and (position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0
             or position(v_q in lower(coalesce(a.competes_as, ''))) > 0
             or a.member_no::text = v_q))
    , ok as (
      select h.user_id, h.first_name, h.last_name from hits h
      where not horsegpt.blocked_either(h.user_id)
        and (not horsegpt.is_minor_account(h.user_id) or horsegpt.is_connected(v_me, h.user_id))
      order by h.first_name, h.last_name
      limit greatest(1, least(coalesce(p_limit, 20), 50)))
    select c.* from ok, lateral horsegpt.member_card(ok.user_id) c
    order by ok.first_name, ok.last_name;
end $function$;

create or replace function horsegpt.member_search_handles(p_q text, p_limit integer DEFAULT 20)
 returns table(user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text, public_handle text, full_name text, is_test boolean)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare v_q text := lower(btrim(regexp_replace(coalesce(p_q, ''), '^@', ''))); v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
    with hits as materialized (
      select a.user_id, a.first_name, a.last_name, a.public_handle, a.is_test from horsegpt.accounts a
      where a.status = 'active' and a.user_id <> v_me
        and (position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0
             or position(v_q in lower(coalesce(a.competes_as, ''))) > 0
             or position(v_q in lower(coalesce(a.public_handle, ''))) > 0
             or a.member_no::text = v_q))
    , ok as (
      select h.* from hits h
      where not horsegpt.blocked_either(h.user_id)
        and (not horsegpt.is_minor_account(h.user_id) or horsegpt.is_connected(v_me, h.user_id))
      order by h.first_name, h.last_name
      limit greatest(1, least(coalesce(p_limit, 20), 50)))
    select c.user_id, c.member_no, c.display_name, c.roles, c.city, c.residence_state, c.photo_path,
           ok.public_handle,
           case when ok.is_test then ok.first_name || ' ' || ok.last_name end,
           ok.is_test
    from ok, lateral horsegpt.member_card(ok.user_id) c
    order by ok.first_name, ok.last_name;
end $function$;

create or replace function horsegpt.member_by_number(p_no bigint)
 returns table(user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select c.* from horsegpt.accounts a cross join lateral horsegpt.member_card(a.user_id) c
  where horsegpt.is_member() and a.member_no = p_no and a.status = 'active' and a.user_id <> (select auth.uid()) and not horsegpt.blocked_either(a.user_id)
    and (not horsegpt.is_minor_account(a.user_id) or horsegpt.is_connected((select auth.uid()), a.user_id));
$function$;

create or replace function horsegpt.display_name_safe(p_user uuid)
 returns text
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare v_first text; v_last text;
begin
  select first_name, last_name into v_first, v_last
    from horsegpt.accounts where user_id = p_user;
  if v_first is null then return null; end if;
  if horsegpt.is_minor_account(p_user) then
    return left(v_first, 1) || case when v_last is null or v_last = '' then '' else left(v_last, 1) end;
  end if;
  return btrim(v_first || ' ' || coalesce(v_last, ''));
end $function$;
