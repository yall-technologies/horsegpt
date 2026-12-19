-- Corral W40 (Phase 3 Track A), S24: creator earnings.
--   fan_club_tiers (a member's Fan Club levels; any price lives in Plans and Billing as price_ref, never here),
--   fan_members (who is in which level; a paid level is joined only by the server after Billing confirms it),
--   posts.fans_only (subscriber audience: a fans-only post is also members-only, so it never reaches the public door),
--   hype_events (fans boost a post a few free times a week: setting social_hype_free_per_week, starts 3; each hype
--   adds social_rank_hype points in For you), partnership_labels ("Paid partnership with ..."), post_affiliate_links
--   (Marketplace listing refs), creator_settings (gifts and Fan Club on or off per member) and creator_gifts (gifts and
--   tips hold only the Billing checkout id: no money amounts in the feed; the server writes the row after Billing says
--   it is paid). Each earning tool has an Admin switch.
-- Additive only. Undo: supabase/undo/UNDO_20261219112400_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_hype_free_per_week', '3'::jsonb, false, false, 'Free hypes each member can give in any 7 days.', 'integer', 0, 100, 'Creators: free hypes a week', 'Social', 'hypes'),
  ('social_rank_hype', '5'::jsonb, false, false, 'For you: points each hype from the last 7 days adds to a post.', 'integer', 0, 100, 'For you: hype weight', 'Social', 'points')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_fan_club', true, true, 'Fan Club levels and fans-only posts. Off: Fan Club hidden and joins refused.'),
  ('social_gifts', true, true, 'Gifts and tips on posts and lives through Plans and Billing. Off: gift buttons hidden.'),
  ('social_hype', true, false, 'Fans hype posts. Off: hype buttons hidden and new hypes refused.'),
  ('social_partnerships', true, false, 'Paid partnership labels on posts. Off: new labels refused.'),
  ('social_affiliate_links', true, true, 'Marketplace links on posts. Off: new links refused.')
on conflict (key) do nothing;

create table horsegpt.fan_club_tiers (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  perks text check (perks is null or char_length(perks) <= 1000),
  price_ref text check (price_ref is null or char_length(price_ref) between 3 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index fan_club_tiers_owner_idx on horsegpt.fan_club_tiers (owner);
create table horsegpt.fan_members (
  tier_id uuid not null references horsegpt.fan_club_tiers (id) on delete cascade,
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  billing_ref text check (billing_ref is null or char_length(billing_ref) between 3 and 120),
  started_at timestamptz not null default now(),
  ends_at timestamptz,
  primary key (tier_id, member)
);
create index fan_members_member_idx on horsegpt.fan_members (member);
alter table horsegpt.posts add column fans_only boolean not null default false;
grant insert (fans_only) on horsegpt.posts to authenticated;
grant update (fans_only) on horsegpt.posts to authenticated;

create table horsegpt.hype_events (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (post_id, member)
);
create index hype_events_member_idx on horsegpt.hype_events (member, at);
create table horsegpt.partnership_labels (
  post_id uuid primary key references horsegpt.posts (id) on delete cascade,
  sponsor_name text not null check (char_length(sponsor_name) between 1 and 120),
  sponsor_page uuid references horsegpt.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table horsegpt.post_affiliate_links (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  listing_ref text not null check (char_length(listing_ref) between 3 and 120),
  label text not null check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (post_id, listing_ref)
);
create table horsegpt.creator_settings (
  owner uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  gifts_on boolean not null default true,
  fan_club_on boolean not null default true,
  updated_at timestamptz not null default now()
);
create table horsegpt.creator_gifts (
  id uuid primary key default gen_random_uuid(),
  giver uuid not null references auth.users (id) on delete cascade,
  creator uuid not null references auth.users (id) on delete cascade,
  post_id uuid references horsegpt.posts (id) on delete set null,
  stream_id uuid references horsegpt.streams (id) on delete set null,
  billing_ref text not null unique check (char_length(billing_ref) between 3 and 120),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index creator_gifts_creator_idx on horsegpt.creator_gifts (creator, created_at desc);

-- Rules.
create function horsegpt.is_fan(p_creator uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.social_flag('social_fan_club') and exists (select 1 from horsegpt.fan_members m join horsegpt.fan_club_tiers t on t.id = m.tier_id
    where t.owner = p_creator and t.active and m.member = (select auth.uid()) and (m.ends_at is null or m.ends_at > now()));
$$;
alter function horsegpt.is_fan(uuid) owner to postgres;
grant execute on function horsegpt.is_fan(uuid) to authenticated;
create function horsegpt.post_fans_row_ok(p_author uuid, p_fans boolean) returns boolean
  language sql stable security definer set search_path = '' as $$
  select not p_fans or p_author = (select auth.uid()) or horsegpt.is_admin() or horsegpt.is_fan(p_author);
$$;
alter function horsegpt.post_fans_row_ok(uuid, boolean) owner to postgres;
grant execute on function horsegpt.post_fans_row_ok(uuid, boolean) to authenticated;
create policy posts_fans_gate on horsegpt.posts as restrictive for select to authenticated
  using (horsegpt.post_fans_row_ok(author, fans_only));
-- The share rule every feed and can_see_post already call now also holds back fans-only posts.
CREATE OR REPLACE FUNCTION horsegpt.post_share_ok(p_post uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
    and horsegpt.post_share_row_ok(p.author, p.friends_only, p.share_list)
    and horsegpt.post_fans_row_ok(p.author, p.fans_only));
$$;

create function horsegpt.posts_fans_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.fans_only then
    if not exists (select 1 from horsegpt.fan_club_tiers t where t.owner = new.author and t.active) then
      raise exception 'HG_NO_TIERS: set up a Fan Club level first' using errcode = '22023';
    end if;
    new.members_only := true;
  end if;
  return new;
end $$;
alter function horsegpt.posts_fans_rule() owner to postgres;
create trigger posts_fans_rule before insert or update of fans_only, members_only on horsegpt.posts
  for each row execute function horsegpt.posts_fans_rule();

create function horsegpt.fan_members_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare t horsegpt.fan_club_tiers;
begin
  select * into t from horsegpt.fan_club_tiers where id = new.tier_id;
  if not horsegpt.social_flag('social_fan_club') or not t.active
     or exists (select 1 from horsegpt.creator_settings s where s.owner = t.owner and not s.fan_club_on) then
    raise exception 'HG_OFF: this Fan Club is not open' using errcode = '22023';
  end if;
  if t.owner = new.member then raise exception 'HG_OWN_CLUB: this is your own Fan Club' using errcode = '22023'; end if;
  if t.price_ref is not null and (select auth.role()) is distinct from 'service_role' then
    raise exception 'HG_PAID: this level is paid; join through checkout' using errcode = '22023';
  end if;
  return new;
end $$;
alter function horsegpt.fan_members_rule() owner to postgres;
create trigger fan_members_rule before insert on horsegpt.fan_members for each row execute function horsegpt.fan_members_rule();

create function horsegpt.hype_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.social_flag('social_hype') then raise exception 'HG_OFF: hype is switched off' using errcode = '22023'; end if;
  if not horsegpt.can_see_post(new.post_id) then raise exception 'HG_NOT_YOURS: post not found' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.posts p where p.id = new.post_id and p.author = new.member) then
    raise exception 'HG_OWN_POST: you cannot hype your own post' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.hype_events h where h.member = new.member and h.at > now() - interval '7 days')
     >= coalesce(horsegpt.social_setting_int('social_hype_free_per_week'), 0) then
    raise exception 'HG_HYPE_LIMIT: no free hypes left this week' using errcode = '22023';
  end if;
  new.at := now();
  return new;
end $$;
alter function horsegpt.hype_rule() owner to postgres;
create trigger hype_rule before insert on horsegpt.hype_events for each row execute function horsegpt.hype_rule();

create function horsegpt.post_extra_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.social_flag(tg_argv[0]) then raise exception 'HG_OFF: switched off' using errcode = '22023'; end if;
  return new;
end $$;
alter function horsegpt.post_extra_rule() owner to postgres;
create trigger partnership_labels_rule before insert or update on horsegpt.partnership_labels
  for each row execute function horsegpt.post_extra_rule('social_partnerships');
create trigger post_affiliate_links_rule before insert on horsegpt.post_affiliate_links
  for each row execute function horsegpt.post_extra_rule('social_affiliate_links');

create function horsegpt.gifts_open(p_creator uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.social_flag('social_gifts')
     and coalesce((select s.gifts_on from horsegpt.creator_settings s where s.owner = p_creator), true);
$$;
alter function horsegpt.gifts_open(uuid) owner to postgres;
grant execute on function horsegpt.gifts_open(uuid) to authenticated, service_role;
create function horsegpt.creator_gift_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.gifts_open(new.creator) then raise exception 'HG_OFF: gifts are off for this member' using errcode = '22023'; end if;
  if new.giver = new.creator then raise exception 'HG_OWN_GIFT: you cannot gift yourself' using errcode = '22023'; end if;
  return new;
end $$;
alter function horsegpt.creator_gift_rule() owner to postgres;
create trigger creator_gift_rule before insert on horsegpt.creator_gifts for each row execute function horsegpt.creator_gift_rule();

-- Post extras for a page of posts: label, sponsor page, hype count, my hype, hype on, gifts open, fans only, links.
create function horsegpt.post_creator_bits(p_posts uuid[])
  returns table (post_id uuid, sponsor_name text, sponsor_page uuid, hypes integer, i_hyped boolean, hype_on boolean, gifts_open boolean, fans_only boolean, links jsonb)
  language sql stable security definer set search_path = '' as $$
  select p.id, l.sponsor_name, l.sponsor_page,
         (select count(*)::int from horsegpt.hype_events h where h.post_id = p.id),
         exists (select 1 from horsegpt.hype_events h where h.post_id = p.id and h.member = (select auth.uid())),
         horsegpt.social_flag('social_hype') and p.author <> (select auth.uid()),
         horsegpt.gifts_open(p.author) and p.author <> (select auth.uid()), p.fans_only,
         coalesce((select jsonb_agg(jsonb_build_object('ref', a.listing_ref, 'label', a.label) order by a.created_at)
                   from horsegpt.post_affiliate_links a where a.post_id = p.id), '[]'::jsonb)
  from horsegpt.posts p left join horsegpt.partnership_labels l on l.post_id = p.id
  where p.id = any (p_posts) and horsegpt.can_see_post(p.id);
$$;
alter function horsegpt.post_creator_bits(uuid[]) owner to postgres;
grant execute on function horsegpt.post_creator_bits(uuid[]) to authenticated;
-- My hypes left this week.
create function horsegpt.my_hypes_left() returns integer
  language sql stable security definer set search_path = '' as $$
  select greatest(coalesce(horsegpt.social_setting_int('social_hype_free_per_week'), 0)
    - (select count(*)::int from horsegpt.hype_events h where h.member = (select auth.uid()) and h.at > now() - interval '7 days'), 0);
$$;
alter function horsegpt.my_hypes_left() owner to postgres;
grant execute on function horsegpt.my_hypes_left() to authenticated;
-- Fan count per level for the level's owner.
create function horsegpt.my_fan_counts() returns table (tier_id uuid, fans integer)
  language sql stable security definer set search_path = '' as $$
  select t.id, (select count(*)::int from horsegpt.fan_members m where m.tier_id = t.id and (m.ends_at is null or m.ends_at > now()))
  from horsegpt.fan_club_tiers t where t.owner = (select auth.uid());
$$;
alter function horsegpt.my_fan_counts() owner to postgres;
grant execute on function horsegpt.my_fan_counts() to authenticated;

-- For you: topic weight (W33) plus recent hypes.
CREATE OR REPLACE FUNCTION horsegpt.social_rank_extra(p_post uuid, p_author uuid) returns numeric
  language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.social_setting_int('social_rank_topic'), 0) * horsegpt.topic_on(p_post, 'more')::int::numeric
       + coalesce(horsegpt.social_setting_int('social_rank_hype'), 0)
         * (select count(*) from horsegpt.hype_events h where h.post_id = p_post and h.at > now() - interval '7 days')::numeric;
$$;

-- Access.
alter table horsegpt.fan_club_tiers enable row level security;
alter table horsegpt.fan_members enable row level security;
alter table horsegpt.hype_events enable row level security;
alter table horsegpt.partnership_labels enable row level security;
alter table horsegpt.post_affiliate_links enable row level security;
alter table horsegpt.creator_settings enable row level security;
alter table horsegpt.creator_gifts enable row level security;
create policy fan_club_tiers_read on horsegpt.fan_club_tiers for select to authenticated
  using (owner = (select auth.uid()) or (active and horsegpt.social_flag('social_fan_club')));
create policy fan_club_tiers_write on horsegpt.fan_club_tiers for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy fan_members_read on horsegpt.fan_members for select to authenticated
  using (member = (select auth.uid()) or exists (select 1 from horsegpt.fan_club_tiers t where t.id = tier_id and t.owner = (select auth.uid())));
create policy fan_members_join on horsegpt.fan_members for insert to authenticated with check (member = (select auth.uid()));
create policy fan_members_leave on horsegpt.fan_members for delete to authenticated
  using (member = (select auth.uid()) or exists (select 1 from horsegpt.fan_club_tiers t where t.id = tier_id and t.owner = (select auth.uid())));
create policy hype_events_read on horsegpt.hype_events for select to authenticated using (horsegpt.can_see_post(post_id));
create policy hype_events_give on horsegpt.hype_events for insert to authenticated with check (member = (select auth.uid()));
create policy partnership_labels_read on horsegpt.partnership_labels for select to authenticated using (horsegpt.can_see_post(post_id));
create policy partnership_labels_write on horsegpt.partnership_labels for all to authenticated
  using (exists (select 1 from horsegpt.posts p where p.id = post_id and p.author = (select auth.uid())))
  with check (exists (select 1 from horsegpt.posts p where p.id = post_id and p.author = (select auth.uid())));
create policy post_affiliate_links_read on horsegpt.post_affiliate_links for select to authenticated using (horsegpt.can_see_post(post_id));
create policy post_affiliate_links_write on horsegpt.post_affiliate_links for all to authenticated
  using (exists (select 1 from horsegpt.posts p where p.id = post_id and p.author = (select auth.uid())))
  with check (exists (select 1 from horsegpt.posts p where p.id = post_id and p.author = (select auth.uid())));
create policy creator_settings_own on horsegpt.creator_settings for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy creator_gifts_read on horsegpt.creator_gifts for select to authenticated
  using (giver = (select auth.uid()) or creator = (select auth.uid()));
grant select, insert, update, delete on horsegpt.fan_club_tiers, horsegpt.partnership_labels, horsegpt.post_affiliate_links, horsegpt.creator_settings to authenticated;
grant select, insert, delete on horsegpt.fan_members to authenticated;
grant select, insert on horsegpt.hype_events to authenticated;
grant select on horsegpt.creator_gifts to authenticated;
grant select, insert on horsegpt.fan_members, horsegpt.creator_gifts to service_role;
grant select on horsegpt.fan_club_tiers to service_role;
