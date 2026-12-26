-- Who can see a post, a comment and a story, and the lists the feed is made of. Every list goes through post_open; no screen decides on its own.
-- Undo: supabase/undo/UNDO_20261225130200_horsegpt_social_reading.sql

-- Friends are two members who follow each other.
create or replace function horsegpt.are_friends(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.follows_member(p_a, p_b) and horsegpt.follows_member(p_b, p_a);
$$;

-- A page's owner and its team admins speak for it. The first asks about any member, for a post that goes up while its writer is away.
create or replace function horsegpt.page_voice(p_page uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.profiles p where p.id = p_page and p.owner_id = p_user)
      or exists (select 1 from horsegpt.org_members m where m.profile_id = p_page and m.user_id = p_user and m.status = 'active' and m.role = 'admin');
$$;
create or replace function horsegpt.speaks_for_page(p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and horsegpt.page_voice(p_page, (select auth.uid()));
$$;

create or replace function horsegpt.post_open(p horsegpt.posts)
returns boolean language sql stable security definer set search_path = '' as $$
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
$$;

create or replace function horsegpt.can_see_post(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p.id = p_post and horsegpt.post_open(p));
$$;

-- Older words show to the people they were written for who can still see the post, and always to the writer.
create or replace function horsegpt.post_edit_open(p_edit uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where e.id = p_edit and (p.author = (select auth.uid())
    or (horsegpt.post_open(p) and horsegpt.post_open(jsonb_populate_record(p, jsonb_build_object('circle', e.circle, 'circle_ref', e.circle_ref, 'group_id', e.group_id))))));
$$;
create policy post_edits_seen on horsegpt.post_edits for select to authenticated using (horsegpt.post_edit_open(id));

-- Who wrote a post. For a page's post only the writer, the page's own people and admins get a name.
create or replace function horsegpt.post_author(p_post uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.author from horsegpt.posts p where p.id = p_post and (p.as_profile is null or p.author = (select auth.uid()) or horsegpt.is_admin() or horsegpt.speaks_for_page(p.as_profile));
$$;

-- A comment somebody tucked away, or one from a person the poster restricted, shows only to its writer and the poster. Neither is told.
create or replace function horsegpt.comment_open(c horsegpt.post_comments)
returns boolean language sql stable security definer set search_path = '' as $$
  select c.author = (select auth.uid()) or horsegpt.is_admin()
      or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author)
          and exists (select 1 from horsegpt.posts p where p.id = c.post_id and (p.author = (select auth.uid())
               or c.tucked_at is null and not exists (select 1 from horsegpt.feed_choices x
                     where x.user_id = p.author and x.choice = 'restrict' and x.target_kind = 'member' and x.target = c.author::text))));
$$;

create or replace function horsegpt.may_comment(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p.id = p_post and p.kind = 'post' and p.state = 'live' and horsegpt.post_open(p)
    and (p.author = (select auth.uid()) or case p.who_comments
      when 'everyone' then true
      when 'followers' then case when p.as_profile is null then horsegpt.follows_member((select auth.uid()), p.author)
        else exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'profile' and f.target_id = p.as_profile) end
      when 'friends' then horsegpt.are_friends((select auth.uid()), p.author)
      else false end));
$$;

create policy post_comments_open on horsegpt.post_comments as restrictive for select to authenticated using (horsegpt.comment_open(post_comments));
create policy post_comments_allowed on horsegpt.post_comments as restrictive for insert to authenticated with check (horsegpt.may_comment(post_id));

-- Files follow the post or the comment they are on.
create or replace function horsegpt.post_media_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p_name = any (p.media) and horsegpt.post_open(p))
      or exists (select 1 from horsegpt.post_comments c where c.photo = p_name and horsegpt.can_see_post(c.post_id) and horsegpt.comment_open(c));
$$;
create index if not exists posts_media_idx on horsegpt.posts using gin (media);
create index if not exists posts_share_event_idx on horsegpt.posts (share_ref) where share_kind = 'event';
create index if not exists post_comments_photo_idx on horsegpt.post_comments (photo) where photo is not null;

-- One poll: its choices with totals, which one is mine, and when it closes. Totals show once I voted, it closed, or it is my poll.
create or replace function horsegpt.poll_card(p horsegpt.posts)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when p.poll_options is null then null else (
    select jsonb_build_object('options', to_jsonb(p.poll_options), 'ends_at', p.poll_ends_at, 'closed', p.poll_ends_at <= now(), 'mine', m.choice, 'total', t.n,
      'counts', case when m.choice is not null or p.poll_ends_at <= now() or p.author = (select auth.uid()) then
        (select jsonb_agg((select count(*) from horsegpt.post_votes v where v.post_id = p.id and v.choice = g.i) order by g.i) from generate_series(1, cardinality(p.poll_options)) g(i)) end)
      from (select count(*) n from horsegpt.post_votes v where v.post_id = p.id) t
      left join (select v.choice from horsegpt.post_votes v where v.post_id = p.id and v.user_id = (select auth.uid())) m on true) end;
$$;

-- Everything a post's card shows, in the order asked for. Posts the member can't see are left out. A page's post never says who wrote it, except to the writer and admins.
create or replace function horsegpt.post_cards(p_ids uuid[])
returns setof jsonb language sql stable security definer set search_path = '' as $$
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
$$;

-- Which posts go in a list. p_key is a hashtag, words to search or a folder; p_ref a member, page, group or post. Ranked lists page with p_skip, the rest with p_before.
create or replace function horsegpt.feed_ids(p_tab text, p_key text default null, p_ref uuid default null, p_before timestamptz default null, p_skip integer default 0, p_limit integer default 20)
returns table (id uuid, why text) language sql stable security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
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
$$;

create or replace function horsegpt.social_feed(p_tab text, p_key text default null, p_ref uuid default null, p_before timestamptz default null, p_skip integer default 0, p_limit integer default 20)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  with f as materialized (select x.id, x.why, x.n from horsegpt.feed_ids(p_tab, p_key, p_ref, p_before, p_skip, p_limit) with ordinality x(id, why, n))
  select c || jsonb_build_object('reason', f.why)
    from horsegpt.post_cards(array(select f.id from f order by f.n)) with ordinality o(c, n) join f on f.id = (o.c ->> 'id')::uuid order by o.n;
$$;

-- A post as one plain line, without polls, photos or counts of what I did: what a repost starts from. The web version before this one lists posts with it too.
create or replace function horsegpt.social_posts(p_scope text, p_before timestamptz default null, p_limit integer default 20, p_post uuid default null, p_author uuid default null)
returns table (id uuid, author uuid, author_name text, author_member_no bigint, mine boolean, body text, media text[], audience text, team_profile_id uuid, team_name text, share_kind text, share_ref uuid,
  share_snapshot jsonb, created_at timestamptz, comments integer, reactions jsonb, my_reaction text, tags jsonb, reason text, hidden boolean, hidden_reason text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.author, r.author_name, horsegpt.member_no_of(r.author), r.mine, r.body, array(select jsonb_array_elements_text(c -> 'media')), r.audience, r.team_profile_id, r.team_name, r.share_kind, r.share_ref,
         r.share_snapshot, r.created_at, r.comments, r.reactions, r.my_reaction, r.tags, r.reason, r.hidden, r.hidden_reason
    from horsegpt.social_feed(case when p_scope in ('post', 'author', 'everyone', 'following') then p_scope end, null, coalesce(p_post, p_author), p_before, 0, p_limit) c
    cross join lateral jsonb_to_record(c) as r(id uuid, author uuid, author_name text, mine boolean, body text, audience text, team_profile_id uuid, team_name text, share_kind text, share_ref uuid,
      share_snapshot jsonb, created_at timestamptz, comments integer, reactions jsonb, my_reaction text, tags jsonb, reason text, hidden boolean, hidden_reason text);
$$;

-- The comments this member may see on a post, oldest first: words, name and marks an admin left. No number asked for means all of them.
create or replace function horsegpt.social_comments(p_post uuid, p_limit integer default 50)
returns table (id uuid, post_id uuid, author uuid, author_name text, author_member_no bigint, body text, created_at timestamptz, mine boolean, hidden boolean, hidden_reason text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.post_id, c.author, coalesce(case when p.group_id is null then horsegpt.display_name(c.author) else horsegpt.safe_name(c.author) end, 'Member'), horsegpt.member_no_of(c.author), c.body, c.created_at,
         c.author = (select auth.uid()), c.hidden_at is not null, case when c.hidden_at is not null then horsegpt.social_hidden_reason('comment', c.id, c.author) end
    from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id
   where c.post_id = p_post and horsegpt.is_member() and horsegpt.post_open(p) and horsegpt.comment_open(c)
   order by c.created_at limit case when p_limit is not null then greatest(1, p_limit) end;
$$;

-- Comments with their replies, likes and marks. Sorted oldest, newest or most liked first; pinned always on top; a reply sits under its comment.
create or replace function horsegpt.comment_cards(p_post uuid, p_sort text default 'oldest', p_limit integer default 50)
returns setof jsonb language sql stable security definer set search_path = '' as $$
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
$$;

-- The row of stories: my own first, then people and pages I follow, unseen before seen. Muted, snoozed and hidden people stay out.
create or replace function horsegpt.story_tray()
returns table (owner uuid, page boolean, name text, slug text, stories integer, unseen integer, newest timestamptz, mine boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.as_profile, p.author), p.as_profile is not null, coalesce(max(pg.name), max(horsegpt.display_name(p.author)), 'Member'), max(pg.slug), count(*)::int,
         count(*) filter (where not exists (select 1 from horsegpt.post_views v where v.post_id = p.id and v.user_id = me.uid))::int, max(p.created_at), p.author = me.uid and p.as_profile is null
    from horsegpt.posts p cross join (select (select auth.uid()) as uid) me left join horsegpt.profiles pg on pg.id = p.as_profile
   where horsegpt.is_member() and p.kind = 'story' and p.state = 'live' and p.expires_at > now() and p.hidden_at is null and horsegpt.test_row_visible(p.author)
     and (p.author = me.uid or exists (select 1 from horsegpt.follows f where f.follower = me.uid and f.target_id = coalesce(p.as_profile, p.author)))
     and not exists (select 1 from horsegpt.mutes m where m.muter = me.uid and m.target_id = coalesce(p.as_profile, p.author))
     and not exists (select 1 from horsegpt.feed_choices x where x.user_id = me.uid and x.choice in ('snooze', 'hide') and (x.until is null or x.until > now()) and x.target = coalesce(p.as_profile, p.author)::text)
     and horsegpt.post_open(p)
   group by 1, 2, p.author = me.uid and p.as_profile is null
   order by 8 desc, (count(*) filter (where not exists (select 1 from horsegpt.post_views v where v.post_id = p.id and v.user_id = me.uid))) = 0, 7 desc
   limit 100;
$$;

-- One owner's stories in the order they were told: today's, or a highlight's.
create or replace function horsegpt.story_cards(p_owner uuid, p_highlight text default null)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select horsegpt.post_cards(array(select p.id from horsegpt.posts p where p.kind = 'story' and p.state = 'live' and p.hidden_at is null
    and ((p.as_profile is null and p.author = p_owner) or p.as_profile = p_owner)
    and case when p_highlight is null then p.expires_at > now() else p.highlight = p_highlight end order by p.created_at limit 100));
$$;

create or replace function horsegpt.story_highlights(p_owner uuid)
returns table (name text, stories integer) language sql stable security definer set search_path = '' as $$
  select p.highlight, count(*)::int from horsegpt.posts p where horsegpt.is_member() and p.kind = 'story' and p.state = 'live' and p.highlight is not null and p.hidden_at is null
     and ((p.as_profile is null and p.author = p_owner) or p.as_profile = p_owner) and horsegpt.post_open(p) group by 1 order by max(p.created_at) desc;
$$;

create or replace function horsegpt.story_viewers(p_post uuid)
returns table (user_id uuid, name text, seen_at timestamptz) language sql stable security definer set search_path = '' as $$
  select v.user_id, coalesce(horsegpt.display_name(v.user_id), 'Member'), v.first_at from horsegpt.post_views v join horsegpt.posts p on p.id = v.post_id
   where p.id = p_post and p.kind = 'story' and p.author = (select auth.uid()) and v.user_id <> p.author and horsegpt.account_active(v.user_id) and not horsegpt.blocked_either(v.user_id)
   order by v.first_at desc limit 500;
$$;

create or replace function horsegpt.topics_trending()
returns table (topic text, posts integer, people integer) language sql stable security definer set search_path = '' as $$
  select t.topic, count(*)::int, count(distinct p.author)::int from horsegpt.posts p cross join lateral unnest(p.topics) t(topic)
   where horsegpt.is_member() and p.kind = 'post' and p.state = 'live' and p.hidden_at is null and coalesce(p.circle, p.audience) = 'everyone'
     and p.created_at > now() - interval '1 day' * horsegpt.setting_int('trending_days', 7) and horsegpt.test_row_visible(p.author) and horsegpt.account_active(p.author) and not horsegpt.blocked_either(p.author)
   group by 1 having count(distinct p.author) >= horsegpt.setting_int('trending_people_min', 2) order by 3 desc, 2 desc, 1 limit horsegpt.setting_int('trending_shown', 10);
$$;

create or replace function horsegpt.my_watch_history(p_before timestamptz default null, p_limit integer default 20)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select horsegpt.post_cards(array(select v.post_id from horsegpt.post_views v where v.user_id = (select auth.uid()) and v.watched and v.last_at < coalesce(p_before, 'infinity'::timestamptz)
    order by v.last_at desc limit greatest(1, least(coalesce(p_limit, 20), 100))));
$$;

revoke all on function horsegpt.post_edit_open(uuid), horsegpt.are_friends(uuid, uuid), horsegpt.page_voice(uuid, uuid), horsegpt.speaks_for_page(uuid), horsegpt.post_open(horsegpt.posts), horsegpt.comment_open(horsegpt.post_comments), horsegpt.may_comment(uuid),
  horsegpt.poll_card(horsegpt.posts), horsegpt.post_cards(uuid[]), horsegpt.feed_ids(text, text, uuid, timestamptz, integer, integer), horsegpt.social_feed(text, text, uuid, timestamptz, integer, integer),
  horsegpt.comment_cards(uuid, text, integer), horsegpt.story_tray(), horsegpt.story_cards(uuid, text), horsegpt.story_highlights(uuid), horsegpt.story_viewers(uuid), horsegpt.topics_trending(),
  horsegpt.my_watch_history(timestamptz, integer) from public, anon, authenticated;
grant execute on function horsegpt.post_edit_open(uuid), horsegpt.comment_open(horsegpt.post_comments), horsegpt.may_comment(uuid), horsegpt.speaks_for_page(uuid), horsegpt.social_feed(text, text, uuid, timestamptz, integer, integer),
  horsegpt.comment_cards(uuid, text, integer), horsegpt.story_tray(), horsegpt.story_cards(uuid, text), horsegpt.story_highlights(uuid), horsegpt.story_viewers(uuid), horsegpt.topics_trending(),
  horsegpt.my_watch_history(timestamptz, integer) to authenticated;
