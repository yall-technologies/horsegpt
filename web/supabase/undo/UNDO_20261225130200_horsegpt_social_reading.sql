-- Undo of 20261225130200_horsegpt_social_reading.sql. Put the older web version back first. Undo 20261225130300 and later first. Stories, page and group posts and drafts stay with their writers only.
drop policy if exists post_edits_seen on horsegpt.post_edits;
drop policy if exists post_comments_open on horsegpt.post_comments;
drop policy if exists post_comments_allowed on horsegpt.post_comments;
drop index if exists horsegpt.posts_media_idx;
drop index if exists horsegpt.posts_share_event_idx;
drop index if exists horsegpt.post_comments_photo_idx;
CREATE OR REPLACE FUNCTION horsegpt.post_author(p_post uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.author from horsegpt.posts p where p.id = p_post;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.post_media_ok(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p_name = any (p.media)
                 and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.social_comments(p_post uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, post_id uuid, author uuid, author_name text, author_member_no bigint, body text, created_at timestamp with time zone, mine boolean, hidden boolean, hidden_reason text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.post_id, c.author, coalesce(horsegpt.display_name(c.author), 'Member'), horsegpt.member_no_of(c.author),
         c.body, c.created_at, c.author = (select auth.uid()), c.hidden_at is not null,
         case when c.hidden_at is not null then horsegpt.social_hidden_reason('comment', c.id, c.author) end
  from horsegpt.post_comments c
  where c.post_id = p_post and horsegpt.is_member() and horsegpt.can_see_post(p_post)
    and (c.author = (select auth.uid())
         or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author))
         or horsegpt.is_admin())
  order by c.created_at
  limit greatest(1, least(coalesce(p_limit, 50), 500));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.social_posts(p_scope text, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 20, p_post uuid DEFAULT NULL::uuid, p_author uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, author uuid, author_name text, author_member_no bigint, mine boolean, body text, media text[], audience text, team_profile_id uuid, team_name text, share_kind text, share_ref uuid, share_snapshot jsonb, created_at timestamp with time zone, comments integer, reactions jsonb, my_reaction text, tags jsonb, reason text, hidden boolean, hidden_reason text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select (select auth.uid()) as id)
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
                and (not horsegpt.is_minor_account(pt.tag_id) or horsegpt.is_connected(me.id, pt.tag_id))) t), '[]'::jsonb),
         case when p_scope <> 'following' or p.author = me.id then null
              when horsegpt.follows_member(me.id, p.author) then 'You follow ' || coalesce(horsegpt.display_name(p.author), 'this member')
              when p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id) then 'Your farm team'
              else (select 'You follow ' || pr.name from horsegpt.post_tags pt
                      join horsegpt.follows f on f.follower = me.id and f.target_kind = pt.tag_kind and f.target_id = pt.tag_id
                      join horsegpt.profiles pr on pr.id = pt.tag_id
                    where pt.post_id = p.id and pt.tag_kind = 'profile' limit 1) end,
         p.hidden_at is not null,
         case when p.hidden_at is not null then horsegpt.social_hidden_reason('post', p.id, p.author) end
  from horsegpt.posts p, me
  where horsegpt.is_member()
    and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at)
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
    and case p_scope
      when 'post' then p.id = p_post
      when 'author' then p.author = p_author and (p.hidden_at is null or p.author = me.id)
      when 'everyone' then (p.hidden_at is null or p.author = me.id)
      when 'following' then (p.hidden_at is null or p.author = me.id)
           and (p.author = me.id
                or exists (select 1 from horsegpt.follows f where f.follower = me.id
                           and f.target_kind = 'member' and f.target_id = p.author)
                or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f
                             on f.follower = me.id and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                           where t.post_id = p.id and t.tag_kind in ('profile', 'animal'))
                or (p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id)))
      else false end
    and (p_scope in ('post', 'author')
         or (not exists (select 1 from horsegpt.mutes m where m.muter = me.id and m.target_kind = 'member' and m.target_id = p.author)
             and not exists (select 1 from horsegpt.post_tags t join horsegpt.mutes m
                               on m.muter = me.id and m.target_kind = 'profile' and m.target_id = t.tag_id
                             where t.post_id = p.id and t.tag_kind = 'profile')))
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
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

drop function if exists horsegpt.story_viewers(uuid);
drop function if exists horsegpt.story_highlights(uuid);
drop function if exists horsegpt.story_tray();
drop function if exists horsegpt.comment_cards(uuid, text, integer);
drop function if exists horsegpt.social_feed(text, text, uuid, timestamp with time zone, integer, integer);
drop function if exists horsegpt.are_friends(uuid, uuid);
drop function if exists horsegpt.my_watch_history(timestamp with time zone, integer);
drop function if exists horsegpt.topics_trending();
drop function if exists horsegpt.story_cards(uuid, text);
drop function if exists horsegpt.speaks_for_page(uuid);
drop function if exists horsegpt.page_voice(uuid, uuid);
drop function if exists horsegpt.may_comment(uuid);
drop function if exists horsegpt.comment_open(horsegpt.post_comments);
drop function if exists horsegpt.feed_ids(text, text, uuid, timestamp with time zone, integer, integer);
drop function if exists horsegpt.post_cards(uuid[]);
drop function if exists horsegpt.poll_card(horsegpt.posts);
drop function if exists horsegpt.post_edit_open(uuid);
drop function if exists horsegpt.post_open(horsegpt.posts);
