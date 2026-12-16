-- Follower counts and follower lists for farm, business and event pages (like member pages already have).
-- Public follows only (private follows are never counted or listed); blocked, suspended and unconnected minors left out of the list.
create or replace function horsegpt.profile_follow_count(p_profile uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when horsegpt.social_page_visible(p_profile) then
    (select count(*)::int from horsegpt.follows f
      where f.target_kind = 'profile' and f.target_id = p_profile and not f.is_private
        and horsegpt.account_active(f.follower))
  else null end;
$$;

create or replace function horsegpt.profile_followers(p_profile uuid, p_limit int default 200)
returns table (user_id uuid, name text, member_no bigint, followed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id)
  select f.follower, horsegpt.display_name(f.follower), horsegpt.member_no_of(f.follower), f.created_at
  from horsegpt.follows f, me
  where horsegpt.social_page_visible(p_profile)
    and f.target_kind = 'profile' and f.target_id = p_profile and not f.is_private
    and horsegpt.account_active(f.follower) and not horsegpt.blocked_either(f.follower)
    and (f.follower = me.id or not horsegpt.is_minor_account(f.follower) or horsegpt.is_connected(me.id, f.follower))
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 500);
$$;

revoke all on function horsegpt.profile_follow_count(uuid), horsegpt.profile_followers(uuid, int) from public, anon;
grant execute on function horsegpt.profile_follow_count(uuid), horsegpt.profile_followers(uuid, int) to authenticated;
