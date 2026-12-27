-- Who sees what a post carries: members-only posts and groups, posts without a name, long files, lives, series, maps and context notes.
-- The rules already in use are written again here with the new parts in them; each keeps every check it had.
-- Undo: supabase/undo/UNDO_20261226140200_horsegpt_social_more_reading.sql

-- Does this member pay this creator? The same monthly membership Learn uses, with the same three days of grace. A creator always sees their own.
create or replace function horsegpt.pays_member(p_creator uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_creator = p_user or exists (select 1 from horsegpt.learn_memberships m where m.creator_id = p_creator and m.member_id = p_user and m.status in ('active', 'past_due')
    and (m.current_period_end is null or m.current_period_end > now() - interval '3 days'));
$$;
create or replace function horsegpt.post_nameless(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.post_extras x join horsegpt.posts p on p.id = x.post_id where x.post_id = p_post and x.anonymous and p.group_id is not null);
$$;

-- The name a post goes out under.
create or replace function horsegpt.post_by(p horsegpt.posts)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select pr.name from horsegpt.profiles pr where pr.id = p.as_profile), case when horsegpt.post_nameless(p.id) then 'A group member' else horsegpt.display_name(p.author) end, 'A member');
$$;
-- A members-only post is for whoever pays its writer, or the owner of the page it is from.
create or replace function horsegpt.post_pays(p horsegpt.posts, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.members_only) or horsegpt.pays_member(coalesce((select pr.owner_id from horsegpt.profiles pr where pr.id = p.as_profile), p.author), p_user);
$$;
-- Older words also stay with paying members when they were written for them.
create or replace function horsegpt.post_edit_open(p_edit uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where e.id = p_edit and (p.author = (select auth.uid())
    or (horsegpt.post_open(p) and horsegpt.post_open(jsonb_populate_record(p, jsonb_build_object('circle', e.circle, 'circle_ref', e.circle_ref, 'group_id', e.group_id)))
        and (not e.members_only or horsegpt.is_admin() or horsegpt.pays_member(coalesce((select pr.owner_id from horsegpt.profiles pr where pr.id = p.as_profile), p.author), (select auth.uid()))))));
$$;

-- In a group for paying members, whoever isn't paying is not in it: not the posts, not the files, not the chat. Its owner and admins always are.
create or replace function horsegpt.group_role(p_group uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.role from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id
  where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'active' and horsegpt.is_member()
    and (not g.members_only or m.role in ('owner', 'admin') or horsegpt.pays_member(g.owner_id, m.user_id));
$$;
create or replace function horsegpt.group_members_pay()
returns trigger language plpgsql security definer set search_path = '' as $$
declare g horsegpt.groups%rowtype;
begin
  select * into g from horsegpt.groups x where x.id = new.group_id;
  if new.status = 'active' and new.role = 'member' and g.members_only and not horsegpt.pays_member(g.owner_id, new.user_id) then raise exception 'HG_MEMBERS_FIRST' using errcode = '42501'; end if;
  return new;
end $$;
create trigger group_members_pay before insert or update of status on horsegpt.group_members for each row execute function horsegpt.group_members_pay();

create or replace function horsegpt.post_open(p horsegpt.posts)
returns boolean language sql stable security definer set search_path = '' as $$
  select p.author = (select auth.uid())
      or (horsegpt.is_member()
          and (p.state = 'live' or (p.state = 'waiting' and horsegpt.group_admin(p.group_id)))
          and (p.kind = 'post' or p.expires_at > now() or p.highlight is not null)
          and (horsegpt.is_admin() or horsegpt.post_pays(p, (select auth.uid())))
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

-- A live nobody ended stops being live by itself.
create or replace function horsegpt.live_state(l horsegpt.post_lives)
returns text language sql stable security definer set search_path = '' as $$
  select case when l.state = 'live' and l.started_at < now() - interval '1 hour' * horsegpt.setting_int('live_hours_max', 12) then 'ended'
              when l.state = 'soon' and l.starts_at < now() - interval '1 hour' * horsegpt.setting_int('live_hours_max', 12) then 'ended' else l.state end;
$$;

-- A series or podcast is open to every member; a folder only to its owner and the people on it, and its words follow the rule for private messages
-- between an adult and somebody under 18. The posts in it still follow their own rule.
create or replace function horsegpt.set_part(p_set uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.is_member() then null when s.owner_id = (select auth.uid()) then 'mine'
      when not horsegpt.account_active(s.owner_id) or horsegpt.blocked_either(s.owner_id) then null when s.kind <> 'folder' then 'open'
      else (select case w.said when 'yes' then 'open' when 'asked' then 'asked' end from horsegpt.post_set_people w
             where w.set_id = s.id and w.user_id = (select auth.uid()) and horsegpt.youth_message_rule(s.owner_id, w.user_id) = 'ok') end
    from horsegpt.post_sets s where s.id = p_set;
$$;
create or replace function horsegpt.set_open(p_set uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.set_part(p_set) in ('mine', 'open'), false);
$$;

-- The context note everybody sees: enough votes, most of them helpful, and at least one of those from each side: a follower of the poster and somebody who isn't.
create or replace function horsegpt.note_shows(n horsegpt.post_notes)
returns boolean language sql stable security definer set search_path = '' as $$
  select n.hidden_at is null and horsegpt.account_active(n.author) and v.good >= horsegpt.setting_int('note_votes_min', 5)
     and v.good * 100 >= v.every * horsegpt.setting_int('note_helpful_percent', 70) and v.fans > 0 and v.fans < v.good
    from horsegpt.posts p cross join lateral (select count(*) as every, count(*) filter (where x.helpful) as good,
      count(*) filter (where x.helpful and exists (select 1 from horsegpt.follows f where f.follower = x.user_id and f.target_id = coalesce(p.as_profile, p.author))) as fans
      from horsegpt.post_note_votes x where x.note_id = n.id and horsegpt.account_active(x.user_id)) v
   where p.id = n.post_id and not horsegpt.is_minor_account(p.author);
$$;
-- May I add a note here? Words without a name never go to somebody under 18, and a post that takes no comments from me takes no note either.
create or replace function horsegpt.note_ok(p horsegpt.posts)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('social_notes') and p.state = 'live' and p.kind = 'post' and coalesce(p.circle, p.audience) = 'everyone' and p.author <> (select auth.uid())
     and not horsegpt.is_minor_account(p.author) and horsegpt.may_comment(p.id);
$$;

-- What a card shows from everything beside a post. Only for a post already found to be open: post_cards calls it.
create or replace function horsegpt.post_more(p_post uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'members_only', nullif(x.members_only, false), 'made_with_ai', nullif(x.made_with_ai, false), 'no_remix', nullif(x.no_remix, false), 'recommends', nullif(x.recommends, false),
    'topic', x.topic, 'tone', x.tone, 'captions', case when x.captions <> '{}' then to_jsonb(x.captions) end, 'sticker', x.sticker, 'clip', x.clip,
    'file', case when x.file_path is not null then jsonb_build_object('path', x.file_path, 'kind', x.file_kind, 'name', x.file_name, 'seconds', x.file_seconds) end,
    'sound_path', coalesce(x.sound_path, (select coalesce(sx.sound_path, case when sx.file_kind = 'sound' then sx.file_path end) from horsegpt.post_extras sx where sx.post_id = x.sound_of and horsegpt.can_see_post(sx.post_id) and not horsegpt.post_nameless(sx.post_id))),
    'sound_of', (select jsonb_build_object('id', sp.id, 'author_name', coalesce(horsegpt.display_name(sp.author), 'Member')) from horsegpt.posts sp where sp.id = x.sound_of and horsegpt.post_open(sp) and sp.as_profile is null and not horsegpt.post_nameless(sp.id)),
    'beside', case when x.beside is not null then coalesce((select jsonb_build_object('id', b.id, 'how', x.beside_how, 'author_name', coalesce((select bp.name from horsegpt.profiles bp where bp.id = b.as_profile), horsegpt.display_name(b.author), 'Member'),
      'path', coalesce(bx.file_path, (select m from unnest(b.media) m where m ~* '\.(mp4|mov|m4v|webm)$' limit 1)), 'long', bx.file_path is not null, 'clip', bx.clip)
      from horsegpt.posts b left join horsegpt.post_extras bx on bx.post_id = b.id and bx.file_kind = 'video' where b.id = x.beside and b.state = 'live' and horsegpt.post_open(b) and not horsegpt.post_nameless(b.id)), '{"gone": true}'::jsonb) end,
    'listing', (select jsonb_build_object('id', l.id, 'title', l.title) from horsegpt.listings l where l.id = x.listing_id and horsegpt.can_view_listing(l.id) and l.status = 'active'),
    'paid_with', coalesce((select pr.name from horsegpt.profiles pr where pr.id = x.paid_with_page), x.paid_with),
    'paid_with_slug', (select pr.slug from horsegpt.profiles pr where pr.id = x.paid_with_page and horsegpt.social_page_visible(pr.id)),
    'has_spot', nullif(x.lat is not null, false),
    'live', (select jsonb_build_object('kind', l.kind, 'state', horsegpt.live_state(l), 'link', l.link, 'questions', l.questions, 'starts_at', l.starts_at, 'ended_at', l.ended_at,
      'watching', (select count(*)::int from horsegpt.post_views v where v.post_id = l.post_id and v.last_at > now() - interval '45 seconds'),
      'reminded', exists (select 1 from horsegpt.post_people r where r.post_id = l.post_id and r.user_id = me.id and r.part = 'remind'),
      'my_part', (select r.part from horsegpt.post_people r where r.post_id = l.post_id and r.user_id = me.id and r.part in ('host', 'speaker', 'moderator') and r.said <> 'no' order by r.part = 'moderator', r.part limit 1),
      'my_said', (select r.said from horsegpt.post_people r where r.post_id = l.post_id and r.user_id = me.id and r.part in ('host', 'speaker', 'moderator') and r.said <> 'no' order by r.part = 'moderator', r.part limit 1),
      'helps', exists (select 1 from horsegpt.post_people r where r.post_id = l.post_id and r.user_id = me.id and r.part = 'moderator' and r.said = 'yes'),
      'talking', coalesce((select jsonb_agg(jsonb_build_object('name', case when r.part = 'host' then horsegpt.post_by(p) else coalesce(horsegpt.display_name(r.user_id), 'Member') end, 'watch', r.watch_url, 'host', r.part = 'host', 'me', r.user_id = me.id) order by r.part, r.added_at)
        from horsegpt.post_people r where r.post_id = l.post_id and r.part in ('host', 'speaker') and r.said = 'yes'), '[]'::jsonb)) from horsegpt.post_lives l where l.post_id = p.id),
    'with', (select jsonb_agg(jsonb_build_object('name', coalesce(horsegpt.display_name(w.user_id), 'Member'), 'handle', horsegpt.member_no_of(w.user_id)) order by w.added_at) from horsegpt.post_people w
      where w.post_id = p.id and w.part = 'coauthor' and w.said = 'yes' and horsegpt.account_active(w.user_id) and not horsegpt.blocked_either(w.user_id)),
    'asked_me', (select true from horsegpt.post_people w where w.post_id = p.id and w.user_id = me.id and w.part = 'coauthor' and w.said = 'asked'),
    'sets', (select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind)) from horsegpt.post_set_items i join horsegpt.post_sets s on s.id = i.set_id where i.post_id = p.id and s.kind <> 'folder' and not horsegpt.post_nameless(p.id)),
    'note', (select jsonb_build_object('body', n.body, 'source', n.source_url) from horsegpt.post_notes n where n.post_id = p.id and horsegpt.note_shows(n)
      order by (select count(*) from horsegpt.post_note_votes v where v.note_id = n.id and v.helpful) desc limit 1),
    'can_note', nullif(horsegpt.note_ok(p), false), 'boosts', nullif((select count(*)::int from horsegpt.post_boosts b where b.post_id = p.id), 0), 'i_boosted', (select true from horsegpt.post_boosts b where b.post_id = p.id and b.user_id = me.id)))
  from horsegpt.posts p cross join (select (select auth.uid()) as id) me left join horsegpt.post_extras x on x.post_id = p.id where p.id = p_post;
$$;

create or replace function horsegpt.post_author(p_post uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.author from horsegpt.posts p where p.id = p_post and (p.author = (select auth.uid()) or horsegpt.is_admin()
    or case when p.as_profile is not null then horsegpt.speaks_for_page(p.as_profile) when horsegpt.post_nameless(p.id) then horsegpt.group_admin(p.group_id) else true end);
$$;

create or replace function horsegpt.may_comment(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p.id = p_post and p.kind = 'post' and p.state = 'live' and horsegpt.post_open(p)
    and not (p.author = (select auth.uid()) and horsegpt.post_nameless(p.id))
    and (p.author = (select auth.uid()) or case p.who_comments
      when 'everyone' then true
      when 'followers' then case when p.as_profile is null then horsegpt.follows_member((select auth.uid()), p.author)
        else exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'profile' and f.target_id = p.as_profile) end
      when 'friends' then horsegpt.are_friends((select auth.uid()), p.author)
      else false end));
$$;

create or replace function horsegpt.post_media_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p_name = any (p.media) and horsegpt.post_open(p))
      or exists (select 1 from horsegpt.post_extras x where p_name = any (x.more_media) and horsegpt.can_see_post(x.post_id))
      or exists (select 1 from horsegpt.post_comments c where c.photo = p_name and horsegpt.can_see_post(c.post_id) and horsegpt.comment_open(c));
$$;

create or replace function horsegpt.post_cards(p_ids uuid[])
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
      'id', p.id, 'author', case when s.shown then p.author else p.as_profile end, 'nameless', a.on_it, 
      'author_name', case when not s.shown and a.on_it then 'A group member' else coalesce(pg.name, case when p.group_id is null then horsegpt.display_name(p.author) else horsegpt.safe_name(p.author) end, 'Member') end, 'mine', p.author = me.id, 'body', p.body, 'media', to_jsonb(p.media || coalesce(ex.more_media, '{}')),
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
      'place', p.place, 'alts', to_jsonb(case when ex.more_media = '{}' or ex.id is null then p.alts else p.alts || array_fill(''::text, array[greatest(0, cardinality(p.media) - cardinality(p.alts))]) || ex.more_alts end), 'topics', to_jsonb(p.topics), 'who_comments', p.who_comments, 'can_comment', horsegpt.may_comment(p.id), 'hide_counts', p.hide_counts,
      'circle_ref', case when p.author = me.id then p.circle_ref end,
      'page', case when pg.id is not null then jsonb_build_object('id', pg.id, 'name', pg.name, 'slug', pg.slug) end,
      'group', case when g.id is not null then jsonb_build_object('id', g.id, 'name', g.name, 'slug', g.slug, 'admin', horsegpt.group_admin(g.id)) end,
      'poll', horsegpt.poll_card(p),
      'quote', case when p.quote_of is null then null when q.id is null then jsonb_build_object('gone', true) else jsonb_build_object('id', q.id, 'body', left(q.body, 400), 'created_at', q.created_at,
        'author_name', horsegpt.post_by(q), 'media', to_jsonb(q.media)) end,
      'saved', (select sv.folder from horsegpt.post_saves sv where sv.post_id = p.id and sv.user_id = me.id),
      'reposts', case when p.hide_counts and p.author <> me.id then 0 else (select count(*)::int from horsegpt.posts rp where rp.quote_of = p.id and rp.state = 'live' and horsegpt.account_active(rp.author)) end,
      'can_share', coalesce(p.circle, p.audience) = 'everyone' and p.kind = 'post',
      'views', case when p.author = me.id then (select count(*)::int from horsegpt.post_views v where v.post_id = p.id and v.user_id <> me.id) end,
      'seen', exists (select 1 from horsegpt.post_views v where v.post_id = p.id and v.user_id = me.id),
      'i_follow', case when p.as_profile is null then not (a.on_it and not s.shown) and horsegpt.follows_member(me.id, p.author) else exists (select 1 from horsegpt.follows f where f.follower = me.id and f.target_kind = 'profile' and f.target_id = p.as_profile) end,
      'friends', p.as_profile is null and not (a.on_it and not s.shown) and horsegpt.are_friends(me.id, p.author),
      'more', horsegpt.post_more(p.id))
  from unnest(p_ids) with ordinality x(id, n)
  join horsegpt.posts p on p.id = x.id
  cross join (select (select auth.uid()) as id) me
  left join horsegpt.post_extras ex on ex.post_id = p.id
  cross join lateral (select coalesce(ex.anonymous, false) and p.group_id is not null as on_it) a
  cross join lateral (select (p.as_profile is null and not a.on_it) or p.author = me.id or horsegpt.is_admin() or (a.on_it and horsegpt.group_admin(p.group_id)) as shown) s
  left join horsegpt.profiles pg on pg.id = p.as_profile
  left join horsegpt.groups g on g.id = p.group_id
  left join horsegpt.posts q on q.id = p.quote_of and q.state = 'live' and horsegpt.post_open(q)
  where horsegpt.is_member() and horsegpt.post_open(p)
  order by x.n;
$$;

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
         when 'videos' then exists (select 1 from unnest(p.media) m where m ~* '\.(mp4|mov|m4v|webm)$') or exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.file_kind = 'video')
         else false end
       and horsegpt.post_open(p.whole)
     order by p.created_at desc limit (select n from lim)),
  -- Lists somebody opened on purpose: one member's, a page's or a group's posts, what I saved, and my own shelves.
  opened as (
    select p.id, p.pinned_at, case p_tab when 'saved' then sv.saved_at when 'archive' then p.state_at when 'deleted' then p.state_at when 'scheduled' then p.publish_at when 'set' then (select i.added_at from horsegpt.post_set_items i where i.set_id = p_ref and i.post_id = p.id)
             when 'lives' then (select l.starts_at from horsegpt.post_lives l where l.post_id = p.id) else p.created_at end as at, null::text as why
      from horsegpt.posts p cross join me left join horsegpt.post_saves sv on p_tab = 'saved' and sv.post_id = p.id and sv.user_id = me.uid
     where p_tab in ('author', 'page', 'about', 'group', 'waiting', 'saved', 'drafts', 'scheduled', 'archive', 'deleted', 'memories', 'pinned', 'mystories',
                     'sound', 'beside', 'listing', 'set', 'topicof', 'files', 'lives', 'recommend', 'members')
       and case p_tab
         when 'author' then (p.author = p_ref or exists (select 1 from horsegpt.post_people w where w.post_id = p.id and w.user_id = p_ref and w.part = 'coauthor' and w.said = 'yes')) and p.kind = 'post' and p.state = 'live' and p.group_id is null and (p.as_profile is null) and (p.hidden_at is null or p.author = me.uid)
         when 'page' then p.kind = 'post' and p.state = 'live' and p.hidden_at is null and (p.as_profile = p_ref
                      or p.group_id is null and p.id = any (array(select t.post_id from horsegpt.post_tags t where t.tag_kind = 'profile' and t.tag_id = p_ref)))
         when 'about' then p.kind = 'post' and p.state = 'live' and p.hidden_at is null and p.group_id is null
                      and p.id = any (array(select t.post_id from horsegpt.post_tags t where t.tag_kind in ('animal', 'event', 'profile') and t.tag_id = p_ref
                                        union all select o.id from horsegpt.posts o where o.share_kind = 'event' and o.share_ref = p_ref))
         when 'sound' then not horsegpt.post_nameless(p_ref) and p.state = 'live' and p.hidden_at is null and p.group_id is null and exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and (x.sound_of = p_ref or p.id = p_ref))
         when 'beside' then not horsegpt.post_nameless(p_ref) and p.state = 'live' and p.hidden_at is null and exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.beside = p_ref)
         when 'listing' then p.state = 'live' and p.hidden_at is null and p.group_id is null and exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.listing_id = p_ref)
         when 'recommend' then p.state = 'live' and p.hidden_at is null and p.group_id is null and exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.recommends)
                      and (p_ref is null or exists (select 1 from horsegpt.post_tags t where t.post_id = p.id and t.tag_kind = 'profile' and t.tag_id = p_ref))
         when 'members' then p.state = 'live' and p.hidden_at is null and p.author = p_ref and p.as_profile is null and exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.members_only)
         when 'set' then p.state = 'live' and p.hidden_at is null and horsegpt.set_open(p_ref) and exists (select 1 from horsegpt.post_set_items i where i.set_id = p_ref and i.post_id = p.id)
         when 'topicof' then p.group_id = p_ref and p.state = 'live' and p.hidden_at is null and exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.topic = p_key)
         when 'files' then p.group_id = p_ref and p.state = 'live' and p.hidden_at is null and exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.file_kind = 'document')
         when 'lives' then p.state = 'live' and p.hidden_at is null and exists (select 1 from horsegpt.post_lives l where l.post_id = p.id and horsegpt.live_state(l) = p_key
                      and (p_key <> 'ended' or l.link is not null or exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.file_path is not null)))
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
           + (select count(*) from horsegpt.post_views v where v.post_id = p.id and v.finished) * horsegpt.setting_int('feed_weight_watched', 2)
           + (select count(*) from horsegpt.post_boosts b where b.post_id = p.id) * horsegpt.setting_int('feed_weight_boost', 5) as base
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

create or replace function horsegpt.post_place(p_post uuid, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare p horsegpt.posts%rowtype; v_aud text; v_ref uuid; v_plain boolean;
begin
  select * into p from horsegpt.posts x where x.id = p_post for update;
  v_aud := coalesce(p.circle, p.audience);
  v_ref := coalesce(p.circle_ref, p.team_profile_id);
  v_plain := p_state = 'live' and p.kind = 'post' and p.as_profile is null and v_aud in ('everyone', 'followers', 'team', 'only_me')
    and not exists (select 1 from horsegpt.post_extras x where x.post_id = p.id and x.members_only);
  update horsegpt.posts x set state = p_state, state_at = now(), state_before = case when p_state not in ('archived', 'deleted') then null when x.state = p_state then x.state_before else x.state end,
         audience = case when v_plain then v_aud else 'only_me' end, team_profile_id = case when v_plain and v_aud = 'team' then v_ref end,
         circle = case when v_plain then null else v_aud end, circle_ref = case when v_plain then null else v_ref end
   where x.id = p_post;
end $$;

-- Where a kept post may go today, with the links it carries, posts without a name and groups for paying members looked at too.
create or replace function horsegpt.post_next(p horsegpt.posts)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when not horsegpt.account_active(p.author) then 'draft'
    when p.as_profile is not null and not horsegpt.page_voice(p.as_profile, p.author) then 'draft'
    when coalesce(p.circle, p.audience) = 'team' and not exists (select 1 from horsegpt.profiles pr where pr.id = coalesce(p.circle_ref, p.team_profile_id) and pr.owner_id = p.author)
      and not exists (select 1 from horsegpt.org_members m where m.profile_id = coalesce(p.circle_ref, p.team_profile_id) and m.user_id = p.author and m.status = 'active') then 'draft'
    when p.group_id is null then 'live'
    when not exists (select 1 from horsegpt.group_members m where m.group_id = p.group_id and m.user_id = p.author and m.status = 'active') then 'draft'
    when horsegpt.pair_chat_rule(array(select m.user_id from horsegpt.group_members m where m.group_id = p.group_id and m.status = 'active')) <> 'ok' then 'draft'
    when horsegpt.group_link_stop(p.group_id, p.author, p.body, p.place, p.alts, p.poll_options) then 'draft'
    when horsegpt.group_link_stop(p.group_id, p.author, (select concat_ws(' ', to_jsonb(x)::text, (select l.link from horsegpt.post_lives l where l.post_id = p.id)) from horsegpt.post_extras x where x.post_id = p.id), null, null, null) then 'draft'
    when horsegpt.post_nameless(p.id) and not (horsegpt.flag_on('social_anonymous') and (select g.allow_anonymous from horsegpt.groups g where g.id = p.group_id)) then 'draft'
    when not exists (select 1 from horsegpt.groups g join horsegpt.group_members m on m.group_id = g.id and m.user_id = p.author where g.id = p.group_id and (not g.members_only or m.role in ('owner', 'admin') or horsegpt.pays_member(g.owner_id, p.author))) then 'draft'
    when (select g.approve_posts from horsegpt.groups g where g.id = p.group_id)
      and not exists (select 1 from horsegpt.group_members m where m.group_id = p.group_id and m.user_id = p.author and m.status = 'active' and m.role in ('owner', 'admin')) then 'waiting'
    else 'live' end;
$$;

-- A notice names nobody on a page's post or one without a name, and keeps a members-only post's words to those who pay.
create or replace function horsegpt.post_tell(p horsegpt.posts, p_user uuid, p_category text, p_kind text, p_title text, p_body text, p_link text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_named boolean := p.as_profile is null and not horsegpt.post_nameless(p.id);
begin
  if not v_named and (p_user = p.author or exists (select 1 from horsegpt.blocks b where (b.blocker, b.blocked) in ((p_user, p.author), (p.author, p_user)))) then return; end if;
  perform horsegpt.notify(p_user, p_category, p_kind, p_title, case when horsegpt.post_pays(p, p_user) then p_body end, coalesce(p_link, '/posts/' || p.id), case when v_named then p.author end, 'post', p.id);
end $$;
-- The folder a post's files belong in: the page's, the group's for a post without a name, else the writer's own.
create or replace function horsegpt.post_home(p_post uuid, p_page uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce('page/' || p_page::text, (select 'group/' || p.group_id::text from horsegpt.posts p where p.id = p_post and horsegpt.post_nameless(p.id)), (select auth.uid())::text);
$$;
create or replace function horsegpt.post_file_free(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from horsegpt.posts p join horsegpt.groups g on g.id = p.group_id left join horsegpt.post_extras x on x.post_id = p.id
    where p.state in ('live', 'waiting') and g.approve_posts and (p_name = any (p.media) or p_name = any (x.more_media) or p_name in (x.file_path, x.sound_path)));
$$;

create or replace function horsegpt.group_badges(p_group uuid)
returns table (user_id uuid, badge text) language sql stable security definer set search_path = '' as $$
  select m.user_id, 'new' from horsegpt.group_members m where horsegpt.in_group(p_group) and m.group_id = p_group and m.status = 'active' and m.role = 'member' and m.joined_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)
  union all
  (select x.who, 'top' from (select p.author as who from horsegpt.posts p where p.group_id = p_group and p.state = 'live' and not horsegpt.post_nameless(p.id) and p.created_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)
      union all select c.author from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.group_id = p_group and c.created_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)) x
    where horsegpt.in_group(p_group) group by 1 having count(*) >= horsegpt.setting_int('group_top_min', 5) order by count(*) desc, 1 limit horsegpt.setting_int('group_top_shown', 3));
$$;

-- Groups a member keeps at the top come right after invites.
create or replace function horsegpt.my_groups()
returns table(id uuid, slug text, name text, kind text, member_count integer, my_role text, my_status text, last_activity timestamp with time zone, unread integer)
language sql stable security definer set search_path = '' as $$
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
  order by (m.status = 'invited') desc, m.kept_on_top desc, 8 desc nulls last
  limit 200;
$$;


-- A creator's membership as a join box shows it: the price, what it comes with, and whether I'm in. Nothing while the switch is off, unless I already pay.
create or replace function horsegpt.membership_card(p_creator uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('creator', c.creator_id, 'name', coalesce(horsegpt.display_name(c.creator_id), 'Member'), 'monthly_cents', c.monthly_cents, 'blurb', c.blurb, 'mine', p_creator = (select auth.uid()),
      'paid', horsegpt.pays_member(p_creator, (select auth.uid())),
      'posts', (select count(*)::int from horsegpt.posts p join horsegpt.post_extras x on x.post_id = p.id where p.author = p_creator and x.members_only and p.state = 'live' and p.group_id is null and p.hidden_at is null))
    from horsegpt.learn_creator_plans c where c.creator_id = p_creator and horsegpt.is_member() and horsegpt.account_active(p_creator) and not horsegpt.blocked_either(p_creator)
     and (c.active and horsegpt.flag_on('social_memberships') or horsegpt.pays_member(p_creator, (select auth.uid())));
$$;

create or replace function horsegpt.set_cards(p_kind text, p_owner uuid default null, p_id uuid default null)
returns table (id uuid, kind text, name text, about text, owner_id uuid, owner_name text, mine boolean, asked boolean, posts integer, people jsonb) language sql stable security definer set search_path = '' as $$
  select s.id, s.kind, s.name, case when w.part <> 'asked' then s.about end, s.owner_id, coalesce(horsegpt.display_name(s.owner_id), 'Member'), w.part = 'mine', w.part = 'asked',
         case when w.part = 'asked' then 0 else (select count(*)::int from horsegpt.post_set_items i where i.set_id = s.id and horsegpt.can_see_post(i.post_id)) end,
         case when s.kind = 'folder' and w.part <> 'asked' then (select jsonb_agg(jsonb_build_object('id', o.user_id, 'name', coalesce(horsegpt.display_name(o.user_id), 'Member'), 'asked', o.said = 'asked') order by o.added_at)
           from horsegpt.post_set_people o where o.set_id = s.id and (o.said = 'yes' or (o.said = 'asked' and w.part = 'mine'))) end
    from horsegpt.post_sets s cross join lateral (select horsegpt.set_part(s.id) as part) w where w.part is not null and case when p_id is not null then s.id = p_id
      else s.kind = p_kind and (p_owner is null and s.kind <> 'folder' or s.owner_id = p_owner or (s.kind = 'folder' and p_owner = (select auth.uid()))) end
     and (p_id is not null or w.part = 'mine' or s.kind = 'folder' or exists (select 1 from horsegpt.post_set_items i where i.set_id = s.id and horsegpt.can_see_post(i.post_id)))
   order by s.created_at desc limit 200;
$$;

create or replace function horsegpt.my_friend_asks()
returns table (user_id uuid, name text, member_no bigint, asked_at timestamptz, by_me boolean) language sql stable security definer set search_path = '' as $$
  select w.other, coalesce(horsegpt.display_name(w.other), 'Member'), horsegpt.member_no_of(w.other), a.asked_at, a.from_id = (select auth.uid())
    from horsegpt.friend_asks a cross join lateral (select case when a.from_id = (select auth.uid()) then a.to_id else a.from_id end as other) w
   where (select auth.uid()) in (a.from_id, a.to_id) and a.answered is null and horsegpt.is_member() and horsegpt.account_active(w.other) and not horsegpt.blocked_either(w.other) order by a.asked_at desc limit 200;
$$;

create or replace function horsegpt.note_cards(p_post uuid)
returns table (id uuid, body text, source_url text, mine boolean, my_vote boolean, shows boolean, staff boolean, created_at timestamptz) language sql stable security definer set search_path = '' as $$
  select n.id, n.body, n.source_url, n.author = (select auth.uid()), (select v.helpful from horsegpt.post_note_votes v where v.note_id = n.id and v.user_id = (select auth.uid())), horsegpt.note_shows(n), horsegpt.is_admin(), n.created_at
    from horsegpt.post_notes n join horsegpt.posts p on p.id = n.post_id where n.post_id = p_post and n.hidden_at is null and (n.author = (select auth.uid()) or horsegpt.is_admin() or not horsegpt.is_minor_account(p.author)) and horsegpt.can_see_post(p_post) and horsegpt.account_active(n.author) and not horsegpt.blocked_either(n.author) order by n.created_at limit 50;
$$;

-- A linked parent's list, as it was, with one change: a post without a name keeps its writer to itself here too.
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
      select 'group_message_received', p.created_at, p.group_id, left(case when horsegpt.post_nameless(p.id) then 'A group member' else horsegpt.safe_name(p.author) end || ': ' || coalesce(p.body, 'Photo or video'), 500)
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
-- What the feed adds to that list: friend requests, shared folders, being asked onto a post or a live, and notes. Only for a linked parent, and the look is kept.
create or replace function horsegpt.guardian_feed_activity(p_teen uuid, p_limit integer default 100)
returns table (kind text, at timestamptz, ref uuid, detail text) language plpgsql security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    select y.kind, y.at, y.ref, left(y.detail, 1200) from (
     select x.*, row_number() over (partition by x.kind order by x.at desc) as nth from (
      select case when a.from_id = p_teen then 'friend_request' else 'friend_request_received' end as kind, a.asked_at as at, a.id as ref,
             horsegpt.safe_name(case when a.from_id = p_teen then a.to_id else a.from_id end) || case a.answered when 'yes' then ' (said yes)' when 'no' then ' (said no)' else ' (no answer yet)' end as detail
        from horsegpt.friend_asks a where p_teen in (a.from_id, a.to_id)
      union all
      select 'folder', w.added_at, s.id, horsegpt.safe_name(w.user_id) || ': ' || s.name || coalesce('. ' || s.about, '')
        from horsegpt.post_sets s join horsegpt.post_set_people w on w.set_id = s.id where s.owner_id = p_teen
      union all
      select 'folder_received', w.added_at, s.id, horsegpt.safe_name(s.owner_id) || ': ' || s.name || coalesce('. ' || s.about, '') || case when w.said in ('yes', 'asked') then '' else ' (not on it any more)' end
        from horsegpt.post_set_people w join horsegpt.post_sets s on s.id = w.set_id where w.user_id = p_teen
      union all
      select 'part', w.added_at, p.id, horsegpt.safe_name(w.user_id) || ', ' || k.what || k.answer || ': ' || coalesce(p.body, 'Photo or video')
        from horsegpt.posts p join horsegpt.post_people w on w.post_id = p.id cross join lateral (select case w.part when 'speaker' then 'to talk on their live' when 'moderator' then 'to help with their live chat' else 'to share a post' end as what,
             case w.said when 'yes' then ' (said yes)' when 'no' then ' (said no)' else ' (no answer yet)' end as answer) k
       where p.author = p_teen and w.part in ('speaker', 'moderator', 'coauthor')
      union all
      select 'part_received', w.added_at, p.id, case when p.as_profile is null and not horsegpt.post_nameless(p.id) then horsegpt.safe_name(p.author) else horsegpt.post_by(p) end || ', ' || k.what || k.answer || ': ' || coalesce(p.body, 'Photo or video')
        from horsegpt.post_people w join horsegpt.posts p on p.id = w.post_id cross join lateral (select case w.part when 'speaker' then 'to talk on a live' when 'moderator' then 'to help with a live chat' else 'to share a post' end as what,
             case w.said when 'yes' then ' (said yes)' when 'no' then ' (said no)' else ' (no answer yet)' end as answer) k
       where w.user_id = p_teen and p.author <> p_teen and w.part in ('speaker', 'moderator', 'coauthor')
      union all
      select case when n.author = p_teen then 'note' else 'note_received' end, n.created_at, n.post_id, n.body || coalesce(' ' || n.source_url, '')
        from horsegpt.post_notes n join horsegpt.posts p on p.id = n.post_id where p_teen in (n.author, p.author)
     ) x) y where y.nth <= v_n order by y.at desc;
end $$;

-- Comments, as they were; a post without a name marks nobody as its writer.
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
           'poster', c.author = p.author and p.as_profile is null and not horsegpt.post_nameless(p.id), 'poster_likes', exists (select 1 from horsegpt.comment_likes l where l.comment_id = c.id and l.user_id = p.author))
    from seen c join top t on t.id = coalesce(c.parent_id, c.id) join horsegpt.posts p on p.id = p_post cross join me
   where t.nth <= greatest(1, least(coalesce(p_limit, 50), 500))
   order by t.nth, c.parent_id is not null, c.created_at;
$function$;

create or replace function horsegpt.link_list(p_owner uuid, p_page uuid default null)
returns table (id uuid, kind text, label text, url text) language sql stable security definer set search_path = '' as $$
  select l.id, l.kind, l.label, l.url from horsegpt.social_links l where horsegpt.is_member() and horsegpt.account_active(l.owner_id) and not horsegpt.blocked_either(l.owner_id)
     and case when p_page is null then l.owner_id = p_owner and l.profile_id is null else l.profile_id = p_page and horsegpt.social_page_visible(p_page) end order by l.place, l.label;
$$;

-- Public check-ins and shows inside the box on the screen. A check-in shows to about a mile: the box is held against that place too, so a small box never finds the spot. A member under the age set in Admin never shows on it to others.
create or replace function horsegpt.map_spots(p_south double precision, p_west double precision, p_north double precision, p_east double precision)
returns table (kind text, id uuid, name text, slug text, lat double precision, lng double precision, on_day date, posts integer) language sql stable security definer set search_path = '' as $$
  (select 'post', (array_agg(p.id order by p.created_at desc))[1], coalesce(max(p.place), 'A check-in'), null::text, r.lat, r.lng, max(p.created_at)::date, count(*)::int
    from horsegpt.post_extras x join horsegpt.posts p on p.id = x.post_id join horsegpt.accounts a on a.user_id = p.author
    cross join lateral (select round(x.lat::numeric, 2)::double precision as lat, round(x.lng::numeric, 2)::double precision as lng) r
   where horsegpt.is_member() and x.lat between p_south - 1 and p_north + 1 and r.lat between p_south and p_north and r.lng between p_west and p_east and p.kind = 'post' and p.state = 'live' and p.hidden_at is null and p.group_id is null
     and coalesce(p.circle, p.audience) = 'everyone' and p.created_at > now() - interval '1 day' * horsegpt.setting_int('feed_look_back_days', 30)
     and (p.author = (select auth.uid()) or ((not horsegpt.is_minor_account(p.author) or horsegpt.setting_int('checkin_map_min_age', 18) < 18) and ((a.adult_on is null and not horsegpt.is_minor_account(p.author)) or a.adult_on - interval '18 years' <= current_date - interval '1 year' * horsegpt.setting_int('checkin_map_min_age', 18)))) and horsegpt.test_row_visible(p.author) and horsegpt.post_open(p)
   group by r.lat, r.lng order by max(p.created_at) desc limit 300)
  union all
  (select 'event', e.id, e.name, e.slug, e.lat, e.lng, e.starts_on, 0 from horsegpt.events e
   where horsegpt.is_member() and e.lat between p_south and p_north and e.lng between p_west and p_east and coalesce(e.ends_on, e.starts_on) >= current_date and e.hidden_at is null and horsegpt.can_view_event(e.id)
   order by e.starts_on limit 300);
$$;
-- Everywhere I have checked in or shown. Only I see it.
create or replace function horsegpt.my_places()
returns table (kind text, id uuid, name text, lat double precision, lng double precision, on_day date) language sql stable security definer set search_path = '' as $$
  select 'post', p.id, coalesce(p.place, 'A check-in'), x.lat, x.lng, p.created_at::date from horsegpt.post_extras x join horsegpt.posts p on p.id = x.post_id where p.author = (select auth.uid()) and x.lat is not null and p.state = 'live'
  union all
  select distinct on (e.id) 'event', e.id, e.name, e.lat, e.lng, e.starts_on from horsegpt.app_runs r join horsegpt.events e on e.id = r.event_id where r.owner_id = (select auth.uid()) and e.lat is not null
  order by 6 desc limit 1000;
$$;

-- Shows, check-ins and pages near the member's own state this week: what Near me opens with. Miles count once the phone says where it is.
create or replace function horsegpt.near_now(p_lat double precision default null, p_lng double precision default null)
returns table (id uuid, name text, slug text, city text, state text, starts_on date, ends_on date, miles integer, friends integer) language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.slug, e.city, e.state, e.starts_on, e.ends_on, d.miles::int,
         (select count(*)::int from horsegpt.event_rsvps r where r.event_id = e.id and horsegpt.are_friends((select auth.uid()), r.user_id))
    from horsegpt.events e cross join lateral (select case when p_lat is not null and e.lat is not null then 3959 * 2 * asin(least(1, sqrt(power(sin(radians(e.lat - p_lat) / 2), 2)
      + cos(radians(p_lat)) * cos(radians(e.lat)) * power(sin(radians(e.lng - p_lng) / 2), 2)))) end as miles) d
   where horsegpt.is_member() and coalesce(e.ends_on, e.starts_on) >= current_date and e.starts_on <= current_date + 7 and e.hidden_at is null and horsegpt.can_view_event(e.id)
     and case when d.miles is not null then d.miles <= horsegpt.setting_int('local_miles', 50) else e.state = (select a.residence_state from horsegpt.accounts a where a.user_id = (select auth.uid())) end
   order by e.starts_on, d.miles nulls last limit 50;
$$;

-- Things worth a post, from my own records: a new horse, a new foal, a horse's birthday, a year of being friends. Offered, never posted.
create or replace function horsegpt.life_moments()
returns table (kind text, name text, ref uuid, years integer) language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id), h as (select a.* from horsegpt.animals a, me where horsegpt.is_member() and a.owner_id = me.id and a.hidden_at is null)
  select 'foal', h.name, h.id, 0 from h where h.foaled_on > current_date - horsegpt.setting_int('life_days', 30)
  union all select 'horse', h.name, h.id, 0 from h where h.created_at > now() - interval '1 day' * horsegpt.setting_int('life_days', 30) and (h.foaled_on is null or h.foaled_on <= current_date - horsegpt.setting_int('life_days', 30))
  union all select 'birthday', h.name, h.id, extract(year from age(current_date, h.foaled_on))::int from h where to_char(h.foaled_on, 'MMDD') = to_char(current_date, 'MMDD') and h.foaled_on < current_date - 300
  union all select 'friends', coalesce(horsegpt.display_name(f.target_id), 'Member'), f.target_id, extract(year from age(current_date, f.created_at::date))::int from horsegpt.follows f, me where f.follower = me.id and f.target_kind = 'member'
     and to_char(f.created_at, 'MMDD') = to_char(current_date, 'MMDD') and f.created_at < now() - interval '300 days' and horsegpt.are_friends(me.id, f.target_id) and horsegpt.account_active(f.target_id)
  limit 10;
$$;

create or replace function horsegpt.my_time()
returns table (on_day date, seconds integer, streak integer) language sql stable security definer set search_path = '' as $$
  with d as (select x.on_day, x.seconds, x.on_day - (row_number() over (order by x.on_day))::int as run from horsegpt.social_days x where x.user_id = (select auth.uid()))
  select d.on_day, d.seconds, (select count(*)::int from d r where r.run = (select l.run from d l where l.on_day >= current_date - 1 order by l.on_day desc limit 1)) from d where d.on_day > current_date - 7 order by 1 desc;
$$;

-- My data: what posts carry goes in the download too.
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
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'))
  -- What posts carry, and what goes on around them.
  || jsonb_build_object(
    'post_extras', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.post_extras x join horsegpt.posts p on p.id = x.post_id where p.author = v_me), '[]'),
    'lives', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.post_lives x join horsegpt.posts p on p.id = x.post_id where p.author = v_me), '[]'),
    'post_sets', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id' || jsonb_build_object('posts', (select jsonb_agg(i.post_id) from horsegpt.post_set_items i where i.set_id = x.id))) from horsegpt.post_sets x where x.owner_id = v_me), '[]'),
    'shared_folders_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.post_set_people x where x.user_id = v_me), '[]'),
    'post_parts', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.post_people x where x.user_id = v_me), '[]'),
    'friend_requests', coalesce((select jsonb_agg(jsonb_build_object('by_me', x.from_id = v_me, 'other', horsegpt.display_name(case when x.from_id = v_me then x.to_id else x.from_id end), 'at', x.asked_at, 'answered', case when x.answered = 'yes' or x.to_id = v_me then x.answered end)) from horsegpt.friend_asks x where v_me in (x.from_id, x.to_id)), '[]'),
    'post_notes', coalesce((select jsonb_agg(to_jsonb(x) - 'author') from horsegpt.post_notes x where x.author = v_me), '[]'),
    'post_note_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.post_note_votes x where x.user_id = v_me), '[]'),
    'post_boosts', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.post_boosts x where x.user_id = v_me), '[]'),
    'page_links', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.social_links x where x.owner_id = v_me), '[]'),
    'feed_time', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_days x where x.user_id = v_me), '[]'));
end $function$;

revoke all on function horsegpt.pays_member(uuid, uuid), horsegpt.post_pays(horsegpt.posts, uuid), horsegpt.post_by(horsegpt.posts), horsegpt.post_nameless(uuid), horsegpt.group_members_pay(), horsegpt.live_state(horsegpt.post_lives), horsegpt.set_part(uuid), horsegpt.set_open(uuid), horsegpt.note_shows(horsegpt.post_notes), horsegpt.note_ok(horsegpt.posts), horsegpt.guardian_feed_activity(uuid, integer),
  horsegpt.post_more(uuid), horsegpt.membership_card(uuid), horsegpt.set_cards(text, uuid, uuid), horsegpt.my_friend_asks(), horsegpt.note_cards(uuid), horsegpt.link_list(uuid, uuid),
  horsegpt.map_spots(double precision, double precision, double precision, double precision), horsegpt.my_places(), horsegpt.near_now(double precision, double precision), horsegpt.life_moments(), horsegpt.my_time()
  from public, anon, authenticated;
grant execute on function horsegpt.membership_card(uuid), horsegpt.set_cards(text, uuid, uuid), horsegpt.my_friend_asks(), horsegpt.note_cards(uuid), horsegpt.link_list(uuid, uuid),
  horsegpt.map_spots(double precision, double precision, double precision, double precision), horsegpt.my_places(), horsegpt.near_now(double precision, double precision), horsegpt.life_moments(), horsegpt.my_time(), horsegpt.guardian_feed_activity(uuid, integer)
  to authenticated, service_role;
