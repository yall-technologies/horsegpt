-- Undo of 20261225130700_horsegpt_social_more_reading.sql. Put the older web version back first. Undo 20261225130800 first. A members-only post and one without a name stay with their writers only.
-- Closed to everybody first, so nothing meant for paying members, or written without a name, opens to a whole group when the older rules are back.
update horsegpt.posts p set circle = 'only_me', circle_ref = null, group_id = null, audience = 'only_me' from horsegpt.post_extras x where x.post_id = p.id and (x.members_only or x.anonymous);
update horsegpt.groups g set join_rule = 'invite' where g.members_only;
delete from horsegpt.group_members m using horsegpt.groups g where g.id = m.group_id and g.members_only and m.role = 'member' and m.status = 'active' and not horsegpt.pays_member(g.owner_id, m.user_id);
drop trigger if exists group_members_pay on horsegpt.group_members;
CREATE OR REPLACE FUNCTION horsegpt.post_open(p horsegpt.posts)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.author = (select auth.uid())
      or (horsegpt.is_member()
          and (p.state = 'live' or (p.state = 'waiting' and horsegpt.group_admin(p.group_id)))
          and (p.kind = 'post' or p.expires_at > now() or p.highlight is not null)
          and (p.as_profile is null or horsegpt.social_page_visible(p.as_profile) or horsegpt.is_admin())
          and case when p.circle is null then horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at)
                else (horsegpt.is_admin() and p.state = 'live')
                  or (p.hidden_at is null and horsegpt.account_active(p.author) and not horsegpt.blocked_either(p.author)
                      and case p.circle
                            when 'everyone' then true
                            when 'followers' then case when p.as_profile is null then horsegpt.follows_member((select auth.uid()), p.author)
                              else exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'profile' and f.target_id = p.as_profile) end
                            when 'friends' then horsegpt.are_friends((select auth.uid()), p.author)
                            when 'list' then exists (select 1 from horsegpt.social_lists l join horsegpt.social_list_people lp on lp.list_id = l.id
                              where l.id = p.circle_ref and l.owner_id = p.author and lp.user_id = (select auth.uid()))
                            when 'team' then horsegpt.is_team_member(p.circle_ref)
                            when 'group' then horsegpt.in_group(p.group_id) and horsegpt.group_shows(p.group_id, p.author)
                            else false end) end);
$function$;

CREATE OR REPLACE FUNCTION horsegpt.post_cards(p_ids uuid[])
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
      'id', p.id, 'author', case when s.shown then p.author else p.as_profile end,
      'author_name', coalesce(pg.name, case when p.group_id is null then horsegpt.display_name(p.author) else horsegpt.safe_name(p.author) end, 'Member'), 'mine', p.author = me.id, 'body', p.body, 'media', to_jsonb(p.media),
      'audience', coalesce(p.circle, p.audience), 'team_profile_id', coalesce(p.team_profile_id, case when p.circle = 'team' then p.circle_ref end),
      'team_name', (select tp.name from horsegpt.profiles tp where tp.id = coalesce(p.team_profile_id, case when p.circle = 'team' then p.circle_ref end) and horsegpt.social_page_visible(tp.id)),
      'share_kind', p.share_kind, 'share_ref', p.share_ref, 'share_snapshot', p.share_snapshot, 'created_at', p.created_at,
      'comments', (select count(*)::int from horsegpt.post_comments c where c.post_id = p.id and horsegpt.comment_open(c)),
      'reactions', case when p.hide_counts and p.author <> me.id then '{}'::jsonb else coalesce((select jsonb_object_agg(x.kind, x.n) from (
        select r.kind, count(*)::int n from horsegpt.post_reactions r where r.post_id = p.id and not horsegpt.blocked_by_me(r.user_id) group by r.kind) x), '{}'::jsonb) end,
      'my_reaction', (select r.kind from horsegpt.post_reactions r where r.post_id = p.id and r.user_id = me.id),
      'tags', coalesce((select jsonb_agg(t.tag order by t.ord) from (
        select 1 as ord, jsonb_build_object('kind', 'animal', 'id', an.id, 'name', case when an.barn_name is not null and an.barn_name <> an.name then an.name || ' (' || an.barn_name || ')' else an.name end) as tag
          from horsegpt.post_tags pt join horsegpt.animals an on an.id = pt.tag_id where pt.post_id = p.id and pt.tag_kind = 'animal' and horsegpt.social_animal_visible(an.id)
        union all
        select 2, jsonb_build_object('kind', 'profile', 'id', pr.id, 'name', pr.name, 'slug', pr.slug)
          from horsegpt.post_tags pt join horsegpt.profiles pr on pr.id = pt.tag_id where pt.post_id = p.id and pt.tag_kind = 'profile' and horsegpt.social_page_visible(pr.id)
        union all
        select 3, jsonb_build_object('kind', 'member', 'id', pt.tag_id, 'name', horsegpt.display_name(pt.tag_id), 'member_no', horsegpt.member_no_of(pt.tag_id))
          from horsegpt.post_tags pt where pt.post_id = p.id and pt.tag_kind = 'member' and horsegpt.account_active(pt.tag_id) and not horsegpt.blocked_either(pt.tag_id)
           and (not horsegpt.is_minor_account(pt.tag_id) or horsegpt.is_connected(me.id, pt.tag_id))
        union all
        select 4, jsonb_build_object('kind', 'event', 'id', e.id, 'name', e.name, 'slug', e.slug)
          from horsegpt.post_tags pt join horsegpt.events e on e.id = pt.tag_id where pt.post_id = p.id and pt.tag_kind = 'event' and horsegpt.can_view_event(e.id)) t), '[]'::jsonb),
      'hidden', p.hidden_at is not null, 'hidden_reason', case when p.hidden_at is not null then horsegpt.social_hidden_reason('post', p.id, p.author) end)
    || jsonb_build_object(
      'kind', p.kind, 'state', p.state, 'publish_at', p.publish_at, 'expires_at', p.expires_at, 'highlight', p.highlight, 'pinned', p.pinned_at is not null, 'edited_at', p.edited_at,
      'place', p.place, 'alts', to_jsonb(p.alts), 'topics', to_jsonb(p.topics), 'who_comments', p.who_comments, 'can_comment', horsegpt.may_comment(p.id), 'hide_counts', p.hide_counts,
      'circle_ref', case when p.author = me.id then p.circle_ref end,
      'page', case when pg.id is not null then jsonb_build_object('id', pg.id, 'name', pg.name, 'slug', pg.slug) end,
      'group', case when g.id is not null then jsonb_build_object('id', g.id, 'name', g.name, 'slug', g.slug, 'admin', horsegpt.group_admin(g.id)) end,
      'poll', horsegpt.poll_card(p),
      'quote', case when p.quote_of is null then null when q.id is null then jsonb_build_object('gone', true) else jsonb_build_object('id', q.id, 'body', left(q.body, 400), 'created_at', q.created_at,
        'author_name', coalesce((select qp.name from horsegpt.profiles qp where qp.id = q.as_profile), horsegpt.display_name(q.author), 'Member'), 'media', to_jsonb(q.media)) end,
      'saved', (select sv.folder from horsegpt.post_saves sv where sv.post_id = p.id and sv.user_id = me.id),
      'reposts', case when p.hide_counts and p.author <> me.id then 0 else (select count(*)::int from horsegpt.posts rp where rp.quote_of = p.id and rp.state = 'live' and horsegpt.account_active(rp.author)) end,
      'can_share', coalesce(p.circle, p.audience) = 'everyone' and p.kind = 'post',
      'views', case when p.author = me.id then (select count(*)::int from horsegpt.post_views v where v.post_id = p.id and v.user_id <> me.id) end,
      'seen', exists (select 1 from horsegpt.post_views v where v.post_id = p.id and v.user_id = me.id),
      'i_follow', horsegpt.follows_member(me.id, p.author), 'friends', horsegpt.are_friends(me.id, p.author))
  from unnest(p_ids) with ordinality x(id, n)
  join horsegpt.posts p on p.id = x.id
  cross join (select (select auth.uid()) as id) me
  cross join lateral (select p.as_profile is null or p.author = me.id or horsegpt.is_admin() as shown) s
  left join horsegpt.profiles pg on pg.id = p.as_profile
  left join horsegpt.groups g on g.id = p.group_id
  left join horsegpt.posts q on q.id = p.quote_of and q.state = 'live' and horsegpt.post_open(q)
  where horsegpt.is_member() and horsegpt.post_open(p)
  order by x.n;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.feed_ids(p_tab text, p_key text DEFAULT NULL::text, p_ref uuid DEFAULT NULL::uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_skip integer DEFAULT 0, p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, why text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
  with me as materialized (select (select auth.uid()) as uid),
  lim as materialized (select greatest(1, least(coalesce(p_limit, 20), 100)) as n, greatest(0, least(coalesce(p_skip, 0), 5000)) as skip, horsegpt.setting_int('feed_look_back_days', 30) as days),
  -- Posts the member's own choices leave out of every list they didn't open on purpose.
  pick as (
    select p.*, p as whole, coalesce(p.circle, p.audience) as aud from horsegpt.posts p, me
     where p.kind = 'post' and p.state = 'live' and (p.hidden_at is null or p.author = me.uid)
       and horsegpt.test_row_visible(p.author)
       and not exists (select 1 from horsegpt.mutes m where m.muter = me.uid and ((m.target_kind = 'member' and m.target_id = p.author) or (m.target_kind = 'profile' and m.target_id = p.as_profile)))
       and not exists (select 1 from horsegpt.post_tags t join horsegpt.mutes m on m.muter = me.uid and m.target_kind = 'profile' and m.target_id = t.tag_id where t.post_id = p.id and t.tag_kind = 'profile')
       and not exists (select 1 from horsegpt.feed_choices x where x.user_id = me.uid and x.choice in ('not_for_me', 'snooze', 'hide') and (x.until is null or x.until > now())
             and x.target = case x.target_kind when 'post' then p.id::text when 'member' then case when p.as_profile is null then p.author::text end when 'profile' then p.as_profile::text end)
  ),
  dated as (
    select p.id, p.created_at as at,
           case when p_tab <> 'following' or p.author = me.uid then null
                when p.group_id is not null then 'In ' || (select g.name from horsegpt.groups g where g.id = p.group_id)
                when p.as_profile is not null then 'You follow ' || (select pr.name from horsegpt.profiles pr where pr.id = p.as_profile)
                when horsegpt.follows_member(me.uid, p.author) then 'You follow ' || coalesce(horsegpt.display_name(p.author), 'this member')
                when p.aud = 'team' then 'Your farm team'
                else coalesce((select 'You follow ' || pr.name from horsegpt.post_tags pt join horsegpt.follows f on f.follower = me.uid and f.target_kind = pt.tag_kind and f.target_id = pt.tag_id
                       join horsegpt.profiles pr on pr.id = pt.tag_id where pt.post_id = p.id and pt.tag_kind = 'profile' limit 1),
                     (select 'You follow #' || x.target from horsegpt.feed_choices x where x.user_id = me.uid and x.choice = 'follow_topic' and x.target = any (p.topics) limit 1)) end as why
      from pick p, me
     where p_tab in ('everyone', 'following', 'friends', 'favorites', 'near', 'topic', 'search', 'videos')
       and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
       and case p_tab
         when 'everyone' then p.group_id is null
         when 'following' then p.author = me.uid
           or (p.as_profile is null and p.group_id is null and exists (select 1 from horsegpt.follows f where f.follower = me.uid and f.target_kind = 'member' and f.target_id = p.author))
           or exists (select 1 from horsegpt.follows f where f.follower = me.uid and f.target_kind = 'profile' and f.target_id = p.as_profile)
           or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f on f.follower = me.uid and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                      where t.post_id = p.id and t.tag_kind in ('profile', 'animal', 'event'))
           or (p.share_kind = 'event' and p.group_id is null and exists (select 1 from horsegpt.follows f where f.follower = me.uid and f.target_kind = 'event' and f.target_id = p.share_ref))
           or exists (select 1 from horsegpt.feed_choices x where x.user_id = me.uid and x.choice = 'follow_topic' and x.target = any (p.topics))
           or (p.aud = 'team' and horsegpt.is_team_member(coalesce(p.team_profile_id, p.circle_ref)))
           or (p.group_id is not null and horsegpt.in_group(p.group_id))
         when 'friends' then p.as_profile is null and p.group_id is null and horsegpt.are_friends(me.uid, p.author)
         when 'favorites' then p.group_id is null and exists (select 1 from horsegpt.feed_choices x where x.user_id = me.uid and x.choice = 'favorite'
                      and x.target_kind = case when p.as_profile is null then 'member' else 'profile' end and x.target = coalesce(p.as_profile, p.author)::text)
         when 'near' then p.aud = 'everyone' and exists (select 1 from horsegpt.accounts a join horsegpt.accounts mine on mine.user_id = me.uid
                      where a.user_id = p.author and a.residence_state = mine.residence_state and (p.as_profile is null))
                      or p.aud = 'everyone' and exists (select 1 from horsegpt.profiles pr join horsegpt.accounts mine on mine.user_id = me.uid where pr.id = p.as_profile and pr.state = mine.residence_state)
         when 'topic' then p.topics && string_to_array(p_key, ',')
         when 'search' then to_tsvector('simple', coalesce(p.body, '')) @@ websearch_to_tsquery('simple', p_key) or p.place ilike '%' || replace(replace(p_key, '%', ''), '_', '') || '%'
         when 'videos' then exists (select 1 from unnest(p.media) m where m ~* '\.(mp4|mov|m4v|webm)$')
         else false end
       and horsegpt.post_open(p.whole)
     order by p.created_at desc limit (select n from lim)),
  -- Lists somebody opened on purpose: one member's, a page's or a group's posts, what I saved, and my own shelves.
  opened as (
    select p.id, p.pinned_at, case p_tab when 'saved' then sv.saved_at when 'archive' then p.state_at when 'deleted' then p.state_at when 'scheduled' then p.publish_at else p.created_at end as at, null::text as why
      from horsegpt.posts p cross join me left join horsegpt.post_saves sv on p_tab = 'saved' and sv.post_id = p.id and sv.user_id = me.uid
     where p_tab in ('author', 'page', 'about', 'group', 'waiting', 'saved', 'drafts', 'scheduled', 'archive', 'deleted', 'memories', 'pinned', 'mystories')
       and case p_tab
         when 'author' then p.author = p_ref and p.kind = 'post' and p.state = 'live' and p.group_id is null and (p.as_profile is null) and (p.hidden_at is null or p.author = me.uid)
         when 'page' then p.kind = 'post' and p.state = 'live' and p.hidden_at is null and (p.as_profile = p_ref
                      or p.group_id is null and p.id = any (array(select t.post_id from horsegpt.post_tags t where t.tag_kind = 'profile' and t.tag_id = p_ref)))
         when 'about' then p.kind = 'post' and p.state = 'live' and p.hidden_at is null and p.group_id is null
                      and p.id = any (array(select t.post_id from horsegpt.post_tags t where t.tag_kind in ('animal', 'event', 'profile') and t.tag_id = p_ref
                                        union all select o.id from horsegpt.posts o where o.share_kind = 'event' and o.share_ref = p_ref))
         when 'group' then p.group_id = p_ref and p.state = 'live' and (p.hidden_at is null or p.author = me.uid)
         when 'waiting' then p.group_id = p_ref and p.state = 'waiting' and (horsegpt.group_admin(p_ref) or p.author = me.uid)
         when 'saved' then sv.id is not null and p.state = 'live' and (p_key is null or sv.folder = p_key)
         when 'drafts' then p.author = me.uid and p.state = 'draft'
         when 'scheduled' then p.author = me.uid and p.state = 'scheduled'
         when 'archive' then p.author = me.uid and p.state = 'archived'
         when 'deleted' then p.author = me.uid and p.state = 'deleted'
         when 'mystories' then p.author = me.uid and p.kind = 'story' and p.state = 'live'
         when 'memories' then p.author = me.uid and p.state = 'live' and p.created_at < date_trunc('day', now()) - interval '1 day' * 300
                      and to_char(p.created_at, 'MMDD') = to_char(now(), 'MMDD')
         else false end
       and horsegpt.post_open(p)),
  shelf as (
    select o.id, o.why, row_number() over (order by case when p_tab in ('author', 'page', 'group') then o.pinned_at end desc nulls last, o.at desc) as nth
      from opened o where p_before is null or (o.at < p_before and (o.pinned_at is null or p_tab not in ('author', 'page', 'group')))),
  newest as materialized (
    select p.* from pick p, me, lim where p_tab in ('foryou', 'explore') and p.created_at > now() - interval '1 day' * lim.days and p.group_id is null and p.author <> me.uid
       and (p_tab = 'foryou' or p.aud = 'everyone') and horsegpt.post_open(p.whole) order by p.created_at desc limit horsegpt.setting_int('feed_look_at', 400)),
  points as (
    select p.id, p.created_at, f.friend, f.follow, f.topic, f.fresh, f.seen,
           1 + case when f.friend then horsegpt.setting_int('feed_weight_friend', 30) else 0 end + case when f.follow then horsegpt.setting_int('feed_weight_follow', 20) else 0 end
           + f.topic * horsegpt.setting_int('feed_weight_topic', 15) + case when f.fresh then horsegpt.setting_int('feed_weight_new', 10) else 0 end
           + (select count(*) from horsegpt.post_reactions r where r.post_id = p.id) * horsegpt.setting_int('feed_weight_reaction', 1)
           + (select count(*) from horsegpt.post_comments c where c.post_id = p.id and c.hidden_at is null) * horsegpt.setting_int('feed_weight_comment', 3)
           + ((select count(*) from horsegpt.post_saves s where s.post_id = p.id) + (select count(*) from horsegpt.posts q where q.quote_of = p.id)) * horsegpt.setting_int('feed_weight_save', 4)
           + (select count(*) from horsegpt.post_views v where v.post_id = p.id and v.finished) * horsegpt.setting_int('feed_weight_watched', 2) as base
      from newest p cross join me cross join lateral (
        select horsegpt.are_friends(me.uid, p.author) and p.as_profile is null as friend,
               exists (select 1 from horsegpt.follows w where w.follower = me.uid and w.target_id = coalesce(p.as_profile, p.author)) as follow,
               (select coalesce(sum(case when x.choice = 'less_topic' then -1 else 1 end), 0) from horsegpt.feed_choices x where x.user_id = me.uid
                  and x.choice in ('follow_topic', 'more_topic', 'less_topic') and x.target = any (p.topics) and (x.until is null or x.until > now())) as topic,
               (select count(*) from (select 1 from horsegpt.posts o where o.author = p.author limit horsegpt.setting_int('feed_new_posts', 5) + 1) few) <= horsegpt.setting_int('feed_new_posts', 5) as fresh,
               exists (select 1 from horsegpt.post_views v where v.post_id = p.id and v.user_id = me.uid) as seen) f),
  ranked as (
    select s.id, case when s.friend then 'From a friend' when s.follow then 'You follow them' when s.topic > 0 then 'A tag you like' when s.fresh then 'New here' else 'Popular now' end as why,
           row_number() over (order by s.base * power(0.5, extract(epoch from now() - s.created_at) / 3600 / horsegpt.setting_int('feed_half_life_hours', 24))
             * case when s.seen then (100 - horsegpt.setting_int('feed_seen_cut', 50)) / 100.0 else 1 end desc, s.created_at desc) as nth from points s)
  select z.id, z.why from (
    select p.id, null::text as why, 1::bigint as nth from horsegpt.posts p where p_tab = 'post' and p.id = p_ref
    union all select d.id, d.why, row_number() over (order by d.at desc) from dated d
    union all select s.id, s.why, s.nth - lim.skip from shelf s, lim where s.nth > lim.skip
    union all select r.id, case when p_tab = 'foryou' then r.why end, r.nth - lim.skip from ranked r, lim where r.nth > lim.skip) z, lim
  where horsegpt.is_member() and z.nth <= lim.n order by z.nth;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.post_author(p_post uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.author from horsegpt.posts p where p.id = p_post and (p.as_profile is null or p.author = (select auth.uid()) or horsegpt.is_admin() or horsegpt.speaks_for_page(p.as_profile));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.may_comment(p_post uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p.id = p_post and p.kind = 'post' and p.state = 'live' and horsegpt.post_open(p)
    and (p.author = (select auth.uid()) or case p.who_comments
      when 'everyone' then true
      when 'followers' then case when p.as_profile is null then horsegpt.follows_member((select auth.uid()), p.author)
        else exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'profile' and f.target_id = p.as_profile) end
      when 'friends' then horsegpt.are_friends((select auth.uid()), p.author)
      else false end));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.post_place(p_post uuid, p_state text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p horsegpt.posts%rowtype; v_aud text; v_ref uuid; v_plain boolean;
begin
  select * into p from horsegpt.posts x where x.id = p_post for update;
  v_aud := coalesce(p.circle, p.audience);
  v_ref := coalesce(p.circle_ref, p.team_profile_id);
  v_plain := p_state = 'live' and p.kind = 'post' and p.as_profile is null and v_aud in ('everyone', 'followers', 'team', 'only_me');
  update horsegpt.posts x set state = p_state, state_at = now(),
         audience = case when v_plain then v_aud else 'only_me' end, team_profile_id = case when v_plain and v_aud = 'team' then v_ref end,
         circle = case when v_plain then null else v_aud end, circle_ref = case when v_plain then null else v_ref end
   where x.id = p_post;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.post_announce(p_post uuid, p_tags boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p horsegpt.posts%rowtype; v_name text; v_aud text; g horsegpt.groups%rowtype; r record;
begin
  select * into p from horsegpt.posts x where x.id = p_post;
  if p.id is null or p.state <> 'live' then return; end if;
  v_aud := coalesce(p.circle, p.audience);
  v_name := coalesce((select pr.name from horsegpt.profiles pr where pr.id = p.as_profile), horsegpt.display_name(p.author), 'A member');
  if p.group_id is not null then
    select * into g from horsegpt.groups x where x.id = p.group_id;
    for r in select m.user_id from horsegpt.group_members m where m.group_id = p.group_id and m.status = 'active' and m.user_id <> p.author limit horsegpt.setting_int('social_bell_max', 500) loop
      perform horsegpt.notify(r.user_id, 'comments', 'group_post', 'New post in ' || g.name, null, '/groups/' || g.slug, p.author, 'post', p.id);
    end loop;
  elsif p.kind = 'post' and v_aud in ('everyone', 'followers') then
    for r in select f.follower from horsegpt.follows f where f.alerts and f.follower <> p.author
              and ((p.as_profile is null and f.target_kind = 'member' and f.target_id = p.author) or (f.target_kind = 'profile' and f.target_id = p.as_profile))
              limit horsegpt.setting_int('social_bell_max', 500) loop
      perform horsegpt.notify(r.follower, 'follows', 'new_post', v_name || ' posted', left(p.body, 140), '/posts/' || p.id, p.author, 'post', p.id);
    end loop;
  end if;
  if p.quote_of is not null and v_aud = 'everyone' then
    perform horsegpt.notify((select q.author from horsegpt.posts q where q.id = p.quote_of), 'mentions', 'reposted', v_name || ' shared your post', left(p.body, 140), '/posts/' || p.id, p.author, 'post', p.id);
  end if;
  if p_tags then
    for r in select t.tag_id from horsegpt.post_tags t where t.post_id = p.id and t.tag_kind = 'member' loop
      perform horsegpt.notify(r.tag_id, 'mentions', 'mentioned', 'You were tagged in a post', null, '/posts/' || p.id, p.author, 'post', p.id);
    end loop;
  end if;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.group_badges(p_group uuid)
 RETURNS TABLE(user_id uuid, badge text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.user_id, 'new' from horsegpt.group_members m where horsegpt.in_group(p_group) and m.group_id = p_group and m.status = 'active' and m.role = 'member' and m.joined_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)
  union all
  (select x.who, 'top' from (select p.author as who from horsegpt.posts p where p.group_id = p_group and p.state = 'live' and p.created_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)
      union all select c.author from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.group_id = p_group and c.created_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)) x
    where horsegpt.in_group(p_group) group by 1 having count(*) >= horsegpt.setting_int('group_top_min', 5) order by count(*) desc, 1 limit horsegpt.setting_int('group_top_shown', 3));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.on_social_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p horsegpt.posts%rowtype; v_to uuid;
begin
  select * into p from horsegpt.posts x where x.id = new.post_id;
  if p.id is null or p.state <> 'live' then return null; end if;
  if tg_table_name = 'post_comments' then
    if new.parent_id is not null then select c.author into v_to from horsegpt.post_comments c where c.id = new.parent_id; end if;
    if v_to is not null and v_to <> p.author then
      perform horsegpt.notify(v_to, 'comments', 'new_reply', 'New reply to your comment', left(new.body, 140), '/posts/' || new.post_id, new.author, 'post', new.post_id);
    end if;
    if not exists (select 1 from horsegpt.feed_choices x where x.user_id = p.author and x.choice = 'restrict' and x.target = new.author::text) then
      perform horsegpt.notify(p.author, 'comments', 'new_comment', 'New comment on your post', left(new.body, 140), '/posts/' || new.post_id, new.author, 'post', new.post_id);
    end if;
  elsif tg_table_name = 'post_reactions' then
    if not exists (select 1 from horsegpt.notifications n where n.user_id = p.author and n.kind = 'new_reaction' and n.ref_id = p.id and n.read_at is null) then
      perform horsegpt.notify(p.author, 'reactions', 'new_reaction', case when p.kind = 'story' then 'Someone reacted to your story' else 'Someone reacted to your post' end, null,
        '/posts/' || new.post_id, new.user_id, 'post', new.post_id);
    end if;
  elsif tg_table_name = 'post_tags' and new.tag_kind = 'member' then
    perform horsegpt.notify(new.tag_id, 'mentions', 'mentioned', 'You were tagged in a post', null, '/posts/' || new.post_id, p.author, 'post', new.post_id);
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.post_media_ok(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p_name = any (p.media) and horsegpt.post_open(p))
      or exists (select 1 from horsegpt.post_comments c where c.photo = p_name and horsegpt.can_see_post(c.post_id) and horsegpt.comment_open(c));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.group_role(p_group uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.role from horsegpt.group_members m
  where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'active' and horsegpt.is_member();
$function$;

CREATE OR REPLACE FUNCTION horsegpt.my_groups()
 RETURNS TABLE(id uuid, slug text, name text, kind text, member_count integer, my_role text, my_status text, last_activity timestamp with time zone, unread integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.id, g.slug, g.name, g.kind,
         (select count(*)::int from horsegpt.group_members x where x.group_id = g.id and x.status = 'active'),
         m.role, m.status,
         greatest(g.created_at,
                  (select max(p.created_at) from horsegpt.group_posts p where p.group_id = g.id and p.hidden_at is null),
                  (select max(gm.created_at) from horsegpt_lockbox.group_messages gm where gm.group_id = g.id and gm.hidden_at is null)),
         case when m.status = 'active' then
           (select count(*)::int from horsegpt_lockbox.group_messages gm
             where gm.group_id = g.id and gm.hidden_at is null and gm.sender_link <> horsegpt_lockbox.my_link()
               and gm.created_at > coalesce(m.chat_read_at, m.joined_at, '-infinity'::timestamptz)
               and horsegpt.group_shows(g.id, horsegpt.user_of_link(gm.sender_link))
               and not horsegpt.blocked_either(horsegpt.user_of_link(gm.sender_link))) else 0 end
  from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id
  where m.user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.group_visible(g.id)
  order by (m.status = 'invited') desc, 8 desc nulls last
  limit 200;
$function$;

drop function if exists horsegpt.my_time();
drop function if exists horsegpt.life_moments();
drop function if exists horsegpt.near_now(double precision, double precision);
drop function if exists horsegpt.my_places();
drop function if exists horsegpt.map_spots(double precision, double precision, double precision, double precision);
drop function if exists horsegpt.link_list(uuid, uuid);
drop function if exists horsegpt.note_cards(uuid);
drop function if exists horsegpt.my_friend_asks();
drop function if exists horsegpt.set_cards(text, uuid, uuid);
drop function if exists horsegpt.membership_card(uuid);
drop function if exists horsegpt.post_more(uuid);
drop function if exists horsegpt.note_shows(horsegpt.post_notes);
drop function if exists horsegpt.set_open(uuid);
drop function if exists horsegpt.live_state(horsegpt.post_lives);
drop function if exists horsegpt.group_members_pay();
drop function if exists horsegpt.post_nameless(uuid);
drop function if exists horsegpt.pays_member(uuid, uuid);
