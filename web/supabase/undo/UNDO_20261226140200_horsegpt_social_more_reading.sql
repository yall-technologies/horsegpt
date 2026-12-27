-- Undo of 20261226140200_horsegpt_social_more_reading.sql. Put the older web version back first. Undo 20261226140300 first. A members-only post and one without a name stay with their writers only.
-- Closed to everybody first, so nothing meant for paying members, or written without a name, opens to a whole group when the older rules are back.
update horsegpt.posts p set circle = 'only_me', circle_ref = null, group_id = null, audience = 'only_me' from horsegpt.post_extras x where x.post_id = p.id and (x.members_only or x.anonymous);
update horsegpt.groups g set join_rule = 'invite' where g.members_only;
delete from horsegpt.group_members m using horsegpt.groups g where g.id = m.group_id and g.members_only and m.role = 'member' and m.status = 'active' and not horsegpt.pays_member(g.owner_id, m.user_id);
drop trigger if exists group_members_pay on horsegpt.group_members;
CREATE OR REPLACE FUNCTION horsegpt.comment_cards(p_post uuid, p_sort text DEFAULT 'oldest'::text, p_limit integer DEFAULT 50)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select (select auth.uid()) as uid),
  seen as (
    select c.*, b.author_name, b.mine, b.hidden_reason, (select count(*)::int from horsegpt.comment_likes l where l.comment_id = c.id) as likes
      from horsegpt.social_comments(p_post, null) b join horsegpt.post_comments c on c.id = b.id),
  top as (
    select s.id, row_number() over (order by s.pinned_at desc nulls last, case when p_sort = 'top' then s.likes end desc nulls last, case when p_sort = 'newest' then s.created_at end desc nulls last, s.created_at) as nth
      from seen s where s.parent_id is null)
  select jsonb_build_object('id', c.id, 'parent_id', c.parent_id, 'author', c.author, 'author_name', c.author_name, 'body', c.body, 'created_at', c.created_at,
           'mine', c.mine, 'hidden', c.hidden_at is not null, 'hidden_reason', c.hidden_reason,
           'photo', c.photo, 'pinned', c.pinned_at is not null, 'edited', c.edited_at is not null, 'tucked', c.tucked_at is not null and (c.author = me.uid or p.author = me.uid),
           'likes', c.likes, 'i_like', exists (select 1 from horsegpt.comment_likes l where l.comment_id = c.id and l.user_id = me.uid),
           'poster', c.author = p.author and p.as_profile is null, 'poster_likes', exists (select 1 from horsegpt.comment_likes l where l.comment_id = c.id and l.user_id = p.author))
    from seen c join top t on t.id = coalesce(c.parent_id, c.id) join horsegpt.posts p on p.id = p_post cross join me
   where t.nth <= greatest(1, least(coalesce(p_limit, 50), 500))
   order by t.nth, c.parent_id is not null, c.created_at;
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
       and not exists (select 1 from horsegpt.mutes m where m.muter = me.uid and ((m.target_kind = 'member' and p.as_profile is null and m.target_id = p.author) or (m.target_kind = 'profile' and m.target_id = p.as_profile)))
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

CREATE OR REPLACE FUNCTION horsegpt.group_role(p_group uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.role from horsegpt.group_members m
  where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'active' and horsegpt.is_member();
$function$;

CREATE OR REPLACE FUNCTION horsegpt.guardian_teen_activity(p_teen uuid, p_limit integer DEFAULT 100)
 RETURNS TABLE(kind text, at timestamp with time zone, ref uuid, detail text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    -- The newest of each kind, so a busy group never pushes who the teen follows off the page.
    select y.kind, y.at, y.ref, y.detail from (
     select x.*, row_number() over (partition by x.kind order by x.at desc) as nth from (
      select 'follows'::text as kind, f.created_at as at, f.target_id as ref,
             f.target_kind || ': ' || coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a
                                                where f.target_kind = 'member' and a.user_id = f.target_id),
                                               (select p.name from horsegpt.profiles p where p.id = f.target_id), '') as detail
        from horsegpt.follows f where f.follower = p_teen
      union all
      select 'followed_by', f.created_at, f.follower,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = f.follower), '')
        from horsegpt.follows f where f.target_kind = 'member' and f.target_id = p_teen
      union all
      select 'post', p.created_at, p.id, case when p.kind = 'story' then 'Story: ' else '' end || case when p.state in ('draft', 'scheduled', 'archived', 'deleted') then '(' || p.state || ') ' else '' end
             || left(coalesce(p.body, 'Photo or video'), 500) from horsegpt.posts p where p.author = p_teen
      union all
      select 'comment', c.created_at, c.post_id, left(c.body, 500) from horsegpt.post_comments c where c.author = p_teen
      union all
      select 'comment_received', c.created_at, c.post_id, left(horsegpt.safe_name(c.author) || ': ' || c.body, 500)
        from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.author = p_teen and c.author <> p_teen and c.hidden_at is null
      union all
      select 'group_message', g.created_at, g.group_id, left(coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g where g.sender_link = v_t
      union all
      select 'group_message_received', g.created_at, g.group_id,
             left(horsegpt.safe_name(horsegpt.user_of_link(g.sender_link)) || ': ' || coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g
        join horsegpt.group_members gm on gm.group_id = g.group_id and gm.user_id = p_teen and gm.status = 'active'
       where g.sender_link <> v_t and g.hidden_at is null
      union all
      select case when p.author = p_teen then 'group_message' else 'group_message_received' end, p.created_at, p.group_id,
             left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, ''), 500)
        from horsegpt.group_posts p
        join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.hidden_at is null
      union all
      select 'group_message_received', p.created_at, p.group_id, left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, 'Photo or video'), 500)
        from horsegpt.posts p join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.state = 'live' and p.hidden_at is null and p.author <> p_teen
      union all
      select case when m.sender_id = p_teen then 'group_message' else 'group_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(m.sender_id) || ': ' || m.body, 500)
        from horsegpt.barn_messages m
       where m.to_user_id is null and (m.sender_id = p_teen or horsegpt._barn_access(p_teen, m.barn_id, 'team'))
      union all
      select 'direct_message', d.created_at, d.thread_id, left(coalesce(d.body, ''), 500)
        from horsegpt_lockbox.dm_messages d where d.sender_link = v_t
      union all
      select case when b.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, b.created_at, b.thread_id,
             left(horsegpt.safe_name(case when t.member_a = p_teen then t.member_b else t.member_a end) || ': ' || b.body, 500)
        from horsegpt.barnline_messages b join horsegpt.barnline_threads t on t.id = b.thread_id
       where p_teen in (t.member_a, t.member_b)
      union all
      select case when m.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(case when m.sender_id = p_teen then m.to_user_id else m.sender_id end) || ': ' || m.body, 500)
        from horsegpt.barn_messages m where m.to_user_id is not null and p_teen in (m.sender_id, m.to_user_id)
      union all
      select case when p_teen = r.asker_id then 'money_request' else 'money_request_received' end, r.created_at, r.id,
             left(horsegpt.safe_name(case when p_teen = r.asker_id then r.payer_id else r.asker_id end) || ': ' || horsegpt.cash_dollars(r.amount_cents) || coalesce(', ' || r.note, ''), 500)
        from horsegpt.cash_requests r where p_teen in (r.asker_id, r.payer_id)
      union all
      select case when p_teen = c.from_owner_id then 'money_sent' else 'money_received' end, c.finished_at, c.id,
             left(horsegpt.safe_name(case when p_teen = c.from_owner_id then c.to_owner_id else c.from_owner_id end) || ': ' || horsegpt.cash_dollars(c.amount_cents) || coalesce(', ' || c.note, ''), 500)
        from horsegpt.cash_transfers c where p_teen in (c.from_owner_id, c.to_owner_id) and c.accepted_at is not null and c.status = 'released'
     ) x) y where y.nth <= v_n order by y.at desc;
end $function$;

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

CREATE OR REPLACE FUNCTION horsegpt.my_data_export()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.post_saves s where s.user_id = v_me), '[]'),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'people', (select jsonb_agg(horsegpt.display_name(lp.user_id)) from horsegpt.social_list_people lp where lp.list_id = l.id))) from horsegpt.social_lists l where l.owner_id = v_me), '[]'),
    'feed_choices', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from horsegpt.feed_choices c where c.user_id = v_me), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_votes v where v.user_id = v_me), '[]'),
    'posts_seen', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_views v where v.user_id = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'))
  -- What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner wrote on its tag, cards and alerts or was sent about it.
  || jsonb_build_object(
    'money_requests', coalesce((select jsonb_agg(to_jsonb(q) - 'idempotency_key' || jsonb_build_object('asked_by', horsegpt.display_name(q.asker_id), 'asked', horsegpt.display_name(q.payer_id))) from horsegpt.cash_requests q where v_me in (q.asker_id, q.payer_id)), '[]'),
    'bills_split', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.cash_splits x where x.owner_id = v_me), '[]'),
    'money_sent_and_received', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', horsegpt.display_name(c.from_owner_id), 'to', horsegpt.display_name(c.to_owner_id), 'kind', c.kind, 'amount_cents', c.amount_cents, 'note', c.note, 'status', c.status, 'at', c.created_at)) from horsegpt.cash_transfers c where v_me in (c.from_owner_id, c.to_owner_id)), '[]'),
    'horse_milestones', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_milestones x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_life', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_life x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_tags', coalesce((select jsonb_agg(case when horsegpt.horse_held_by(x.animal_id, x.saved_by, 3) then to_jsonb(x) else to_jsonb(x) - array['note', 'contact_ids', 'vet_ids', 'picks_hidden', 'saved_by'] end) from horsegpt.horse_tags x where exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_tag_notes', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.horse_tag_notes x where x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_alerts', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_alerts x where (x.created_by = v_me or (horsegpt.horse_alert_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_heights', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_heights x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_id_photos', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_id_photos x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('horses', (select jsonb_agg(i.animal_id) from horsegpt.horse_list_items i where i.list_id = x.id))) from horsegpt.horse_lists x where x.user_id = v_me), '[]'),
    'horse_cards', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_cards x where (x.created_by = v_me or (horsegpt.horse_card_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_page_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_views x where (exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_people_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'saved_by') from horsegpt_lockbox.horse_person_contacts x where x.saved_by = v_me), '[]'),
    'horse_dna_tests', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_dna_tests x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'answered_by') from horsegpt.horse_record_answers x where x.answered_by = v_me), '[]'),
    'horse_result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'tied_by') from horsegpt.horse_result_videos x where x.tied_by = v_me), '[]'),
    'horse_video_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_video_links x where (x.added_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_quiet_reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'stopped_by') from horsegpt.horse_quiet_events x where x.stopped_by = v_me), '[]'),
    'horse_merges', coalesce((select jsonb_agg(to_jsonb(x) - 'merged_by') from horsegpt.horse_merges x where x.merged_by = v_me), '[]'),
    'result_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_marks x where x.user_id = v_me), '[]'),
    'result_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_votes x where x.user_id = v_me), '[]'),
    'result_favorites', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_favorites x where x.user_id = v_me), '[]'),
    'result_follows', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'seen_keys' - 'told_keys') from horsegpt.result_follows x where x.user_id = v_me), '[]'),
    'result_guesses', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_guesses x where x.user_id = v_me), '[]'),
    'result_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.result_challenges x where x.owner_id = v_me), '[]'),
    'result_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_challenge_entries x where x.user_id = v_me), '[]'),
    'result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_videos x where x.user_id = v_me), '[]'),
    'contact_shared_with', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.follow_contacts x where x.user_id = v_me), '[]'),
    'feed_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_prefs x where x.user_id = v_me), '[]'),
    'comment_likes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.comment_likes x where x.user_id = v_me), '[]'),
    'post_edits', coalesce((select jsonb_agg(to_jsonb(e)) from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where p.author = v_me), '[]'),
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'));
end $function$;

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

CREATE OR REPLACE FUNCTION horsegpt.post_author(p_post uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.author from horsegpt.posts p where p.id = p_post and (p.as_profile is null or p.author = (select auth.uid()) or horsegpt.is_admin() or horsegpt.speaks_for_page(p.as_profile));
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
      'i_follow', case when p.as_profile is null then horsegpt.follows_member(me.id, p.author) else exists (select 1 from horsegpt.follows f where f.follower = me.id and f.target_kind = 'profile' and f.target_id = p.as_profile) end,
      'friends', p.as_profile is null and horsegpt.are_friends(me.id, p.author))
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

CREATE OR REPLACE FUNCTION horsegpt.post_edit_open(p_edit uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where e.id = p_edit and (p.author = (select auth.uid())
    or (horsegpt.post_open(p) and horsegpt.post_open(jsonb_populate_record(p, jsonb_build_object('circle', e.circle, 'circle_ref', e.circle_ref, 'group_id', e.group_id))))));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.post_file_free(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select not exists (select 1 from horsegpt.posts p join horsegpt.groups g on g.id = p.group_id where p_name = any (p.media) and p.state in ('live', 'waiting') and g.approve_posts);
$function$;

CREATE OR REPLACE FUNCTION horsegpt.post_home(p_post uuid, p_page uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce('page/' || p_page::text, (select auth.uid())::text);
$function$;

CREATE OR REPLACE FUNCTION horsegpt.post_media_ok(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p_name = any (p.media) and horsegpt.post_open(p))
      or exists (select 1 from horsegpt.post_comments c where c.photo = p_name and horsegpt.can_see_post(c.post_id) and horsegpt.comment_open(c));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.post_next(p horsegpt.posts)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when not horsegpt.account_active(p.author) then 'draft'
    when p.as_profile is not null and not horsegpt.page_voice(p.as_profile, p.author) then 'draft'
    when coalesce(p.circle, p.audience) = 'team' and not exists (select 1 from horsegpt.profiles pr where pr.id = coalesce(p.circle_ref, p.team_profile_id) and pr.owner_id = p.author)
      and not exists (select 1 from horsegpt.org_members m where m.profile_id = coalesce(p.circle_ref, p.team_profile_id) and m.user_id = p.author and m.status = 'active') then 'draft'
    when p.group_id is null then 'live'
    when not exists (select 1 from horsegpt.group_members m where m.group_id = p.group_id and m.user_id = p.author and m.status = 'active') then 'draft'
    when horsegpt.pair_chat_rule(array(select m.user_id from horsegpt.group_members m where m.group_id = p.group_id and m.status = 'active')) <> 'ok' then 'draft'
    when horsegpt.group_link_stop(p.group_id, p.author, p.body, p.place, p.alts, p.poll_options) then 'draft'
    when (select g.approve_posts from horsegpt.groups g where g.id = p.group_id)
      and not exists (select 1 from horsegpt.group_members m where m.group_id = p.group_id and m.user_id = p.author and m.status = 'active' and m.role in ('owner', 'admin')) then 'waiting'
    else 'live' end;
$function$;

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
  update horsegpt.posts x set state = p_state, state_at = now(), state_before = case when p_state not in ('archived', 'deleted') then null when x.state = p_state then x.state_before else x.state end,
         audience = case when v_plain then v_aud else 'only_me' end, team_profile_id = case when v_plain and v_aud = 'team' then v_ref end,
         circle = case when v_plain then null else v_aud end, circle_ref = case when v_plain then null else v_ref end
   where x.id = p_post;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.post_tell(p horsegpt.posts, p_user uuid, p_category text, p_kind text, p_title text, p_body text, p_link text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p.as_profile is not null and (p_user = p.author or exists (select 1 from horsegpt.blocks b where (b.blocker, b.blocked) in ((p_user, p.author), (p.author, p_user)))) then return; end if;
  perform horsegpt.notify(p_user, p_category, p_kind, p_title, p_body, coalesce(p_link, '/posts/' || p.id), case when p.as_profile is null then p.author end, 'post', p.id);
end $function$;

drop function if exists horsegpt.set_part(uuid);
drop function if exists horsegpt.set_open(uuid);
drop function if exists horsegpt.set_cards(text, uuid, uuid);
drop function if exists horsegpt.post_pays(horsegpt.posts, uuid);
drop function if exists horsegpt.post_nameless(uuid);
drop function if exists horsegpt.post_more(uuid);
drop function if exists horsegpt.post_by(horsegpt.posts);
drop function if exists horsegpt.pays_member(uuid, uuid);
drop function if exists horsegpt.note_shows(horsegpt.post_notes);
drop function if exists horsegpt.note_ok(horsegpt.posts);
drop function if exists horsegpt.note_cards(uuid);
drop function if exists horsegpt.near_now(double precision, double precision);
drop function if exists horsegpt.my_time();
drop function if exists horsegpt.my_places();
drop function if exists horsegpt.my_friend_asks();
drop function if exists horsegpt.membership_card(uuid);
drop function if exists horsegpt.map_spots(double precision, double precision, double precision, double precision);
drop function if exists horsegpt.live_state(horsegpt.post_lives);
drop function if exists horsegpt.link_list(uuid, uuid);
drop function if exists horsegpt.life_moments();
drop function if exists horsegpt.guardian_feed_activity(uuid, integer);
drop function if exists horsegpt.group_members_pay();
