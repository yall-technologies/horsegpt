-- HorseGPT wave 5: social screens on the live social backend (2026-12-17).
-- Adds only read helpers the screens need and the "Who has me" opt-out. No new tables.
-- Builds on 20261216140000_horsegpt_profiles_social.sql (posts, post_tags, post_comments, post_reactions, follows,
-- mutes, notifications, notification_prefs, contact_optouts, dm_* in the lockbox, private notes).
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   * One function lists posts for the feed ("Following" or "Everyone"), one post, or one member's posts, with the
--     author's shown name, tags, comment and reaction counts and why it is in your feed. It uses the same "who can
--     see a post" rule as the database (audience, blocks, hidden posts, frozen accounts) and leaves out people and
--     pages you muted. When an admin hid your own post, you see that it is hidden and which rule it broke.
--   * Comments with the writer's shown name; notifications with who did it; a conversation header (who it is with,
--     whether you follow each other, whether you can still write, and when they last read it).
--   * How you and another member are linked (follow, mute, block, can message, and the under-18 messaging rule).
--   * Followers and following lists (private follows and blocked members left out; riders under 18 only shown to
--     people they are connected to), your mute list with names.
--   * "Who has me" (SOC-12): which farms and businesses list you as a client, and one switch to opt out of all of
--     them. Opting out removes you from those client lists and stops new ones being added.
--
-- UNDO (run as the database owner)
--   drop trigger if exists org_members_contact_optout on horsegpt.org_members;
--   drop trigger if exists barn_members_contact_optout on horsegpt.barn_members;
--   drop function if exists horsegpt.social_page_visible(uuid), horsegpt.social_animal_visible(uuid),
--     horsegpt.social_hidden_reason(text, uuid, uuid), horsegpt.social_posts(text, timestamptz, int, uuid, uuid),
--     horsegpt.social_comments(uuid, int), horsegpt.social_notifications(int), horsegpt.social_relation(uuid),
--     horsegpt.social_follow_list(uuid, text, int), horsegpt.social_my_mutes(), horsegpt.dm_thread_card(uuid),
--     horsegpt.who_has_me(), horsegpt.contact_optout_set(boolean), horsegpt.guard_contact_optout() cascade;

-- ---------------------------------------------------------------------------
-- small helpers (same rules as the profiles / animals read policies)
-- ---------------------------------------------------------------------------
create or replace function horsegpt.social_page_visible(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.profiles p
    where p.id = p_profile and horsegpt.is_member()
      and (p.owner_id = (select auth.uid())
           or (p.hidden_at is null and not horsegpt.blocked_either(p.owner_id) and horsegpt.account_active(p.owner_id)
               and (p.visibility = 'members' or (p.visibility = 'team' and horsegpt.is_team_member(p.id))))));
$$;

create or replace function horsegpt.social_animal_visible(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.animals an
    where an.id = p_animal and horsegpt.is_member()
      and (an.owner_id = (select auth.uid())
           or (an.visibility = 'members' and an.hidden_at is null and not horsegpt.blocked_either(an.owner_id))));
$$;

-- Why an admin hid a post or comment (the report reason), for its own author only. Null for anyone else.
create or replace function horsegpt.social_hidden_reason(p_kind text, p_id uuid, p_author uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_author = (select auth.uid()) then coalesce(
    (select r.reason from horsegpt.reports r
      where r.target_kind = p_kind and r.target_id = p_id and r.status = 'hidden'
      order by r.resolved_at desc nulls last limit 1),
    (select r.reason from horsegpt.reports r
      where r.target_kind = 'member' and r.target_id = p_author and r.status = 'hidden'
      order by r.resolved_at desc nulls last limit 1),
    'other') end;
$$;

-- ---------------------------------------------------------------------------
-- posts for the screens
--   p_scope: 'following' (like my_feed), 'everyone' (every post you may see), 'post' (one post, p_post),
--            'author' (posts by p_author, newest first)
-- ---------------------------------------------------------------------------
create or replace function horsegpt.social_posts(p_scope text, p_before timestamptz default null, p_limit int default 20,
  p_post uuid default null, p_author uuid default null)
returns table (id uuid, author uuid, author_name text, author_member_no bigint, mine boolean, body text, media text[],
               audience text, team_profile_id uuid, team_name text, share_kind text, share_ref uuid, share_snapshot jsonb,
               created_at timestamptz, comments int, reactions jsonb, my_reaction text, tags jsonb, reason text,
               hidden boolean, hidden_reason text)
language sql stable security definer set search_path = '' as $$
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
$$;

-- Comments on a post you can see, oldest first, with the writer's shown name.
create or replace function horsegpt.social_comments(p_post uuid, p_limit int default 50)
returns table (id uuid, post_id uuid, author uuid, author_name text, author_member_no bigint, body text, created_at timestamptz,
               mine boolean, hidden boolean, hidden_reason text)
language sql stable security definer set search_path = '' as $$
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
$$;

-- In-app notifications with who did it (blocked members' names left out).
create or replace function horsegpt.social_notifications(p_limit int default 60)
returns table (id uuid, category text, kind text, title text, body text, link text, actor_name text, actor_member_no bigint,
               created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, n.category, n.kind, n.title, n.body, n.link,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.display_name(n.actor) end,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.member_no_of(n.actor) end,
         n.created_at, n.read_at
  from horsegpt.notifications n
  where n.user_id = (select auth.uid()) and n.show_in_app and horsegpt.is_member()
  order by n.created_at desc
  limit greatest(1, least(coalesce(p_limit, 60), 200));
$$;

-- How the signed-in member and p_user are linked. can_message is dm_can_message's answer
-- ('ok', 'youth_rule', 'unavailable', 'self', 'signed_out'). A private follow of you is not shown.
create or replace function horsegpt.social_relation(p_user uuid)
returns table (i_follow boolean, follows_me boolean, muted boolean, blocked boolean, can_message text)
language sql stable security definer set search_path = '' as $$
  select horsegpt.follows_member((select auth.uid()), p_user),
         exists (select 1 from horsegpt.follows f where f.follower = p_user and f.target_kind = 'member'
                 and f.target_id = (select auth.uid()) and not f.is_private),
         exists (select 1 from horsegpt.mutes m where m.muter = (select auth.uid()) and m.target_kind = 'member' and m.target_id = p_user),
         horsegpt.blocked_by_me(p_user),
         horsegpt.dm_can_message(p_user)
  where horsegpt.is_member() and horsegpt.is_account(p_user);
$$;

-- Followers / following of a member. Private follows show only to the follower; riders under 18 show only to people
-- they are connected to; nothing when either side blocked the other.
create or replace function horsegpt.social_follow_list(p_user uuid, p_which text, p_limit int default 200)
returns table (kind text, id uuid, name text, member_no bigint, slug text, followed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id)
  select x.kind, x.id, x.name, x.member_no, x.slug, x.followed_at from (
    -- followers: members who follow p_user
    select 'member'::text as kind, f.follower as id, horsegpt.display_name(f.follower) as name,
           horsegpt.member_no_of(f.follower) as member_no, null::text as slug, f.created_at as followed_at
    from horsegpt.follows f, me
    where p_which = 'followers' and f.target_kind = 'member' and f.target_id = p_user
      and (not f.is_private or f.follower = me.id)
      and horsegpt.account_active(f.follower) and not horsegpt.blocked_either(f.follower)
      and (f.follower = me.id or not horsegpt.is_minor_account(f.follower) or horsegpt.is_connected(me.id, f.follower))
    union all
    -- following: members
    select 'member', f.target_id, horsegpt.display_name(f.target_id), horsegpt.member_no_of(f.target_id), null, f.created_at
    from horsegpt.follows f, me
    where p_which = 'following' and f.follower = p_user and f.target_kind = 'member'
      and (not f.is_private or p_user = me.id)
      and horsegpt.account_active(f.target_id) and not horsegpt.blocked_either(f.target_id)
      and (f.target_id = me.id or not horsegpt.is_minor_account(f.target_id) or horsegpt.is_connected(me.id, f.target_id))
    union all
    -- following: pages
    select 'profile', pr.id, pr.name, null, pr.slug, f.created_at
    from horsegpt.follows f join horsegpt.profiles pr on pr.id = f.target_id, me
    where p_which = 'following' and f.follower = p_user and f.target_kind = 'profile'
      and (not f.is_private or p_user = me.id) and horsegpt.social_page_visible(pr.id) and not pr.is_minor
    union all
    -- following: horses
    select 'animal', an.id, an.name, null, null, f.created_at
    from horsegpt.follows f join horsegpt.animals an on an.id = f.target_id, me
    where p_which = 'following' and f.follower = p_user and f.target_kind = 'animal'
      and (not f.is_private or p_user = me.id) and horsegpt.social_animal_visible(an.id)
  ) x, me
  where horsegpt.is_member() and horsegpt.account_active(p_user) and not horsegpt.blocked_either(p_user)
    and (p_user = me.id or not horsegpt.is_minor_account(p_user) or horsegpt.is_connected(me.id, p_user))
  order by x.followed_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

-- Your mutes with names, for the Safety screen.
create or replace function horsegpt.social_my_mutes()
returns table (target_kind text, target_id uuid, name text, member_no bigint, slug text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.target_kind, m.target_id,
         case m.target_kind when 'member' then coalesce(horsegpt.display_name(m.target_id), 'A member')
              else coalesce((select p.name from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)), 'A page') end,
         case when m.target_kind = 'member' then horsegpt.member_no_of(m.target_id) end,
         case when m.target_kind = 'profile' then (select p.slug from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)) end,
         m.created_at
  from horsegpt.mutes m
  where m.muter = (select auth.uid()) and horsegpt.is_member()
  order by m.created_at desc limit 500;
$$;

-- One conversation's header, for a member of the thread only.
create or replace function horsegpt.dm_thread_card(p_thread uuid)
returns table (thread_id uuid, other_id uuid, other_name text, other_member_no bigint, i_follow boolean, follows_me boolean,
               blocked boolean, can_message text, other_read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, o.uid, coalesce(horsegpt.display_name(o.uid), 'Member'), horsegpt.member_no_of(o.uid),
         horsegpt.follows_member((select auth.uid()), o.uid), horsegpt.follows_member(o.uid, (select auth.uid())),
         horsegpt.blocked_by_me(o.uid), horsegpt.dm_can_message(o.uid),
         case when not horsegpt.blocked_either(o.uid) then o.last_read_at end
  from horsegpt_lockbox.dm_threads t
  join horsegpt_lockbox.dm_members me on me.thread_id = t.id and me.link_id = horsegpt_lockbox.my_link()
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where t.id = p_thread and horsegpt.is_member();
$$;

-- ---------------------------------------------------------------------------
-- WHO HAS ME (SOC-12): farms and businesses that list the member, and opt out of all client lists.
-- ---------------------------------------------------------------------------
create or replace function horsegpt.who_has_me()
returns table (source text, page_id uuid, page_name text, page_slug text, role text, since timestamptz, opted_out boolean)
language sql stable security definer set search_path = '' as $$
  select x.source, x.page_id, p.name, p.slug, x.role, x.since,
         exists (select 1 from horsegpt.contact_optouts o where o.user_id = (select auth.uid()) and o.all_businesses)
  from (
    select 'team'::text as source, m.profile_id as page_id, m.role, m.created_at as since
      from horsegpt.org_members m where m.user_id = (select auth.uid())
    union all
    select 'barn', b.barn_id, b.role, b.invited_at
      from horsegpt.barn_members b where b.user_id = (select auth.uid()) and b.removed_at is null
  ) x join horsegpt.profiles p on p.id = x.page_id
  where horsegpt.is_member()
  order by x.since desc limit 500;
$$;

-- Opt out of (true) or back into (false) being listed as a client by any business. Opting out takes the member off
-- every client list now; staff, vet and manager places stay (those are jobs, not contact lists). Returns rows removed.
create or replace function horsegpt.contact_optout_set(p_on boolean)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n int := 0; v_k int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(p_on, false) then
    insert into horsegpt.contact_optouts (user_id, all_businesses) values (v_me, true)
    on conflict (user_id) do update set all_businesses = true, opted_out_at = now();
    delete from horsegpt.org_members m where m.user_id = v_me and m.role = 'client';
    get diagnostics v_k = row_count; v_n := v_n + v_k;
    update horsegpt.barn_members b set removed_at = now() where b.user_id = v_me and b.role = 'client' and b.removed_at is null;
    get diagnostics v_k = row_count; v_n := v_n + v_k;
  else
    delete from horsegpt.contact_optouts o where o.user_id = v_me;
  end if;
  return v_n;
end $$;

-- New client listings are refused for members who opted out.
create or replace function horsegpt.guard_contact_optout()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_new_listing boolean;
begin
  if new.role <> 'client'
     or not exists (select 1 from horsegpt.contact_optouts o where o.user_id = new.user_id and o.all_businesses) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    v_new_listing := true;
  else
    v_new_listing := old.role is distinct from new.role
      or ((to_jsonb(old) ->> 'removed_at') is not null and (to_jsonb(new) ->> 'removed_at') is null);
  end if;
  if v_new_listing then
    raise exception 'HG_CONTACT_OPTOUT: this member has opted out of business contact lists' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_members_contact_optout on horsegpt.org_members;
create trigger org_members_contact_optout before insert or update on horsegpt.org_members
  for each row execute function horsegpt.guard_contact_optout();
drop trigger if exists barn_members_contact_optout on horsegpt.barn_members;
create trigger barn_members_contact_optout before insert or update on horsegpt.barn_members
  for each row execute function horsegpt.guard_contact_optout();

-- ---------------------------------------------------------------------------
-- GRANTS
-- ---------------------------------------------------------------------------
revoke all on function horsegpt.social_page_visible(uuid), horsegpt.social_animal_visible(uuid),
  horsegpt.social_hidden_reason(text, uuid, uuid), horsegpt.social_posts(text, timestamptz, int, uuid, uuid),
  horsegpt.social_comments(uuid, int), horsegpt.social_notifications(int), horsegpt.social_relation(uuid),
  horsegpt.social_follow_list(uuid, text, int), horsegpt.social_my_mutes(), horsegpt.dm_thread_card(uuid),
  horsegpt.who_has_me(), horsegpt.contact_optout_set(boolean), horsegpt.guard_contact_optout()
  from public, anon;
grant execute on function horsegpt.social_page_visible(uuid), horsegpt.social_animal_visible(uuid),
  horsegpt.social_posts(text, timestamptz, int, uuid, uuid), horsegpt.social_comments(uuid, int),
  horsegpt.social_notifications(int), horsegpt.social_relation(uuid), horsegpt.social_follow_list(uuid, text, int),
  horsegpt.social_my_mutes(), horsegpt.dm_thread_card(uuid), horsegpt.who_has_me(), horsegpt.contact_optout_set(boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- SAFETY EPILOGUE: this file creates no tables. Re-assert the rules on the tables the screens touch.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['posts', 'post_tags', 'post_comments', 'post_reactions', 'follows', 'mutes', 'notifications',
                           'notification_prefs', 'contact_optouts', 'blocks', 'reports'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
    execute format('revoke all on horsegpt.%I from anon', t);
  end loop;
end $$;
