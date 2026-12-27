-- Finding and showing ads: who can see an ad, wanted ads, public questions, reports, group boards, sold prices, price drops, and notices for saved searches.
-- Additive. Undo: supabase/undo/UNDO_20261225210100_horsegpt_market_find.sql

alter table horsegpt.listings
  add column if not exists audience text not null default 'members' check (audience in ('members', 'followers')),
  add column if not exists live_at timestamptz,
  add column if not exists bumped_at timestamptz,
  add column if not exists nudged_at timestamptz,
  add column if not exists checked_at timestamptz,
  add column if not exists hidden_at timestamptz,
  add column if not exists hidden_by uuid,
  add column if not exists held_at timestamptz,
  add column if not exists parent_ok text check (parent_ok in ('yes', 'waiting', 'no')),
  add column if not exists drop_from_cents bigint check (drop_from_cents >= 0),
  add column if not exists dropped_at timestamptz,
  add column if not exists sold_cents bigint check (sold_cents >= 0),
  add column if not exists sold_at timestamptz,
  add column if not exists hide_sold_price boolean not null default false,
  add column if not exists lat double precision check (lat between -90 and 90),
  add column if not exists lng double precision check (lng between -180 and 180);
-- hidden_at: staff took the ad down, and it can't be up at the same time. held_at: enough members reported it, so nobody else sees it until staff look; it keeps its place.
grant insert (audience, hide_sold_price, lat, lng), update (audience, hide_sold_price, lat, lng) on horsegpt.listings to authenticated;
create index if not exists listings_live_idx on horsegpt.listings (kind, live_at desc) where status = 'active';
create index if not exists listings_sold_idx on horsegpt.listings (kind, sold_at desc) where status = 'sold';
create index if not exists listings_nudge_idx on horsegpt.listings (nudged_at) where status = 'active';

-- When a deal finished or was called off, needed here to say how long its buyer keeps seeing the ad.
alter table horsegpt.tradingpost_orders add column if not exists done_at timestamptz, add column if not exists cancelled_at timestamptz;

alter table horsegpt.listing_alerts
  add column if not exists how_often text not null default 'daily' check (how_often in ('now', 'daily', 'weekly', 'off')),
  add column if not exists last_sent_at timestamptz;
grant insert (how_often), update (how_often) on horsegpt.listing_alerts to authenticated;
alter table horsegpt.listing_saves add column if not exists note text check (char_length(note) <= 300);
grant update (note) on horsegpt.listing_saves to authenticated;
create policy listing_saves_note on horsegpt.listing_saves for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table if not exists horsegpt.listing_private (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null unique references horsegpt.listings (id) on delete cascade,
  min_offer_cents bigint check (min_offer_cents between 1 and 10000000000),
  auto_reply text check (char_length(auto_reply) <= 500),
  note text check (char_length(note) <= 1000),
  updated_at timestamptz not null default now()
);
comment on table horsegpt.listing_private is 'What only the seller sees about an ad: the lowest offer worth reading, the first reply, and notes.';

create table if not exists horsegpt.listing_price_changes (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  old_cents bigint,
  new_cents bigint,
  created_at timestamptz not null default now()
);
create index if not exists listing_price_changes_idx on horsegpt.listing_price_changes (listing_id, created_at desc);
comment on table horsegpt.listing_price_changes is 'Every asking price an ad has had, so buyers see real price drops only.';

create table if not exists horsegpt.listing_questions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  asked_by uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 3 and 500),
  answer text check (char_length(btrim(answer)) between 1 and 1000),
  answered_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists listing_questions_ad_idx on horsegpt.listing_questions (listing_id, created_at desc);
create index if not exists listing_questions_by_idx on horsegpt.listing_questions (asked_by, created_at desc);
comment on table horsegpt.listing_questions is 'Questions about an ad that everyone who sees the ad can read, and the answers.';

create table if not exists horsegpt.listing_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  reporter uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('scam', 'not_theirs', 'wrong_facts', 'already_sold', 'welfare', 'not_allowed', 'other')),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'kept', 'removed')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists listing_reports_once_idx on horsegpt.listing_reports (listing_id, reporter) where status = 'open';
create index if not exists listing_reports_open_idx on horsegpt.listing_reports (created_at) where status = 'open';
create index if not exists listing_reports_by_idx on horsegpt.listing_reports (reporter, created_at desc);
create index if not exists listing_reports_decided_idx on horsegpt.listing_reports (decided_by) where decided_by is not null;
comment on table horsegpt.listing_reports is 'Ads members reported, and what staff decided.';

create table if not exists horsegpt.listing_groups (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (listing_id, group_id)
);
create index if not exists listing_groups_group_idx on horsegpt.listing_groups (group_id, created_at desc);
comment on table horsegpt.listing_groups is 'Which group sale boards an ad is shown on.';

create table if not exists horsegpt.market_wants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  body text check (char_length(body) <= 2000),
  filters jsonb not null default '{}'::jsonb check (jsonb_typeof(filters) = 'object' and pg_column_size(filters) <= 4000),
  state text check (state ~ '^[A-Z]{2}$'),
  status text not null default 'open' check (status in ('open', 'found', 'closed')),
  closes_at timestamptz not null,
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists market_wants_open_idx on horsegpt.market_wants (created_at desc) where status = 'open';
create index if not exists market_wants_user_idx on horsegpt.market_wants (user_id, created_at desc);
comment on table horsegpt.market_wants is 'What members are looking to buy, lease or adopt.';

create table if not exists horsegpt.market_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('price_drop', 'want', 'special_price', 'low_stock', 'reorder')),
  about uuid not null,
  detail text not null default '' check (char_length(detail) <= 60),
  created_at timestamptz not null default now(),
  unique (user_id, kind, about, detail)
);
comment on table horsegpt.market_notices is 'Which marketplace notices went to whom, so nobody is told the same thing twice.';

alter table horsegpt.listing_private enable row level security;
alter table horsegpt.listing_private force row level security;
alter table horsegpt.listing_price_changes enable row level security;
alter table horsegpt.listing_price_changes force row level security;
alter table horsegpt.listing_questions enable row level security;
alter table horsegpt.listing_questions force row level security;
alter table horsegpt.listing_reports enable row level security;
alter table horsegpt.listing_reports force row level security;
alter table horsegpt.listing_groups enable row level security;
alter table horsegpt.listing_groups force row level security;
alter table horsegpt.market_wants enable row level security;
alter table horsegpt.market_wants force row level security;
alter table horsegpt.market_notices enable row level security;
alter table horsegpt.market_notices force row level security;

-- ---------- Who can see an ad ----------
-- True when this member is a linked child of the person asking.
create or replace function horsegpt.is_my_child(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$ select horsegpt.guardian_teen_link(p_user) is not null; $$;

-- An ad may be shown: a linked parent said yes, or the seller is not under 18.
create or replace function horsegpt.ad_cleared(p_seller uuid, p_ok text)
returns boolean language sql stable security definer set search_path = '' as $$ select p_ok = 'yes' or (p_ok is null and not horsegpt.is_minor_account(p_seller)); $$;

-- True when one side is under 18, the other is an adult, and the adult is not their linked parent. Words between these two go through the parent.
create or replace function horsegpt.market_quiet(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_a is not null and p_b is not null and horsegpt.is_minor_account(p_a) <> horsegpt.is_minor_account(p_b) and not horsegpt.is_linked_parent(p_a, p_b) and not horsegpt.is_linked_parent(p_b, p_a);
$$;
-- The same, asked by the one under 18: they don't read or write private words here.
create or replace function horsegpt.market_quiet_me(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.uid()) in (p_a, p_b) and horsegpt.is_minor_account((select auth.uid())) and horsegpt.market_quiet(p_a, p_b), false);
$$;
-- Which side of a deal the person asking stands on: their own, or that of their linked child.
create or replace function horsegpt.market_acts_for(p_buyer uuid, p_seller uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) in (p_buyer, p_seller) then (select auth.uid()) when horsegpt.is_my_child(p_buyer) then p_buyer when horsegpt.is_my_child(p_seller) then p_seller end;
$$;
create or replace function horsegpt.market_quiet_line()
returns text language sql immutable set search_path = '' as $$ select 'Your parent has this message'::text; $$;

-- True when this member, not counting the seller's own side, can open the ad now. Sold ads stay readable as price history.
create or replace function horsegpt.listing_open_to(p_listing uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.listings l
     where l.id = p_listing and p_user is not null and horsegpt.account_active(l.seller_id)
       and (not horsegpt.is_test_account(l.seller_id) or horsegpt.is_test_account(p_user))
       and l.hidden_at is null and l.held_at is null and horsegpt.ad_cleared(l.seller_id, l.parent_ok)
       and ((l.status = 'active' and l.expires_at > now())
            or (l.status = 'sold' and horsegpt.flag_on('market_sold_prices') and l.sold_at > now() - make_interval(months => horsegpt.setting_int('comps_months', 24))))
       and (l.audience = 'members' or exists (select 1 from horsegpt.follows f where f.follower = p_user and ((f.target_kind = 'member' and f.target_id = l.seller_id) or (f.target_kind = 'profile' and f.target_id = l.profile_id))))
       and not exists (select 1 from horsegpt.blocks b where (b.blocker = p_user and b.blocked = l.seller_id) or (b.blocker = l.seller_id and b.blocked = p_user)));
$$;

CREATE OR REPLACE FUNCTION horsegpt.can_view_listing(p_listing uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select exists (
    select 1 from horsegpt.listings l
    where l.id = p_listing and horsegpt.is_member() and horsegpt.test_row_visible(l.seller_id) and (
      l.seller_id = (select auth.uid())
      or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id))
      or horsegpt.is_admin()
      or ((l.parent_ok is not null or l.status <> 'draft') and horsegpt.guardian_teen_link(l.seller_id) is not null)
      or horsegpt.listing_open_to(l.id, (select auth.uid()))
      -- the buyer in an open deal keeps seeing what they are buying
      or exists (select 1 from horsegpt.tradingpost_orders o where o.listing_uuid = l.id and o.cancelled_at is null and o.done_at is null and o.status in ('open', 'paid') and (o.buyer_id = (select auth.uid()) or horsegpt.is_my_child(o.buyer_id)))));
$$;

-- The horse's records behind an ad open only to people who can open the ad itself.
CREATE OR REPLACE FUNCTION horsegpt.listing_shared_records(p_listing uuid)
 RETURNS TABLE(section text, id uuid, kind text, title text, on_date date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  with l as (
    select li.animal_id from horsegpt.listings li
    where li.id = p_listing and li.share_records and li.animal_id is not null and horsegpt.is_member() and horsegpt.can_view_listing(li.id)
      and (li.status = 'active' and li.expires_at > now() or li.seller_id = (select auth.uid()))
  )
  (select 'health'::text, c.id, c.kind, coalesce(c.title, c.kind), c.occurred_on
     from horsegpt.care_records c join l on l.animal_id = c.animal_id
    where c.area_code in ('health', 'vaccines', 'farrier', 'dental', 'breeding')
    order by c.occurred_on desc nulls last limit 200)
  union all
  (select 'file'::text, u.id, coalesce(u.kind_detected, u.kind_hint), coalesce(u.title, u.file_name, 'File'), u.created_at::date
     from horsegpt.uploads u join l on l.animal_id = u.animal_id
    where u.status <> 'undone'
    order by u.created_at desc limit 200);
$$;

create policy listing_private_mine on horsegpt.listing_private for select to authenticated using (horsegpt.listing_is_mine(listing_id));
create policy listing_price_changes_read on horsegpt.listing_price_changes for select to authenticated using (horsegpt.can_view_listing(listing_id));
create policy listing_questions_read on horsegpt.listing_questions for select to authenticated
  using (asked_by = (select auth.uid()) or horsegpt.listing_is_mine(listing_id) or (select horsegpt.is_admin())
         or (hidden_at is null and horsegpt.can_view_listing(listing_id) and not horsegpt.blocked_either(asked_by)));
create policy listing_reports_read on horsegpt.listing_reports for select to authenticated using (reporter = (select auth.uid()) or (select horsegpt.is_admin()));
create policy listing_groups_read on horsegpt.listing_groups for select to authenticated using (horsegpt.listing_is_mine(listing_id) or (horsegpt.in_group(group_id) and horsegpt.can_view_listing(listing_id)));
create policy market_wants_read on horsegpt.market_wants for select to authenticated
  using (user_id = (select auth.uid()) or (select horsegpt.is_admin())
         or (status = 'open' and closes_at > now() and (select horsegpt.is_member()) and horsegpt.account_active(user_id) and horsegpt.test_row_visible(user_id) and not horsegpt.blocked_either(user_id)));
create policy market_notices_mine on horsegpt.market_notices for select to authenticated using (user_id = (select auth.uid()));

revoke all on horsegpt.listing_private, horsegpt.listing_price_changes, horsegpt.listing_questions, horsegpt.listing_reports, horsegpt.listing_groups, horsegpt.market_wants, horsegpt.market_notices from public, anon, authenticated;
grant select on horsegpt.listing_private, horsegpt.listing_price_changes, horsegpt.listing_questions, horsegpt.listing_reports, horsegpt.listing_groups, horsegpt.market_wants, horsegpt.market_notices to authenticated;
grant select, insert, update, delete on horsegpt.listing_private, horsegpt.listing_price_changes, horsegpt.listing_questions, horsegpt.listing_reports, horsegpt.listing_groups, horsegpt.market_wants, horsegpt.market_notices to service_role;

-- ---------- Parents ----------
create or replace function horsegpt.market_tell_parents(p_minor uuid, p_title text, p_link text, p_ref uuid, p_body text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0;
begin
  for r in select a.user_id from horsegpt_lockbox.links m join horsegpt_lockbox.guardian_links g on g.minor_link = m.link_id
             join horsegpt_lockbox.links a on a.link_id = g.guardian_link where m.user_id = p_minor and g.approved_at is not null and g.ended_at is null loop
    perform horsegpt.notify(r.user_id, 'account', 'market_parent', p_title, p_body, p_link, p_minor, 'listing', p_ref);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- What an ad says and shows. The rest of the row is dates, counts and where the ad is in its life.
create or replace function horsegpt.ad_content(l horsegpt.listings)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(l) - array['status', 'created_at', 'updated_at', 'expires_at', 'live_at', 'bumped_at', 'nudged_at', 'checked_at', 'hidden_at', 'hidden_by', 'held_at', 'parent_ok', 'drop_from_cents', 'dropped_at', 'sold_cents', 'sold_at', 'hide_sold_price', 'featured_until', 'views', 'big_live_at', 'owner_page_slug'];
$$;

-- An ad by a member under 18 waits for a linked parent. Any change to what it says or shows asks again, whether the ad is up or down.
create or replace function horsegpt.guard_listing_minor()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_changed boolean := true; v_up boolean := new.status = 'active';
begin
  if tg_op = 'UPDATE' then
    if coalesce(current_setting('horsegpt.market_parent', true), 'off') = 'on' then return new; end if;
    v_changed := horsegpt.ad_content(new) is distinct from horsegpt.ad_content(old);
    v_up := v_up and old.status <> 'active';
  end if;
  if not (v_changed or v_up) then return new; end if;
  if not horsegpt.is_minor_account(new.seller_id) then
    if new.status = 'active' then new.parent_ok := null; end if;
    return new;
  end if;
  if new.status <> 'active' then new.parent_ok := null; return new; end if;
  if not horsegpt.flag_on('market_minors') then
    raise exception 'HG_ADULTS_ONLY: a parent can post this from their own account' using errcode = 'P0001';
  end if;
  if not v_changed and old.parent_ok = 'yes' then return new; end if;
  if horsegpt.market_tell_parents(new.seller_id, 'Your child wants to post an ad. Say yes or no', '/market/parent', new.id) = 0 then
    raise exception 'HG_NEEDS_PARENT: link a parent to your account first, then post the ad' using errcode = 'P0001';
  end if;
  new.parent_ok := 'waiting';
  return new;
end $$;
create trigger zz_guard_minor before insert or update on horsegpt.listings for each row execute function horsegpt.guard_listing_minor();

create or replace function horsegpt.listing_parent_answer(p_listing uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare l horsegpt.listings%rowtype;
begin
  select * into l from horsegpt.listings where id = p_listing for update;
  if l.id is null or horsegpt.guardian_teen_link(l.seller_id) is null then raise exception 'HG_NOT_PARENT: only a linked parent can answer this' using errcode = '42501'; end if;
  if l.parent_ok is distinct from 'waiting' then raise exception 'HG_ANSWERED: this was already answered' using errcode = '22023'; end if;
  perform set_config('horsegpt.market_parent', 'on', true);
  update horsegpt.listings set parent_ok = case when p_yes then 'yes' else 'no' end, live_at = case when p_yes then now() end where id = p_listing;
  perform set_config('horsegpt.market_parent', 'off', true);
  perform horsegpt.audit_write('market.parent_answer', 'listing', p_listing::text, null, jsonb_build_object('yes', p_yes), null);
  perform horsegpt.notify(l.seller_id, 'account', 'market_parent', case when p_yes then 'Your parent said yes. Your ad is live' else 'Your parent said no to your ad' end, l.title, '/market/mine', (select auth.uid()), 'listing', p_listing);
end $$;

-- ---------- Filters: one reading of them for browsing, saved searches and wanted ads ----------
create or replace function horsegpt.market_num(p text)
returns numeric language sql immutable set search_path = '' as $$ select case when p ~ '^-?[0-9]{1,12}(\.[0-9]{1,8})?$' then p::numeric end; $$;

-- Cattle and hay are sold as equipment with a category, so they get a heading of their own here.
create or replace function horsegpt.listing_section(p_kind text, p_details jsonb)
returns text language sql immutable set search_path = '' as $$
  select case when p_kind <> 'equipment' then p_kind when p_details ->> 'category' = 'Cattle and other stock' then 'stock' when p_details ->> 'category' = 'Hay and feed' then 'feed' else 'equipment' end;
$$;

create or replace function horsegpt.market_miles(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 3959 * 2 * asin(least(1, sqrt(power(sin(radians(b_lat - a_lat) / 2), 2) + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2))));
$$;

create or replace function horsegpt.market_ad_fits(l horsegpt.listings, f jsonb, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (coalesce(f ->> 'kind', '') = '' or horsegpt.listing_section(l.kind, l.details) = f ->> 'kind')
     and (x.q = '' or l.title ilike x.like_q or l.description ilike x.like_q or l.breed ilike x.like_q or l.sire ilike x.like_q or l.dam ilike x.like_q or l.details ->> 'brand' ilike x.like_q or l.details ->> 'make' ilike x.like_q)
     and (coalesce(f ->> 'breed', '') = '' or l.breed ilike translate(f ->> 'breed', '%_\', ''))
     and (coalesce(f ->> 'sex', '') = '' or l.sex = f ->> 'sex')
     and (coalesce(f ->> 'color', '') = '' or l.color ilike '%' || translate(f ->> 'color', '%_\', '') || '%')
     and (coalesce(f ->> 'discipline', '') = '' or f ->> 'discipline' = any (l.disciplines))
     and (coalesce(f ->> 'sire', '') = '' or l.sire ilike '%' || translate(f ->> 'sire', '%_\', '') || '%' or l.dam ilike '%' || translate(f ->> 'sire', '%_\', '') || '%')
     and (coalesce(f ->> 'state', '') = '' or l.state = upper(f ->> 'state'))
     and (coalesce(f ->> 'condition', '') = '' or l.details ->> 'condition' = f ->> 'condition')
     and (horsegpt.market_num(f ->> 'minPrice') is null or l.price_cents >= horsegpt.market_num(f ->> 'minPrice') * 100)
     and (horsegpt.market_num(f ->> 'maxPrice') is null or l.price_cents <= horsegpt.market_num(f ->> 'maxPrice') * 100)
     and (horsegpt.market_num(f ->> 'minAge') is null or l.foal_year <= x.y - horsegpt.market_num(f ->> 'minAge'))
     and (horsegpt.market_num(f ->> 'maxAge') is null or l.foal_year >= x.y - horsegpt.market_num(f ->> 'maxAge'))
     and (horsegpt.market_num(f ->> 'minHeight') is null or l.height_hands >= horsegpt.market_num(f ->> 'minHeight'))
     and (horsegpt.market_num(f ->> 'maxHeight') is null or l.height_hands <= horsegpt.market_num(f ->> 'maxHeight'))
     and (coalesce(f ->> 'video', '') <> 'true' or l.video_url is not null)
     and (coalesce(f ->> 'records', '') <> 'true' or l.share_records)
     and (coalesce(f ->> 'dropped', '') <> 'true' or l.drop_from_cents is not null)
     and (coalesce(f ->> 'following', '') <> 'true' or exists (select 1 from horsegpt.follows w where w.follower = p_user and ((w.target_kind = 'member' and w.target_id = l.seller_id) or (w.target_kind = 'profile' and w.target_id = l.profile_id))))
     and (horsegpt.market_num(f ->> 'miles') is null or horsegpt.market_num(f ->> 'lat') is null or horsegpt.market_num(f ->> 'lng') is null
          or horsegpt.market_miles(horsegpt.market_num(f ->> 'lat')::float8, horsegpt.market_num(f ->> 'lng')::float8, l.lat, l.lng) <= horsegpt.market_num(f ->> 'miles'))
     and (coalesce(f ->> 'group', '') = '' or exists (select 1 from horsegpt.listing_groups g where g.listing_id = l.id and g.group_id::text = f ->> 'group'))
    from (select q, '%' || q || '%' like_q, extract(year from now())::int y from (select left(btrim(translate(coalesce(f ->> 'q', ''), '%_\', '')), 80) q) q0) x;
$$;

create or replace function horsegpt.market_find(p jsonb)
returns table (id uuid, kind text, title text, price_cents bigint, price_mode text, breed text, sex text, color text, foal_year integer, city text, state text, photo_path text, featured boolean, saved boolean,
               seller_label text, created_at timestamptz, category text, was_cents bigint, sold_at timestamptz, has_video boolean, shares_records boolean, miles integer, total_count bigint)
language sql stable security definer set search_path = '' as $$
  with f as (select coalesce(p ->> 'sold', '') = 'true' sold, coalesce(p ->> 'sort', 'featured') sort, horsegpt.market_num(p ->> 'lat')::float8 lat, horsegpt.market_num(p ->> 'lng')::float8 lng, (select auth.uid()) me)
  select l.id, l.kind, l.title, case when f.sold then case when l.hide_sold_price then null else l.sold_cents end else l.price_cents end, l.price_mode, l.breed, l.sex, l.color, l.foal_year, l.city, l.state,
         l.photos -> 0 ->> 'path', coalesce(l.featured_until > now(), false) and not f.sold,
         exists (select 1 from horsegpt.listing_saves s where s.listing_id = l.id and s.user_id = f.me),
         horsegpt.member_label(l.seller_id, l.profile_id), coalesce(l.live_at, l.created_at), l.details ->> 'category', case when not f.sold then l.drop_from_cents end, l.sold_at,
         l.video_url is not null, l.share_records, case when f.lat is not null and l.lat is not null then round(horsegpt.market_miles(f.lat, f.lng, l.lat, l.lng))::int end, count(*) over ()
    from horsegpt.listings l cross join f
   where horsegpt.is_member() and l.status = case when f.sold then 'sold' else 'active' end and l.hidden_at is null and l.held_at is null and horsegpt.ad_cleared(l.seller_id, l.parent_ok)
     and (f.sold or l.expires_at > now()) and (not f.sold or horsegpt.flag_on('market_sold_prices'))
     and horsegpt.listing_open_to(l.id, f.me)
     and (coalesce(p ->> 'group', '') = '' or exists (select 1 from horsegpt.group_members m where m.group_id::text = p ->> 'group' and m.user_id = f.me and m.status = 'active'))
     and horsegpt.market_ad_fits(l, p, f.me)
   order by case when f.sort = 'featured' then coalesce(l.featured_until > now(), false) end desc nulls last,
            case when f.sort = 'price_low' then l.price_cents end asc nulls last, case when f.sort = 'price_high' then l.price_cents end desc nulls last,
            case when f.sort = 'near' then horsegpt.market_miles(f.lat, f.lng, l.lat, l.lng) end asc nulls last,
            case when f.sold then l.sold_at else greatest(l.bumped_at, l.live_at, l.created_at) end desc, l.id
   limit least(greatest(coalesce(horsegpt.market_num(p ->> 'limit'), 24), 1), 50)::int offset least(greatest(coalesce(horsegpt.market_num(p ->> 'offset'), 0), 0), 5000)::int;
$$;

-- ---------- Price help ----------
-- What ads like this one sold for here. Nothing until enough of them have.
create or replace function horsegpt.market_usual_price(p_kind text, p_details jsonb, p_breed text, p_sex text, p_foal_year integer)
returns table (sales integer, low_cents bigint, middle_cents bigint, high_cents bigint) language sql stable security definer set search_path = '' as $$
  select count(*)::int, percentile_disc(0.25) within group (order by l.sold_cents), percentile_disc(0.5) within group (order by l.sold_cents), percentile_disc(0.75) within group (order by l.sold_cents)
    from horsegpt.listings l
   where horsegpt.is_member() and l.status = 'sold' and l.sold_cents > 0 and not l.hide_sold_price and l.sold_at > now() - make_interval(months => horsegpt.setting_int('comps_months', 24))
     and not horsegpt.is_test_account(l.seller_id) and horsegpt.listing_section(l.kind, l.details) = horsegpt.listing_section(p_kind, p_details)
     and (p_details ->> 'category' is null or l.details ->> 'category' = p_details ->> 'category')
     and (coalesce(p_breed, '') = '' or lower(l.breed) = lower(p_breed)) and (coalesce(p_sex, '') = '' or l.sex = p_sex)
     and (p_foal_year is null or abs(l.foal_year - p_foal_year) <= 3)
  having count(*) >= horsegpt.setting_int('comps_min', 5);
$$;

-- ---------- The ad's life: up, moved to the top, asked about, down ----------
-- How long an ad stays up, read for a seller who can't read settings.
create or replace function horsegpt.ad_up_days()
returns integer language sql stable security definer set search_path = '' as $$ select coalesce(nullif(horsegpt.setting_int('ad_live_days', 0), 0), 36500); $$;

CREATE OR REPLACE FUNCTION horsegpt.guard_listing()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare v_svc boolean := coalesce(current_setting('horsegpt.allow_listing_system', true), 'off') = 'on'
                         or (select auth.uid()) is null;
  v_days integer := horsegpt.ad_up_days();
begin
  if tg_op = 'INSERT' then
    if not v_svc and (new.featured_until is not null or new.views <> 0) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if not v_svc and not horsegpt.is_admin() and (select count(*) from horsegpt.listings l
         where l.seller_id = new.seller_id and l.created_at > now() - interval '1 day') >= horsegpt.new_ads_per_day() then
      raise exception 'HG_RATE_LIMIT: % new ads a day; try again tomorrow', horsegpt.new_ads_per_day() using errcode = '54000';
    end if;
    new.expires_at := now() + make_interval(days => v_days);
    if new.status = 'active' then new.live_at := now(); end if;
  else
    if not v_svc and (new.featured_until is distinct from old.featured_until or new.views is distinct from old.views) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if new.seller_id is distinct from old.seller_id then
      raise exception 'HG_LISTING_LOCKED: an ad cannot move to another member' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    -- putting it back up starts its time again
    if new.status = 'active' and old.status <> 'active' and not v_svc then
      new.expires_at := now() + make_interval(days => v_days);
      new.nudged_at := null; new.checked_at := now(); new.sold_at := null; new.sold_cents := null;
      if old.live_at is null then new.live_at := now(); end if;
    end if;
    if new.status = 'sold' and old.status <> 'sold' then
      new.sold_at := now(); new.sold_cents := coalesce(new.sold_cents, new.price_cents);
    end if;
    -- a drop counts only against a price the ad really had while it was up
    if new.status = 'active' and old.status = 'active' and new.price_cents is distinct from old.price_cents then
      if new.price_cents < old.price_cents then new.drop_from_cents := old.price_cents; new.dropped_at := now();
      else new.drop_from_cents := null; new.dropped_at := null; end if;
    end if;
  end if;
  -- a hidden sold price is not kept, and a place on the map is never closer than the town
  if new.hide_sold_price then new.sold_cents := null; end if;
  new.lat := round(new.lat::numeric, 1); new.lng := round(new.lng::numeric, 1);
  if exists (select 1 from jsonb_array_elements(new.photos) e
             where jsonb_typeof(e) <> 'object' or coalesce(e ->> 'path', '') not like new.seller_id::text || '/%'
                or char_length(e ->> 'path') > 300 or char_length(coalesce(e ->> 'alt', '')) > 200) then
    raise exception 'HG_LISTING_PHOTO: upload photos to your own folder first' using errcode = '22023';
  end if;
  if new.status = 'active' and (char_length(btrim(new.title)) < 3 or new.kind is null
       or (jsonb_array_length(new.photos) = 0 and horsegpt.listing_section(new.kind, new.details) not in ('tack', 'property', 'feed'))) then
    raise exception 'HG_LISTING_INCOMPLETE: add a title and at least one photo before the ad goes live' using errcode = '22023';
  end if;
  if new.price_mode = 'free' then new.price_cents := null; end if;
  return new;
end $$;

create or replace function horsegpt.note_price_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.price_cents is distinct from old.price_cents and new.status = 'active' and old.status = 'active' then
    insert into horsegpt.listing_price_changes (listing_id, old_cents, new_cents) values (new.id, old.price_cents, new.price_cents);
  end if;
  return null;
end $$;
create trigger listings_price_note after update of price_cents on horsegpt.listings for each row execute function horsegpt.note_price_change();

-- The seller moves the ad to the top, or says it is still for sale.
create or replace function horsegpt.listing_touch(p_listing uuid, p_what text)
returns void language plpgsql security definer set search_path = '' as $$
declare l horsegpt.listings%rowtype; v_days integer := horsegpt.setting_int('ad_bump_days', 7);
begin
  if not horsegpt.is_member() or not horsegpt.listing_is_mine(p_listing) then raise exception 'HG_NOT_YOURS: ad' using errcode = '42501'; end if;
  select * into l from horsegpt.listings where id = p_listing for update;
  if l.status <> 'active' then raise exception 'HG_NOT_LIVE: the ad is not up' using errcode = '22023'; end if;
  if p_what = 'top' then
    if greatest(l.bumped_at, l.live_at, l.created_at) > now() - make_interval(days => v_days) then
      raise exception 'HG_TOO_SOON: % days between moves to the top', v_days using errcode = '22023';
    end if;
    update horsegpt.listings set bumped_at = now(), checked_at = now(), nudged_at = null where id = p_listing;
  else
    update horsegpt.listings set checked_at = now(), nudged_at = null where id = p_listing;
  end if;
end $$;

create or replace function horsegpt.listing_private_save(p_listing uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() or not horsegpt.listing_is_mine(p_listing) then raise exception 'HG_NOT_YOURS: ad' using errcode = '42501'; end if;
  insert into horsegpt.listing_private (listing_id, min_offer_cents, auto_reply, note)
  values (p_listing, horsegpt.market_num(p ->> 'min_offer_cents')::bigint, nullif(left(btrim(coalesce(p ->> 'auto_reply', '')), 500), ''), nullif(left(btrim(coalesce(p ->> 'note', '')), 1000), ''))
  on conflict (listing_id) do update set min_offer_cents = excluded.min_offer_cents, auto_reply = excluded.auto_reply, note = excluded.note, updated_at = now();
end $$;

-- ---------- Questions everyone can read ----------
create or replace function horsegpt.listing_question_ask(p_listing uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); l horsegpt.listings%rowtype; v_id uuid; v_max integer := horsegpt.setting_int('ad_questions_per_day', 20);
begin
  if not horsegpt.flag_on('market_questions') then raise exception 'HG_OFF: questions' using errcode = '22023'; end if;
  select * into l from horsegpt.listings where id = p_listing;
  if l.id is null or not horsegpt.can_view_listing(p_listing) or l.status <> 'active' then raise exception 'HG_NOT_FOUND: ad' using errcode = '22023'; end if;
  if horsegpt.listing_is_mine(p_listing) then raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 3 and 500 then raise exception 'HG_BAD_BODY: write a question' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.listing_questions q where q.asked_by = v_me and q.created_at > now() - interval '1 day') >= v_max then
    raise exception 'HG_RATE_LIMIT: % questions a day', v_max using errcode = '54000';
  end if;
  insert into horsegpt.listing_questions (listing_id, asked_by, body) values (p_listing, v_me, btrim(p_body)) returning id into v_id;
  perform horsegpt.notify(l.seller_id, 'messages', 'market_question', 'A question on your ad', l.title, '/market/' || p_listing || '#questions', v_me, 'listing', p_listing);
  if horsegpt.market_quiet(v_me, l.seller_id) then perform horsegpt.market_tell_parents(l.seller_id, 'A question on your child''s ad', '/market/' || p_listing || '#questions', p_listing, left(btrim(p_body), 200)); end if;
  return v_id;
end $$;

create or replace function horsegpt.listing_question_answer(p_question uuid, p_answer text)
returns void language plpgsql security definer set search_path = '' as $$
declare q horsegpt.listing_questions%rowtype; v_title text;
begin
  select * into q from horsegpt.listing_questions where id = p_question for update;
  if q.id is null or not horsegpt.listing_is_mine(q.listing_id) then raise exception 'HG_NOT_YOURS: question' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_answer, ''))) not between 1 and 1000 then raise exception 'HG_BAD_BODY: write an answer' using errcode = '22023'; end if;
  update horsegpt.listing_questions set answer = btrim(p_answer), answered_at = now() where id = p_question;
  select title into v_title from horsegpt.listings where id = q.listing_id;
  perform horsegpt.notify(q.asked_by, 'messages', 'market_answer', 'The seller answered your question', v_title, '/market/' || q.listing_id || '#questions', (select auth.uid()), 'listing', q.listing_id);
end $$;

-- The asker takes back an unanswered question; the seller or staff hide one that doesn't belong.
create or replace function horsegpt.listing_question_drop(p_question uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare q horsegpt.listing_questions%rowtype;
begin
  select * into q from horsegpt.listing_questions where id = p_question for update;
  if q.id is null then raise exception 'HG_NOT_FOUND: question' using errcode = '22023'; end if;
  if q.asked_by = (select auth.uid()) and q.answer is null then delete from horsegpt.listing_questions where id = p_question;
  elsif horsegpt.listing_is_mine(q.listing_id) or horsegpt.is_admin() then update horsegpt.listing_questions set hidden_at = now() where id = p_question;
  else raise exception 'HG_NOT_YOURS: question' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.listing_questions_list(p_listing uuid)
returns table (id uuid, body text, answer text, asked_name text, mine boolean, can_answer boolean, can_drop boolean, created_at timestamptz) language sql stable security definer set search_path = '' as $$
  select q.id, q.body, q.answer, horsegpt.member_label(q.asked_by, null), q.asked_by = (select auth.uid()), horsegpt.listing_is_mine(p_listing),
         horsegpt.listing_is_mine(p_listing) or horsegpt.is_admin() or (q.asked_by = (select auth.uid()) and q.answer is null), q.created_at
    from horsegpt.listing_questions q
   where q.listing_id = p_listing and q.hidden_at is null and horsegpt.can_view_listing(p_listing) and not horsegpt.blocked_either(q.asked_by)
   order by q.created_at desc limit 100;
$$;

-- ---------- Reports ----------
create or replace function horsegpt.listing_report(p_listing uuid, p_reason text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n integer; r record; v_max integer := horsegpt.setting_int('ad_reports_per_day', 10); v_title text;
begin
  if not horsegpt.can_view_listing(p_listing) then raise exception 'HG_NOT_FOUND: ad' using errcode = '22023'; end if;
  if horsegpt.listing_is_mine(p_listing) then raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.listing_reports x where x.reporter = v_me and x.created_at > now() - interval '1 day') >= v_max then
    raise exception 'HG_RATE_LIMIT: % reports a day', v_max using errcode = '54000';
  end if;
  insert into horsegpt.listing_reports (listing_id, reporter, reason, note) values (p_listing, v_me, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict (listing_id, reporter) where status = 'open' do nothing;
  if not found then return; end if;
  select count(*) into v_n from horsegpt.listing_reports x where x.listing_id = p_listing and x.status = 'open';
  if v_n >= horsegpt.setting_int('ad_reports_to_hide', 3) then update horsegpt.listings set held_at = coalesce(held_at, now()) where id = p_listing; end if;
  select title into v_title from horsegpt.listings where id = p_listing;
  for r in select a.user_id from horsegpt.admins a loop
    perform horsegpt.notify(r.user_id, 'safety', 'ad_reported', 'An ad was reported', v_title, '/market/desk', null, 'listing', p_listing);
  end loop;
end $$;

create or replace function horsegpt.listing_reports_open()
returns table (listing_id uuid, title text, seller text, hidden boolean, reports integer, reasons text[], notes text[], first_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select l.id, l.title, horsegpt.member_label(l.seller_id, l.profile_id), coalesce(l.hidden_at, l.held_at) is not null, count(*)::int, array_agg(distinct x.reason), array_remove(array_agg(x.note), null), min(x.created_at)
    from horsegpt.listing_reports x join horsegpt.listings l on l.id = x.listing_id where x.status = 'open' group by l.id order by count(*) desc, min(x.created_at) limit 100;
end $$;

create or replace function horsegpt.listing_report_decide(p_listing uuid, p_keep boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); l horsegpt.listings%rowtype; r record;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  select * into l from horsegpt.listings where id = p_listing for update;
  if l.id is null then raise exception 'HG_NOT_FOUND: ad' using errcode = '22023'; end if;
  if l.seller_id = v_me or horsegpt.listing_is_mine(p_listing) then raise exception 'HG_OWN_LISTING: another admin looks at this one' using errcode = '42501'; end if;
  -- Only staff's own steps may hide or show an ad. A hidden ad comes off the market; one staff leave up goes on as it was.
  perform set_config('horsegpt.allow_hide', 'on', true);
  if p_keep then update horsegpt.listings set held_at = null, hidden_at = null, hidden_by = null where id = p_listing;
  else update horsegpt.listings set held_at = null, hidden_at = coalesce(hidden_at, now()), hidden_by = coalesce(hidden_by, v_me), status = case when status in ('active', 'pending') then 'withdrawn' else status end where id = p_listing; end if;
  perform set_config('horsegpt.allow_hide', 'off', true);
  for r in update horsegpt.listing_reports set status = case when p_keep then 'kept' else 'removed' end, decided_by = v_me, decided_at = now() where listing_id = p_listing and status = 'open' returning reporter loop
    if r.reporter is not null then perform horsegpt.notify(r.reporter, 'account', 'ad_report_done', case when p_keep then 'We looked at the ad you reported. It stays up' else 'We took down the ad you reported' end, l.title, null, null, 'listing', p_listing); end if;
  end loop;
  perform horsegpt.audit_write('market.report_decide', 'listing', p_listing::text, jsonb_build_object('hidden_at', l.hidden_at, 'held_at', l.held_at, 'status', l.status), jsonb_build_object('kept', p_keep), p_reason);
  if not p_keep then perform horsegpt.notify(l.seller_id, 'account', 'ad_removed', 'Your ad was taken down by HorseGPT', left(p_reason, 1000), '/market/mine', null, 'listing', p_listing); end if;
end $$;

-- ---------- Group boards ----------
create or replace function horsegpt.listing_groups_set(p_listing uuid, p_groups uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[] := array(select distinct g from unnest(coalesce(p_groups, '{}')) g); v_max integer := horsegpt.setting_int('ad_groups_max', 5);
begin
  if not horsegpt.flag_on('market_group_boards') then raise exception 'HG_OFF: group boards' using errcode = '22023'; end if;
  if not horsegpt.is_member() or not horsegpt.listing_is_mine(p_listing) then raise exception 'HG_NOT_YOURS: ad' using errcode = '42501'; end if;
  if cardinality(v_ids) > v_max then raise exception 'HG_TOO_MANY: % groups', v_max using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_ids) g where not horsegpt.in_group(g)) then raise exception 'HG_NOT_IN_GROUP: join the group first' using errcode = '42501'; end if;
  delete from horsegpt.listing_groups g where g.listing_id = p_listing and not g.group_id = any (v_ids);
  insert into horsegpt.listing_groups (listing_id, group_id) select p_listing, g from unnest(v_ids) g on conflict do nothing;
  return cardinality(v_ids);
end $$;

-- ---------- Wanted ads ----------
create or replace function horsegpt.want_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_max integer := horsegpt.setting_int('wants_per_day', 10); v_f jsonb := coalesce(p -> 'filters', '{}'::jsonb) - 'following' - 'group' - 'lat' - 'lng' - 'miles';
begin
  if not horsegpt.flag_on('market_wants') then raise exception 'HG_OFF: wanted ads' using errcode = '22023'; end if;
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p ->> 'title', ''))) not between 3 and 120 or jsonb_typeof(v_f) <> 'object' then raise exception 'HG_BAD_BODY: say what you are looking for' using errcode = '22023'; end if;
  if p_id is not null then
    update horsegpt.market_wants w set title = btrim(p ->> 'title'), body = nullif(left(btrim(coalesce(p ->> 'body', '')), 2000), ''), filters = v_f, state = nullif(v_f ->> 'state', ''), status = 'open', updated_at = now(),
      closes_at = now() + make_interval(days => horsegpt.setting_int('want_live_days', 60)) where w.id = p_id and w.user_id = v_me returning w.id into v_id;
    if v_id is null then raise exception 'HG_NOT_FOUND: wanted ad' using errcode = '22023'; end if;
    return v_id;
  end if;
  if (select count(*) from horsegpt.market_wants w where w.user_id = v_me and w.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % wanted ads a day', v_max using errcode = '54000'; end if;
  insert into horsegpt.market_wants (user_id, title, body, filters, state, closes_at)
  values (v_me, btrim(p ->> 'title'), nullif(left(btrim(coalesce(p ->> 'body', '')), 2000), ''), v_f, nullif(v_f ->> 'state', ''), now() + make_interval(days => horsegpt.setting_int('want_live_days', 60))) returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.want_close(p_id uuid, p_found boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.market_wants set status = case when p_found then 'found' else 'closed' end, updated_at = now() where id = p_id and user_id = (select auth.uid());
  if not found then raise exception 'HG_NOT_FOUND: wanted ad' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.wants_find(p jsonb)
returns table (id uuid, title text, body text, filters jsonb, state text, status text, mine boolean, by_label text, created_at timestamptz, closes_at timestamptz, my_ads integer, ads integer) language sql stable security definer set search_path = '' as $$
  select w.id, w.title, w.body, w.filters, w.state, w.status, w.user_id = (select auth.uid()), horsegpt.member_label(w.user_id, null), w.created_at, w.closes_at,
         (select count(*)::int from horsegpt.listings l where l.seller_id = (select auth.uid()) and l.status = 'active' and w.user_id <> l.seller_id and horsegpt.market_ad_fits(l, w.filters, w.user_id)),
         case when w.user_id = (select auth.uid()) then (select count(*)::int from horsegpt.listings l where l.status = 'active' and l.seller_id <> w.user_id and horsegpt.market_ad_fits(l, w.filters, w.user_id) and horsegpt.listing_open_to(l.id, w.user_id)) end
    from horsegpt.market_wants w
   where horsegpt.is_member() and horsegpt.flag_on('market_wants')
     and (w.user_id = (select auth.uid()) or (coalesce(p ->> 'mine', '') <> 'true' and w.status = 'open' and w.closes_at > now() and horsegpt.account_active(w.user_id) and horsegpt.test_row_visible(w.user_id) and not horsegpt.blocked_either(w.user_id)))
     and (coalesce(p ->> 'kind', '') = '' or w.filters ->> 'kind' = p ->> 'kind') and (coalesce(p ->> 'state', '') = '' or w.state is null or w.state = p ->> 'state')
     and (coalesce(p ->> 'q', '') = '' or w.title ilike '%' || translate(p ->> 'q', '%_\', '') || '%' or w.body ilike '%' || translate(p ->> 'q', '%_\', '') || '%')
     and (coalesce(p ->> 'listing', '') = '' or exists (select 1 from horsegpt.listings l where l.id::text = p ->> 'listing' and horsegpt.listing_is_mine(l.id) and w.user_id <> l.seller_id and horsegpt.market_ad_fits(l, w.filters, w.user_id)))
   order by w.created_at desc limit 100;
$$;

-- A seller answers a wanted ad with one of their own ads. It goes as a message.
create or replace function horsegpt.want_answer(p_want uuid, p_listing uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare w horsegpt.market_wants%rowtype; l horsegpt.listings%rowtype; v_thread uuid; v_max integer := horsegpt.setting_int('seller_messages_per_day', 20);
begin
  select * into w from horsegpt.market_wants where id = p_want and status = 'open' and closes_at > now();
  select * into l from horsegpt.listings where id = p_listing and status = 'active';
  if w.id is null or l.id is null or not horsegpt.is_member() or not horsegpt.listing_is_mine(p_listing) or w.user_id = (select auth.uid()) then raise exception 'HG_NOT_FOUND: wanted ad' using errcode = '22023'; end if;
  if not horsegpt.listing_open_to(p_listing, w.user_id) then raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.market_notices n where n.kind = 'want' and n.detail like 'by:' || left((select auth.uid())::text, 8) || '%' and n.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % a day', v_max using errcode = '54000'; end if;
  insert into horsegpt.market_notices (user_id, kind, about, detail) values (w.user_id, 'want', p_listing, 'by:' || left((select auth.uid())::text, 8) || ':' || left(p_want::text, 8)) on conflict do nothing;
  if not found then raise exception 'HG_ANSWERED: you already sent this ad to them' using errcode = '22023'; end if;
  v_thread := horsegpt.dm_open(w.user_id);
  perform horsegpt.dm_send(v_thread, left('About your wanted ad "' || w.title || '": I have "' || l.title || '" listed at /market/' || p_listing || chr(10) || chr(10) || btrim(coalesce(p_body, '')), 4000), '[]'::jsonb, null);
  return v_thread;
end $$;

-- ---------- Notices, run by the job that already closes auctions every minute ----------
create or replace function horsegpt.market_alerts_run()
returns integer language plpgsql security definer set search_path = '' as $$
declare a record; r record; v_n integer := 0; v_new integer; v_first uuid; v_since timestamptz; v_max integer := horsegpt.setting_int('market_alerts_batch', 300);
  v_local timestamp := now() at time zone coalesce(horsegpt.setting('quota_timezone') #>> '{}', 'America/Chicago'); v_hour boolean; v_week boolean;
begin
  -- ads nobody has said anything about for a while
  if horsegpt.setting_int('ad_nudge_days', 30) > 0 then
    for r in update horsegpt.listings l set nudged_at = now() where l.id in (select x.id from horsegpt.listings x where x.status = 'active' and x.nudged_at is null
               and greatest(x.checked_at, x.live_at, x.created_at) < now() - make_interval(days => horsegpt.setting_int('ad_nudge_days', 30)) limit 200) returning l.id, l.seller_id, l.title loop
      perform horsegpt.notify(r.seller_id, 'messages', 'ad_still', 'Is it still for sale?', r.title, '/market/mine?ask=' || r.id, null, 'listing', r.id);
    end loop;
  end if;
  if horsegpt.setting_int('ad_quiet_days', 45) > 0 then
    perform set_config('horsegpt.allow_listing_system', 'on', true);
    for r in update horsegpt.listings l set status = 'expired' where l.id in (select x.id from horsegpt.listings x where x.status = 'active' and x.nudged_at < now() - make_interval(days => horsegpt.setting_int('ad_quiet_days', 45)) limit 200) returning l.id, l.seller_id, l.title loop
      perform horsegpt.notify(r.seller_id, 'messages', 'ad_down', 'Your ad came down. Put it back with one tap', r.title, '/market/mine', null, 'listing', r.id);
    end loop;
    perform set_config('horsegpt.allow_listing_system', 'off', true);
  end if;
  if not horsegpt.flag_on('market_alerts') then return 0; end if;
  v_hour := extract(hour from v_local) = horsegpt.setting_int('market_alert_hour', 8);
  v_week := v_hour and extract(dow from v_local) = horsegpt.setting_int('market_week_day', 0);
  -- saved searches
  for a in select s.* from horsegpt.listing_alerts s where horsegpt.account_active(s.owner_id)
             and ((s.how_often = 'now' and coalesce(s.last_sent_at, s.created_at) < now() - interval '1 minute')
                  or (s.how_often = 'daily' and v_hour and coalesce(s.last_sent_at, s.created_at) < now() - interval '2 hours')
                  or (s.how_often = 'weekly' and v_week and coalesce(s.last_sent_at, s.created_at) < now() - interval '2 hours'))
            order by coalesce(s.last_sent_at, s.created_at) limit v_max for update skip locked loop
    v_since := coalesce(a.last_sent_at, a.created_at);
    select count(*)::int, (array_agg(l.id order by l.live_at desc))[1] into v_new, v_first from horsegpt.listings l
     where l.status = 'active' and l.live_at > v_since and l.seller_id <> a.owner_id and horsegpt.market_ad_fits(l, a.filters, a.owner_id) and horsegpt.listing_open_to(l.id, a.owner_id);
    update horsegpt.listing_alerts set last_sent_at = now() where id = a.id;
    if v_new > 0 then
      perform horsegpt.notify(a.owner_id, 'messages', 'ad_match', case when v_new = 1 then 'A new ad fits your search' else v_new || ' new ads fit your search' end, a.label,
        case when v_new = 1 then '/market/' || v_first else '/market/saved?open=' || a.id end, null, 'listing_alert', a.id);
      v_n := v_n + 1;
    end if;
  end loop;
  -- wanted ads
  for a in select w.* from horsegpt.market_wants w where w.status = 'open' and w.closes_at > now() and coalesce(w.last_sent_at, w.created_at) < now() - interval '1 minute' order by coalesce(w.last_sent_at, w.created_at) limit v_max for update skip locked loop
    select count(*)::int, (array_agg(l.id order by l.live_at desc))[1] into v_new, v_first from horsegpt.listings l
     where l.status = 'active' and l.live_at > coalesce(a.last_sent_at, a.created_at) and l.seller_id <> a.user_id and horsegpt.market_ad_fits(l, a.filters, a.user_id) and horsegpt.listing_open_to(l.id, a.user_id);
    update horsegpt.market_wants set last_sent_at = now() where id = a.id;
    if v_new > 0 then
      perform horsegpt.notify(a.user_id, 'messages', 'ad_match', 'A new ad fits what you are looking for', a.title, '/market/' || v_first, null, 'market_want', a.id);
      v_n := v_n + 1;
    end if;
  end loop;
  -- price drops on saved ads, once for each new price
  for r in select s.user_id, l.id, l.title, l.price_cents, l.drop_from_cents from horsegpt.listings l join horsegpt.listing_saves s on s.listing_id = l.id
            where l.status = 'active' and l.dropped_at > now() - interval '1 day' and l.dropped_at < now() - interval '5 minutes' and s.created_at < l.dropped_at and horsegpt.listing_open_to(l.id, s.user_id)
              and not exists (select 1 from horsegpt.market_notices n where n.user_id = s.user_id and n.kind = 'price_drop' and n.about = l.id and n.detail = l.price_cents::text) limit v_max loop
    insert into horsegpt.market_notices (user_id, kind, about, detail) values (r.user_id, 'price_drop', r.id, r.price_cents::text) on conflict do nothing;
    if found then
      perform horsegpt.notify(r.user_id, 'messages', 'ad_price_drop', 'The price dropped on an ad you saved', r.title || ': $' || to_char(r.price_cents / 100.0, 'FM999,999,999,990') || ', was $' || to_char(r.drop_from_cents / 100.0, 'FM999,999,999,990'), '/market/' || r.id, null, 'listing', r.id);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

-- Questions sent to a parent stay with the parent.
create or replace function horsegpt.inquiry_quiet(p_listing uuid, p_buyer uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.listings l where l.id = p_listing and horsegpt.market_quiet_me(l.seller_id, p_buyer));
$$;
create policy listing_inquiries_quiet on horsegpt.listing_inquiries as restrictive for select to authenticated using (buyer_id = (select auth.uid()) or not horsegpt.inquiry_quiet(listing_id, buyer_id));

CREATE OR REPLACE FUNCTION horsegpt.my_listing_inquiries()
 RETURNS TABLE(id uuid, listing_id uuid, listing_title text, buyer_label text, kind text, body text, offer_cents bigint, status text, dm_thread_id uuid, created_at timestamp with time zone, lead_id uuid, lead_status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select i.id, i.listing_id, l.title, horsegpt.member_label(i.buyer_id, null), i.kind, case when q.quiet then horsegpt.market_quiet_line() else i.body end, i.offer_cents, i.status,
         case when not q.quiet then i.dm_thread_id end, i.created_at, ld.id, ld.status
  from horsegpt.listing_inquiries i join horsegpt.listings l on l.id = i.listing_id
  cross join lateral (select horsegpt.market_quiet_me(l.seller_id, i.buyer_id) quiet) q
  left join lateral (select sl.id, sl.status from horsegpt.sales_leads sl
                     where sl.listing_ref = i.listing_id and sl.buyer_user_id = i.buyer_id
                     order by sl.created_at desc limit 1) ld on true
  where horsegpt.is_member() and (l.seller_id = (select auth.uid())
        or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id)))
    and not horsegpt.blocked_by_me(i.buyer_id)
  order by i.created_at desc
  limit 500;
$$;

revoke all on function horsegpt.ad_cleared(uuid, text), horsegpt.ad_content(horsegpt.listings), horsegpt.market_quiet(uuid, uuid), horsegpt.market_quiet_me(uuid, uuid), horsegpt.market_acts_for(uuid, uuid), horsegpt.market_quiet_line(), horsegpt.inquiry_quiet(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.market_quiet_me(uuid, uuid), horsegpt.inquiry_quiet(uuid, uuid) to authenticated;
revoke all on function horsegpt.is_my_child(uuid), horsegpt.listing_open_to(uuid, uuid), horsegpt.market_tell_parents(uuid, text, text, uuid, text), horsegpt.guard_listing_minor(), horsegpt.note_price_change(), horsegpt.listing_parent_answer(uuid, boolean), horsegpt.market_ad_fits(horsegpt.listings, jsonb, uuid),
  horsegpt.ad_up_days(), horsegpt.market_num(text), horsegpt.listing_section(text, jsonb), horsegpt.market_miles(double precision, double precision, double precision, double precision),
  horsegpt.market_find(jsonb), horsegpt.market_usual_price(text, jsonb, text, text, integer), horsegpt.listing_touch(uuid, text), horsegpt.listing_private_save(uuid, jsonb), horsegpt.listing_question_ask(uuid, text), horsegpt.listing_question_answer(uuid, text),
  horsegpt.listing_question_drop(uuid), horsegpt.listing_questions_list(uuid), horsegpt.listing_report(uuid, text, text), horsegpt.listing_reports_open(), horsegpt.listing_report_decide(uuid, boolean, text), horsegpt.listing_groups_set(uuid, uuid[]),
  horsegpt.want_save(uuid, jsonb), horsegpt.want_close(uuid, boolean), horsegpt.wants_find(jsonb), horsegpt.want_answer(uuid, uuid, text), horsegpt.market_alerts_run() from public, anon, authenticated;
grant execute on function horsegpt.is_my_child(uuid), horsegpt.ad_up_days(), horsegpt.market_num(text), horsegpt.listing_section(text, jsonb), horsegpt.market_miles(double precision, double precision, double precision, double precision),
  horsegpt.listing_parent_answer(uuid, boolean), horsegpt.market_find(jsonb), horsegpt.market_usual_price(text, jsonb, text, text, integer), horsegpt.listing_touch(uuid, text), horsegpt.listing_private_save(uuid, jsonb), horsegpt.listing_question_ask(uuid, text),
  horsegpt.listing_question_answer(uuid, text), horsegpt.listing_question_drop(uuid), horsegpt.listing_questions_list(uuid), horsegpt.listing_report(uuid, text, text), horsegpt.listing_reports_open(), horsegpt.listing_report_decide(uuid, boolean, text),
  horsegpt.listing_groups_set(uuid, uuid[]), horsegpt.want_save(uuid, jsonb), horsegpt.want_close(uuid, boolean), horsegpt.wants_find(jsonb), horsegpt.want_answer(uuid, uuid, text) to authenticated;
grant execute on function horsegpt.market_alerts_run() to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('listing_private', 'id', '{id}', 'listing_offer_order', 'listing_private', null, null, null, 'belongs_to', true, true, 'What only the seller sees about an ad, made a node when first looked up'),
  ('listing_price_changes', 'id', '{id}', 'listing_offer_order', 'listing_price_change', null, null, null, 'belongs_to', true, true, 'An asking price an ad had, made a node when first looked up'),
  ('listing_questions', 'id', '{id}', 'listing_offer_order', 'listing_question', null, null, 'asked_by', 'belongs_to', true, true, 'A question about an ad, made a node when first looked up'),
  ('listing_reports', 'id', '{id}', 'listing_offer_order', 'listing_report', null, null, 'reporter', 'belongs_to', true, true, 'A report about an ad, made a node when first looked up'),
  ('listing_groups', 'id', '{id}', 'listing_offer_order', 'listing_group', null, null, null, 'belongs_to', true, true, 'An ad on a group board, made a node when first looked up'),
  ('market_wants', 'id', '{id}', 'listing_offer_order', 'market_want', null, 'title', 'user_id', 'belongs_to', true, true, 'A wanted ad, made a node when first looked up'),
  ('market_notices', 'id', '{id}', 'listing_offer_order', 'market_notice', null, null, 'user_id', 'belongs_to', true, true, 'A marketplace notice that was sent, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger listing_private_node after delete on horsegpt.listing_private for each row execute function core.sync_node_trigger();
create trigger listing_price_changes_node after delete on horsegpt.listing_price_changes for each row execute function core.sync_node_trigger();
create trigger listing_questions_node after delete on horsegpt.listing_questions for each row execute function core.sync_node_trigger();
create trigger listing_reports_node after delete on horsegpt.listing_reports for each row execute function core.sync_node_trigger();
create trigger listing_groups_node after delete on horsegpt.listing_groups for each row execute function core.sync_node_trigger();
create trigger market_wants_node after delete on horsegpt.market_wants for each row execute function core.sync_node_trigger();
create trigger market_notices_node after delete on horsegpt.market_notices for each row execute function core.sync_node_trigger();
