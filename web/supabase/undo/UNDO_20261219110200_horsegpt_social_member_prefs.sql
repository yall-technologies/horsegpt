-- Undo 20261219110200 (Corral W12). Puts back the earlier bodies of field_visible and member_profile (baseline) and
-- member_field_visible (20261219110100), and removes what the file added. Members' saved picks go with the table.
begin;
CREATE OR REPLACE FUNCTION "horsegpt"."field_visible"("p_user" "uuid", "p_field" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select p_user = (select auth.uid()) or horsegpt.is_admin()
      or coalesce((select case fp.audience
                            when 'members' then true
                            when 'connections' then horsegpt.is_connected((select auth.uid()), p_user)
                            else false end
                   from horsegpt.field_privacy fp where fp.user_id = p_user and fp.field = p_field), true);
$$;
create or replace function horsegpt.member_field_visible(p_owner uuid, p_field text) returns boolean
  language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid),
       lvl as (select coalesce((select s.level from horsegpt.social_field_settings s where s.user_id = p_owner and s.field_key = p_field),
                               horsegpt.social_audience_default('person_page')) as level)
  select me.uid = p_owner
      or horsegpt.social_is_parent_of(p_owner)
      or case lvl.level
           when 'public' then true
           when 'members' then me.uid is not null
           when 'followers' then exists (select 1 from horsegpt.follows f where f.follower = me.uid and f.target_kind = 'member' and f.target_id = p_owner)
           else false end
  from me, lvl;
$$;

CREATE OR REPLACE FUNCTION "horsegpt"."member_profile"("p_user" "uuid") RETURNS TABLE("user_id" "uuid", "member_no" bigint, "display_name" "text", "competes_as" "text", "roles" "text"[], "city" "text", "residence_state" "text", "photo_path" "text", "member_since" timestamp with time zone, "is_minor" boolean, "followers" integer, "following" integer, "i_follow" boolean, "connected" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select c.user_id, c.member_no, c.display_name,
         case when horsegpt.field_visible(a.user_id, 'competes_as') then a.competes_as end,
         c.roles, c.city, c.residence_state, c.photo_path, a.created_at, a.adult_on > current_date,
         (select count(*)::int from horsegpt.follows f where f.target_kind = 'member' and f.target_id = a.user_id and not f.is_private),
         (select count(*)::int from horsegpt.follows f where f.follower = a.user_id and not f.is_private),
         horsegpt.follows_member((select auth.uid()), a.user_id),
         horsegpt.is_connected((select auth.uid()), a.user_id)
  from horsegpt.member_card(p_user) c join horsegpt.accounts a on a.user_id = c.user_id
  where not horsegpt.blocked_by_me(p_user);
$$;
drop policy if exists posts_circle_hide on horsegpt.posts;
drop function if exists horsegpt.my_circle_hides();
drop function if exists horsegpt.circle_hidden_from(uuid);
drop trigger if exists follows_member_share on horsegpt.follows;
drop function if exists horsegpt.follows_member_share();
drop function if exists horsegpt.my_post_audience();
drop table if exists horsegpt.social_member_prefs;
commit;
