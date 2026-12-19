-- Undo 20261219111600 (Corral W32). Removes friends, lists and the feed hooks; puts back the earlier feed,
-- can_see_post and social_post_seen bodies.
begin;
CREATE OR REPLACE FUNCTION "horsegpt"."social_posts"("p_scope" "text", "p_before" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_limit" integer DEFAULT 20, "p_post" "uuid" DEFAULT NULL::"uuid", "p_author" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("id" "uuid", "author" "uuid", "author_name" "text", "author_member_no" bigint, "mine" boolean, "body" "text", "media" "text"[], "audience" "text", "team_profile_id" "uuid", "team_name" "text", "share_kind" "text", "share_ref" "uuid", "share_snapshot" "jsonb", "created_at" timestamp with time zone, "comments" integer, "reactions" "jsonb", "my_reaction" "text", "tags" "jsonb", "reason" "text", "hidden" boolean, "hidden_reason" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  with me as (select (select auth.uid()) as id,
                     (select a.residence_state from horsegpt.accounts a where a.user_id = (select auth.uid())) as state),
       w as (select coalesce(horsegpt.social_setting_int('social_rank_followed'), 0) as followed,
                    coalesce(horsegpt.social_setting_int('social_rank_interaction'), 0) as interaction,
                    coalesce(horsegpt.social_setting_int('social_rank_recency'), 0) as recency,
                    coalesce(horsegpt.social_setting_int('social_rank_media'), 0) as media,
                    coalesce(horsegpt.social_setting_int('social_rank_new_poster'), 0) as new_poster,
                    coalesce(horsegpt.social_setting_int('social_rank_nearby'), 0) as nearby,
                    greatest(1, coalesce(horsegpt.social_setting_int('social_rank_window_hours'), 72)) as window_h,
                    greatest(1, coalesce(horsegpt.social_setting_int('social_rank_new_poster_posts'), 5)) as first_posts,
                    greatest(1, coalesce(horsegpt.social_setting_int('social_rank_interaction_days'), 30)) as look_days)
  select p.id, p.author, coalesce(horsegpt.display_name(p.author), 'Member'), horsegpt.member_no_of(p.author),
         p.author = me.id, p.body, p.media, p.audience, p.team_profile_id,
         (select tp.name from horsegpt.profiles tp where tp.id = p.team_profile_id and horsegpt.social_page_visible(tp.id)),
         p.share_kind, p.share_ref, p.share_snapshot, p.created_at,
         (select count(*)::int from horsegpt.post_comments c where c.post_id = p.id
            and (c.author = me.id or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author)))),
         coalesce((select jsonb_object_agg(x.kind, x.n) from (
                     select r.kind, count(*)::int n from horsegpt.post_reactions r
                     where r.post_id = p.id and not horsegpt.blocked_by_me(r.user_id) group by r.kind) x), '{}'::jsonb),
         (select r.kind from horsegpt.post_reactions r where r.post_id = p.id and r.user_id = me.id),
         coalesce((select jsonb_agg(t.tag order by t.ord) from (
            select 1 as ord, jsonb_build_object('kind', 'animal', 'id', an.id, 'name',
                     case when an.barn_name is not null and an.barn_name <> an.name then an.name || ' (' || an.barn_name || ')' else an.name end) as tag
              from horsegpt.post_tags pt join horsegpt.animals an on an.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'animal' and horsegpt.social_animal_visible(an.id)
            union all
            select 2, jsonb_build_object('kind', 'profile', 'id', pr.id, 'name', pr.name, 'slug', pr.slug)
              from horsegpt.post_tags pt join horsegpt.profiles pr on pr.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'profile' and horsegpt.social_page_visible(pr.id)
            union all
            select 3, jsonb_build_object('kind', 'member', 'id', pt.tag_id, 'name', horsegpt.display_name(pt.tag_id),
                                         'member_no', horsegpt.member_no_of(pt.tag_id))
              from horsegpt.post_tags pt
              where pt.post_id = p.id and pt.tag_kind = 'member' and horsegpt.account_active(pt.tag_id)
                and not horsegpt.blocked_either(pt.tag_id)
                and (not horsegpt.is_minor_account(pt.tag_id) or horsegpt.is_connected(me.id, pt.tag_id))
            union all
            select 4, jsonb_build_object('kind', 'event', 'id', ev.id, 'name', ev.name, 'slug', ev.slug)
              from horsegpt.post_tags pt join horsegpt.events ev on ev.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'event') t), '[]'::jsonb),
         case when p_scope <> 'following' or p.author = me.id then null
              when horsegpt.follows_member(me.id, p.author) then 'You follow ' || coalesce(horsegpt.display_name(p.author), 'this member')
              when p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id) then 'Your farm team'
              else (select 'You follow ' || pr.name from horsegpt.post_tags pt
                      join horsegpt.follows f on f.follower = me.id and f.target_kind = pt.tag_kind and f.target_id = pt.tag_id
                      join horsegpt.profiles pr on pr.id = pt.tag_id
                    where pt.post_id = p.id and pt.tag_kind = 'profile' limit 1) end,
         p.hidden_at is not null,
         case when p.hidden_at is not null then horsegpt.social_hidden_reason('post', p.id, p.author) end
  from horsegpt.posts p, me, w
  where horsegpt.is_member()
    and p.deleted_at is null and (p.status = 'live' or p.author = me.id)
    and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at)
    and (p.audience <> 'followers' or p.author = me.id or not horsegpt.circle_hidden_from(p.author))
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
    and case p_scope
      when 'post' then p.id = p_post
      -- Posts tagged with a horse (p_post carries the horse id), minus the ones its owner hid from the horse page.
      when 'animal' then p.hidden_at is null
           and exists (select 1 from horsegpt.post_tags t where t.post_id = p.id and t.tag_kind = 'animal' and t.tag_id = p_post)
           and not exists (select 1 from horsegpt.post_tag_hides h where h.post_id = p.id and h.animal_id = p_post)
      when 'author' then p.author = p_author and (p.hidden_at is null or p.author = me.id)
      when 'everyone' then (p.hidden_at is null or p.author = me.id)
      -- For you (SO-10): everything I can see from the ranking window, ordered by the Admin's weights below.
      when 'for_you' then (p.hidden_at is null or p.author = me.id)
           and p.created_at > now() - make_interval(hours => w.window_h)
      -- Nearby: members in my state, newest first.
      when 'nearby' then p.hidden_at is null and p.author <> me.id and me.state is not null
           and exists (select 1 from horsegpt.accounts a where a.user_id = p.author and a.residence_state = me.state)
      when 'following' then (p.hidden_at is null or p.author = me.id)
           and (p.author = me.id
                or exists (select 1 from horsegpt.follows f where f.follower = me.id
                           and f.target_kind = 'member' and f.target_id = p.author)
                or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f
                             on f.follower = me.id and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                           where t.post_id = p.id and t.tag_kind in ('profile', 'animal'))
                or (p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id)))
      else false end
    and (p_scope in ('post', 'author', 'animal')
         or (not exists (select 1 from horsegpt.mutes m where m.muter = me.id and m.target_kind = 'member' and m.target_id = p.author)
             and not exists (select 1 from horsegpt.post_tags t join horsegpt.mutes m
                               on m.muter = me.id and m.target_kind = 'profile' and m.target_id = t.tag_id
                             where t.post_id = p.id and t.tag_kind = 'profile')))
  order by case when p_scope = 'for_you' then
             w.followed * (horsegpt.follows_member(me.id, p.author)
                           or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f
                                        on f.follower = me.id and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                                      where t.post_id = p.id and t.tag_kind in ('profile', 'animal')))::int
           + w.interaction * (exists (select 1 from horsegpt.post_comments c join horsegpt.posts op on op.id = c.post_id
                                       where c.author = me.id and op.author = p.author and c.created_at > now() - make_interval(days => w.look_days))
                              or exists (select 1 from horsegpt.post_reactions r join horsegpt.posts op on op.id = r.post_id
                                       where r.user_id = me.id and op.author = p.author and r.created_at > now() - make_interval(days => w.look_days)))::int
           + w.recency * greatest(0, 1 - extract(epoch from now() - p.created_at) / (w.window_h * 3600.0))
           + w.media * (cardinality(p.media) > 0)::int
           + w.new_poster * ((select count(*) from horsegpt.posts op where op.author = p.author) <= w.first_posts)::int
           + w.nearby * (me.state is not null and exists (select 1 from horsegpt.accounts a where a.user_id = p.author and a.residence_state = me.state))::int
           end desc nulls last,
           p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

CREATE OR REPLACE FUNCTION horsegpt.social_post_seen(p_post uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
    and (p.author = (select auth.uid())
         or (p.deleted_at is null and p.status = 'live' and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at))));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.can_see_post(p_post uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
                 and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at));
$function$;
drop function if exists horsegpt.social_scope_ok(text, uuid, uuid, uuid);
drop function if exists horsegpt.social_feed_ok(uuid, uuid, text);
drop policy if exists posts_share_narrow on horsegpt.posts;
drop function if exists horsegpt.post_share_ok(uuid);
drop function if exists horsegpt.post_share_row_ok(uuid, boolean, uuid);
drop function if exists horsegpt.are_friends(uuid, uuid);
drop trigger if exists posts_share_rules on horsegpt.posts;
drop function if exists horsegpt.posts_share_rules();
alter table horsegpt.posts drop constraint if exists posts_share_list_fkey;
update horsegpt.posts set share_list = null where share_list is not null;
drop table if exists horsegpt.list_members;
drop table if exists horsegpt.member_lists;
drop table if exists horsegpt.friendships;
drop function if exists horsegpt.friendship_rules();
delete from horsegpt.feature_flags where key = 'social_friends';
commit;
