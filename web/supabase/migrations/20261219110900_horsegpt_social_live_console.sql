-- Corral W20 + W21 (Phase 3 Track A), SO-24 / SO-25 / S10: live streams, podcasts, communities, scheduled posts.
--   Streams: a member schedules or starts a live stream and gives its https watch address (any streaming service; a
--   built-in streaming provider is added when Kinnon picks one). Off when Admin switches social_live off.
--   Podcasts: episodes with an https audio address. Communities: free ones anyone joins; paid ones carry a Plans and
--   Billing product id and open through checkout there (platform cut: setting social_community_platform_cut_pct).
--   Joining a community shares contact like a follow (same default setting, same opt-out).
--   Scheduled posts (content console): written ahead, published when due by the server (service key).
--   Everything starts at the Admin's default audience (Public).
-- Additive only. Undo: supabase/undo/UNDO_20261219110900_*.sql.

create function horsegpt.social_item_audience_default() returns text
  language sql stable security definer set search_path = '' as $$
  select case horsegpt.social_audience_default('post') when 'members' then 'members' when 'followers' then 'followers' else 'public' end;
$$;
alter function horsegpt.social_item_audience_default() owner to postgres;

-- Can the caller see an item at this audience from this owner?
create function horsegpt.social_item_visible(p_owner uuid, p_audience text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid())
      or (p_audience = 'public' and not horsegpt.blocked_either(p_owner))
      or (p_audience = 'members' and horsegpt.is_member() and not horsegpt.blocked_either(p_owner))
      or (p_audience = 'followers' and horsegpt.follows_member((select auth.uid()), p_owner) and not horsegpt.blocked_either(p_owner));
$$;
alter function horsegpt.social_item_visible(uuid, text) owner to postgres;
grant execute on function horsegpt.social_item_visible(uuid, text) to anon, authenticated;

create table horsegpt.streams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  about text check (char_length(about) <= 1000),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended')),
  starts_at timestamptz not null default now(),
  ended_at timestamptz,
  playback_url text check (playback_url is null or (char_length(playback_url) <= 2048 and playback_url ~ '^https://[^ ]+$')),
  audience text not null default horsegpt.social_item_audience_default() check (audience in ('public', 'members', 'followers')),
  created_at timestamptz not null default now()
);
create index streams_status_starts on horsegpt.streams (status, starts_at desc);

create table horsegpt.podcast_episodes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_title text not null check (char_length(btrim(show_title)) between 2 and 120),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  about text check (char_length(about) <= 2000),
  audio_url text not null check (char_length(audio_url) <= 2048 and audio_url ~ '^https://[^ ]+$'),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  audience text not null default horsegpt.social_item_audience_default() check (audience in ('public', 'members', 'followers')),
  published_at timestamptz not null default now()
);
create index podcast_episodes_published on horsegpt.podcast_episodes (published_at desc);

create table horsegpt.communities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  about text check (char_length(about) <= 2000),
  price_ref text check (price_ref is null or char_length(price_ref) between 3 and 120),
  audience text not null default horsegpt.social_item_audience_default() check (audience in ('public', 'members', 'followers')),
  created_at timestamptz not null default now()
);

create table horsegpt.community_members (
  community_id uuid not null references horsegpt.communities (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'moderator', 'member')),
  share_contact boolean not null default horsegpt.social_setting_bool('social_share_contact_default'),
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

create table horsegpt.scheduled_posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  audience text not null default 'everyone' check (audience in ('everyone', 'followers', 'only_me')),
  post_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'posted', 'canceled', 'failed')),
  post_id uuid references horsegpt.posts (id) on delete set null,
  created_at timestamptz not null default now()
);
create index scheduled_posts_due on horsegpt.scheduled_posts (status, post_at);

alter table horsegpt.streams owner to postgres;
alter table horsegpt.podcast_episodes owner to postgres;
alter table horsegpt.communities owner to postgres;
alter table horsegpt.community_members owner to postgres;
alter table horsegpt.scheduled_posts owner to postgres;
alter table horsegpt.streams enable row level security;
alter table horsegpt.podcast_episodes enable row level security;
alter table horsegpt.communities enable row level security;
alter table horsegpt.community_members enable row level security;
alter table horsegpt.scheduled_posts enable row level security;
alter table horsegpt.streams force row level security;
alter table horsegpt.podcast_episodes force row level security;
alter table horsegpt.communities force row level security;
alter table horsegpt.community_members force row level security;
alter table horsegpt.scheduled_posts force row level security;
revoke all on horsegpt.streams, horsegpt.podcast_episodes, horsegpt.communities, horsegpt.community_members, horsegpt.scheduled_posts from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.streams, horsegpt.podcast_episodes, horsegpt.communities, horsegpt.scheduled_posts to authenticated;
grant select, delete on horsegpt.community_members to authenticated;
grant all on horsegpt.streams, horsegpt.podcast_episodes, horsegpt.communities, horsegpt.community_members, horsegpt.scheduled_posts to service_role;

create policy streams_read on horsegpt.streams for select to authenticated using (horsegpt.social_item_visible(owner_id, audience));
create policy streams_write on horsegpt.streams for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.social_switch_on('social_live'));
create policy podcast_episodes_read on horsegpt.podcast_episodes for select to authenticated using (horsegpt.social_item_visible(owner_id, audience));
create policy podcast_episodes_write on horsegpt.podcast_episodes for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy communities_read on horsegpt.communities for select to authenticated using (horsegpt.social_item_visible(owner_id, audience));
create policy communities_write on horsegpt.communities for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy community_members_read on horsegpt.community_members for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.communities c where c.id = community_id and c.owner_id = (select auth.uid())));
create policy community_members_leave on horsegpt.community_members for delete to authenticated
  using ((user_id = (select auth.uid()) and role <> 'owner') or exists (select 1 from horsegpt.communities c where c.id = community_id and c.owner_id = (select auth.uid()) and community_members.role <> 'owner'));
create policy scheduled_posts_own on horsegpt.scheduled_posts for all to authenticated
  using (author = (select auth.uid())) with check (author = (select auth.uid()) and horsegpt.is_member());

-- The community's owner is its first member.
create function horsegpt.community_owner_member() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.community_members (community_id, user_id, role, share_contact) values (new.id, new.owner_id, 'owner', false)
  on conflict do nothing;
  return null;
end $$;
alter function horsegpt.community_owner_member() owner to postgres;
create trigger communities_owner_member after insert on horsegpt.communities
  for each row execute function horsegpt.community_owner_member();

-- Join a free community I can see. Paid ones open through Plans and Billing checkout. Do-not-contact wins.
create function horsegpt.community_join(p_community uuid) returns void
  language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.communities%rowtype; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from horsegpt.communities where id = p_community;
  if not found or not horsegpt.social_item_visible(c.owner_id, c.audience) then raise exception 'HG_NOT_FOUND: no such community' using errcode = '22023'; end if;
  if c.price_ref is not null then raise exception 'HG_PAID: this community is paid; join through checkout' using errcode = '22023'; end if;
  insert into horsegpt.community_members (community_id, user_id, share_contact)
  values (c.id, v_me, horsegpt.social_setting_bool('social_share_contact_default')
                      and not exists (select 1 from horsegpt.contact_optouts o where o.user_id = v_me and o.all_businesses))
  on conflict do nothing;
end $$;
alter function horsegpt.community_join(uuid) owner to postgres;
revoke all on function horsegpt.community_join(uuid) from public, anon;
grant execute on function horsegpt.community_join(uuid) to authenticated;

-- Communities with member counts and whether I'm in.
create function horsegpt.community_list(p_limit integer default 50)
  returns table (id uuid, slug text, name text, about text, paid boolean, members integer, joined boolean, mine boolean)
  language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.about, c.price_ref is not null,
         (select count(*)::int from horsegpt.community_members m where m.community_id = c.id),
         exists (select 1 from horsegpt.community_members m where m.community_id = c.id and m.user_id = (select auth.uid())),
         c.owner_id = (select auth.uid())
  from horsegpt.communities c
  where horsegpt.is_member() and horsegpt.social_item_visible(c.owner_id, c.audience)
  order by c.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;
alter function horsegpt.community_list(integer) owner to postgres;
revoke all on function horsegpt.community_list(integer) from public, anon;
grant execute on function horsegpt.community_list(integer) to authenticated;

-- Content console: publish every scheduled post that is due (run by the server's timer with the service key).
create function horsegpt.social_publish_due(p_limit integer default 100) returns integer
  language plpgsql volatile security definer set search_path = '' as $$
declare r horsegpt.scheduled_posts%rowtype; v_post uuid; v_n int := 0;
begin
  for r in select * from horsegpt.scheduled_posts s where s.status = 'scheduled' and s.post_at <= now()
           order by s.post_at limit greatest(1, least(coalesce(p_limit, 100), 1000)) for update skip locked loop
    begin
      insert into horsegpt.posts (author, body, audience) values (r.author, r.body, r.audience) returning id into v_post;
      update horsegpt.scheduled_posts set status = 'posted', post_id = v_post where id = r.id;
      v_n := v_n + 1;
    exception when others then
      update horsegpt.scheduled_posts set status = 'failed' where id = r.id;
    end;
  end loop;
  return v_n;
end $$;
alter function horsegpt.social_publish_due(integer) owner to postgres;
revoke all on function horsegpt.social_publish_due(integer) from public, anon, authenticated;
grant execute on function horsegpt.social_publish_due(integer) to service_role;
