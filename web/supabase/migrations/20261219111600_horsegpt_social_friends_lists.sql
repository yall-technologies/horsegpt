-- Corral W32 (Phase 3 Track A), S17: friends, Inner Circle and lists.
--   friendships (a request, then accepted; either side can end it), member_lists (one Inner Circle, one
--   Favorites, any number of custom lists) and list_members. A post can be friends only (posts.friends_only)
--   or for one of my lists (posts.share_list); both columns were added in 20261219111030 so the public door
--   leaves those posts out. New feed views: friends, favorites and one list (social_posts scopes).
--   social_feed_ok and social_scope_ok are small hooks the feed calls, so later steps change only them.
--   Friend requests have an Admin switch (social_friends); lists always work.
-- Additive only. Undo: supabase/undo/UNDO_20261219111600_*.sql.

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_friends', true, false, 'Friend requests. Off: follow only; friends already made stay.')
on conflict (key) do nothing;

create table horsegpt.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null default auth.uid() references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (requester <> addressee)
);
create unique index friendships_pair on horsegpt.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee on horsegpt.friendships (addressee, status);
create table horsegpt.member_lists (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'custom' check (kind in ('inner_circle', 'favorites', 'custom')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index member_lists_one_special on horsegpt.member_lists (owner, kind) where kind <> 'custom';
create table horsegpt.list_members (
  list_id uuid not null references horsegpt.member_lists (id) on delete cascade,
  member uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (list_id, member)
);
create index list_members_member on horsegpt.list_members (member);
alter table horsegpt.posts add constraint posts_share_list_fkey foreign key (share_list) references horsegpt.member_lists (id);
grant insert (friends_only, share_list) on horsegpt.posts to authenticated;
grant update (friends_only, share_list) on horsegpt.posts to authenticated;

alter table horsegpt.friendships enable row level security;
alter table horsegpt.member_lists enable row level security;
alter table horsegpt.list_members enable row level security;
grant select, insert, update, delete on horsegpt.friendships to authenticated;
grant select, insert, update, delete on horsegpt.member_lists to authenticated;
grant select, insert, delete on horsegpt.list_members to authenticated;

create policy friendships_select on horsegpt.friendships for select to authenticated
  using ((select auth.uid()) in (requester, addressee));
create policy friendships_insert on horsegpt.friendships for insert to authenticated
  with check (requester = (select auth.uid()) and horsegpt.is_member() and not horsegpt.blocked_either(addressee));
create policy friendships_update on horsegpt.friendships for update to authenticated
  using (addressee = (select auth.uid())) with check (addressee = (select auth.uid()));
create policy friendships_delete on horsegpt.friendships for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));
create policy member_lists_owner on horsegpt.member_lists for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy list_members_owner on horsegpt.list_members for all to authenticated
  using (exists (select 1 from horsegpt.member_lists l where l.id = list_id and l.owner = (select auth.uid())))
  with check (exists (select 1 from horsegpt.member_lists l where l.id = list_id and l.owner = (select auth.uid())));

create function horsegpt.friendship_rules() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_friends'), true) then
      raise exception 'HG_OFF: friend requests are switched off' using errcode = '22023';
    end if;
    new.status := 'pending';
    new.accepted_at := null;
    return new;
  end if;
  if new.requester <> old.requester or new.addressee <> old.addressee then
    raise exception 'HG_NOT_YOURS: a request can only be answered' using errcode = '42501';
  end if;
  if new.status = 'accepted' and old.status <> 'accepted' then new.accepted_at := now(); end if;
  return new;
end;
$$;
alter function horsegpt.friendship_rules() owner to postgres;
create trigger friendship_rules before insert or update on horsegpt.friendships
  for each row execute function horsegpt.friendship_rules();

-- A list post can only use the poster's own list.
create function horsegpt.posts_share_rules() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.share_list is not null and not exists (
    select 1 from horsegpt.member_lists l where l.id = new.share_list and l.owner = new.author) then
    raise exception 'HG_NOT_YOURS: pick one of your own lists' using errcode = '42501';
  end if;
  return new;
end;
$$;
alter function horsegpt.posts_share_rules() owner to postgres;
create trigger posts_share_rules before insert or update of share_list on horsegpt.posts
  for each row execute function horsegpt.posts_share_rules();

create function horsegpt.are_friends(p_a uuid, p_b uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.friendships f where f.status = 'accepted'
    and least(f.requester, f.addressee) = least(p_a, p_b) and greatest(f.requester, f.addressee) = greatest(p_a, p_b));
$$;
alter function horsegpt.are_friends(uuid, uuid) owner to postgres;
grant execute on function horsegpt.are_friends(uuid, uuid) to authenticated;

-- Friends-only and list posts: the poster, or a friend, or someone on the list. The row form serves the
-- table rule (it must not look the post up, so a new post can be read back); the id form serves functions.
create function horsegpt.post_share_row_ok(p_author uuid, p_friends boolean, p_list uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select p_author = (select auth.uid()) or horsegpt.is_admin()
      or ((not p_friends or horsegpt.are_friends(p_author, (select auth.uid())))
          and (p_list is null or exists (select 1 from horsegpt.list_members m where m.list_id = p_list and m.member = (select auth.uid()))));
$$;
alter function horsegpt.post_share_row_ok(uuid, boolean, uuid) owner to postgres;
grant execute on function horsegpt.post_share_row_ok(uuid, boolean, uuid) to authenticated;
create function horsegpt.post_share_ok(p_post uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
    and horsegpt.post_share_row_ok(p.author, p.friends_only, p.share_list));
$$;
alter function horsegpt.post_share_ok(uuid) owner to postgres;
grant execute on function horsegpt.post_share_ok(uuid) to authenticated;
create policy posts_share_narrow on horsegpt.posts as restrictive for select to authenticated
  using (horsegpt.post_share_row_ok(author, friends_only, share_list));

-- Feed hooks. W32: the share rule; later steps add their own checks here.
create function horsegpt.social_feed_ok(p_post uuid, p_author uuid, p_scope text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.post_share_ok(p_post);
$$;
alter function horsegpt.social_feed_ok(uuid, uuid, text) owner to postgres;
grant execute on function horsegpt.social_feed_ok(uuid, uuid, text) to authenticated;
create function horsegpt.social_scope_ok(p_scope text, p_post uuid, p_author uuid, p_ref uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select case p_scope
    when 'friends' then horsegpt.are_friends(p_author, (select auth.uid()))
    when 'favorites' then exists (select 1 from horsegpt.member_lists l join horsegpt.list_members m on m.list_id = l.id
                                  where l.owner = (select auth.uid()) and l.kind = 'favorites' and m.member = p_author)
    when 'list' then exists (select 1 from horsegpt.member_lists l join horsegpt.list_members m on m.list_id = l.id
                             where l.id = p_ref and l.owner = (select auth.uid()) and m.member = p_author)
    else false end;
$$;
alter function horsegpt.social_scope_ok(text, uuid, uuid, uuid) owner to postgres;
grant execute on function horsegpt.social_scope_ok(text, uuid, uuid, uuid) to authenticated;

CREATE OR REPLACE FUNCTION horsegpt.can_see_post(p_post uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
                 and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at))
     and horsegpt.post_share_ok(p_post);
$function$;

CREATE OR REPLACE FUNCTION horsegpt.social_post_seen(p_post uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
    and (p.author = (select auth.uid())
         or (p.deleted_at is null and p.status = 'live' and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at))))
     and horsegpt.post_share_ok(p_post);
$function$;

-- The feed: same body as 20261219111400 plus the two hooks.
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
    and horsegpt.social_feed_ok(p.id, p.author, p_scope)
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
      else horsegpt.social_scope_ok(p_scope, p.id, p.author, p_post) end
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
