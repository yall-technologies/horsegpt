-- ===========================================================================
-- HorseGPT Wave 4: marketplace, sales and online auctions, stallion directory and breeding additions (2026-12-16)
-- Target: Supabase project "HorseGPT APP", schemas horsegpt and horsegpt_lockbox (+ one private storage bucket).
-- Never touches public, fleet_ops, mail, or the registry project (yalls-backend).
-- Contract: Wave 4 contract Doc https://docs.google.com/document/d/1W9c1COi9jnZBxIAjaYGAV7Vc1Z_AXrfth4AJ_u8CFtA section B. Tests: web/supabase/test/rls_wave4.mjs.
--
-- WHAT THIS ADDS (plain English)
--   * Ads (listings) for horses for sale, lease, share or rehome, stallion service, tack, trailers, property and
--     equipment. Drafts are private; active ads are seen by members only. Saved ads and saved searches.
--   * Questions, trial requests, offers and visit requests on an ad. Each one opens (or reuses) a private message
--     thread with the seller and adds a lead to the seller's sales leads (the buyer shows as "Member 1024", never a name).
--   * Seller reviews: only someone who asked about that ad can review; one review per ad; the seller may reply once.
--   * Online auctions (timed sales) with lots, bids, proxy (maximum) bids, a hidden reserve, a 2-minute anti-snipe
--     extension and 60 bids an hour per member. Bids are offers only: HorseGPT takes no money for horses.
--   * Paid "featured ad" orders (7 or 30 days), paid through the existing Stripe test checkout; only the Stripe
--     webhook (service role) marks them paid and sets the ad's featured date.
--   * A stallion directory (members' own stallions that are taking bookings), breeding requests to a stallion,
--     and a breeding board (this season's mares and stallion bookings with due dates and next checks).
--   * Private storage bucket "listings" for ad photos (folder per member; members see photos of active ads only).
--
-- CHANGES TO EXISTING OBJECTS (called out)
--   * horsegpt.breedings: new columns recipient_name, recipient_animal_id, contract_id, fee_cents, fee_paid_cents
--     (+ column grants, + a guard trigger that checks the recipient horse and contract can be seen).
--   * horsegpt.system_settings: new row 'featured_ad_prices' (only if missing; billing thread owns the numbers).
--   * pg_cron job "horsegpt-market-tick" every minute (closes ended auction lots, expires old ads), only if pg_cron exists.
--
-- APPLY: in four pieces (see Wave 4 apply Doc https://docs.google.com/document/d/1Q5a9TKhzWU8_ac3A-iZI6bEqeXu54Si7xNzFb_Cn6Pg); each piece ends with row security on and anon revoked.
-- UNDO:  web/supabase/undo/UNDO_20261217050000_horsegpt_wave4_market.sql
-- ===========================================================================

-- ===========================================================================
-- PIECE 1 OF 4: helpers, listings, saves, alerts, storage bucket
-- ===========================================================================

-- A member as other members see them on the market: the farm/business page they chose (if it is theirs and
-- visible), else "Member 1024". Never a personal name.
create or replace function horsegpt.member_label(p_user uuid, p_profile uuid default null)
returns text language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.is_member() then null else coalesce(
    (select p.name from horsegpt.profiles p
      where p_profile is not null and p.id = p_profile and p.visibility = 'members' and p.hidden_at is null
        and p.kind in ('farm', 'business', 'trainer', 'producer')
        and (p.owner_id = p_user or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id
             and m.user_id = p_user and m.status = 'active' and m.role = 'admin'))),
    (select 'Member ' || a.member_no from horsegpt.accounts a where a.user_id = p_user),
    'Member') end;
$$;

-- The page slug that goes with member_label (null when the label is "Member 1024").
create or replace function horsegpt.member_page_slug(p_user uuid, p_profile uuid)
returns text language sql stable security definer set search_path = '' as $$
  select p.slug from horsegpt.profiles p
  where horsegpt.is_member() and p_profile is not null and p.id = p_profile and p.visibility = 'members'
    and p.hidden_at is null and p.kind in ('farm', 'business', 'trainer', 'producer')
    and (p.owner_id = p_user or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id
         and m.user_id = p_user and m.status = 'active' and m.role = 'admin'));
$$;

create table horsegpt.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  kind text not null check (kind in ('horse_sale', 'horse_lease', 'horse_share', 'rehome', 'stallion_service', 'tack',
    'trailer', 'property', 'equipment')),
  status text not null default 'draft' check (status in ('draft', 'active', 'pending', 'sold', 'withdrawn', 'expired')),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (description is null or char_length(description) <= 5000),
  price_cents bigint check (price_cents is null or price_cents between 0 and 10000000000),
  price_mode text not null default 'fixed' check (price_mode in ('fixed', 'obo', 'call', 'free', 'auction', 'adoption_fee')),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  registry_horse_id text check (registry_horse_id is null or char_length(registry_horse_id) <= 80),
  breed text check (breed is null or char_length(breed) <= 60),
  sex text check (sex is null or sex in ('mare', 'stallion', 'gelding', 'filly', 'colt', 'unknown')),
  color text check (color is null or char_length(color) <= 40),
  foal_year int check (foal_year is null or foal_year between 1950 and 2100),
  height_hands numeric(3, 1) check (height_hands is null or height_hands between 8 and 20),
  disciplines text[] not null default '{}' check (cardinality(disciplines) <= 12),
  sire text check (sire is null or char_length(sire) <= 120),
  dam text check (dam is null or char_length(dam) <= 120),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 8000),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 20),
  video_url text check (video_url is null or (video_url ~ '^https://[^ ]+$' and char_length(video_url) <= 500)),
  share_records boolean not null default false,
  featured_until timestamptz,
  views int not null default 0 check (views >= 0),
  expires_at timestamptz not null default now() + interval '60 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index listings_seller_idx on horsegpt.listings (seller_id, created_at desc);
create index listings_profile_idx on horsegpt.listings (profile_id);
create index listings_animal_idx on horsegpt.listings (animal_id);
create index listings_active_idx on horsegpt.listings (kind, created_at desc) where status = 'active';
create index listings_featured_idx on horsegpt.listings (featured_until) where status = 'active' and featured_until is not null;
create index listings_expiry_idx on horsegpt.listings (expires_at) where status = 'active';
create trigger listings_touch before update on horsegpt.listings for each row execute function horsegpt.touch_updated_at();

-- Who may see an ad: active and not expired to members (owner not blocked either way, seller account active);
-- the seller, page admins of the ad's page and HorseGPT admins see all of theirs.
create or replace function horsegpt.can_view_listing(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.listings l
    where l.id = p_listing and horsegpt.is_member() and (
      l.seller_id = (select auth.uid())
      or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id))
      or horsegpt.is_admin()
      or (l.status = 'active' and l.expires_at > now() and horsegpt.account_active(l.seller_id)
          and not horsegpt.blocked_either(l.seller_id))));
$$;

-- Is the ad the signed-in member's (seller or admin of the ad's page)?
create or replace function horsegpt.listing_is_mine(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.listings l
    where l.id = p_listing and (l.seller_id = (select auth.uid())
      or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id))));
$$;

-- Guard: sellers cannot set featured_until or views or move an ad to someone else; an active ad needs a title, a kind
-- and a photo (tack and property may go without); photos must sit in the seller's own folder; 20 new ads a day.
create or replace function horsegpt.guard_listing()
returns trigger language plpgsql set search_path = '' as $$
declare v_svc boolean := coalesce(current_setting('horsegpt.allow_listing_system', true), 'off') = 'on'
                         or (select auth.uid()) is null;
begin
  if tg_op = 'INSERT' then
    if not v_svc and (new.featured_until is not null or new.views <> 0) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if not v_svc and not horsegpt.is_admin() and (select count(*) from horsegpt.listings l
         where l.seller_id = new.seller_id and l.created_at > now() - interval '1 day') >= 20 then
      raise exception 'HG_RATE_LIMIT: 20 new ads a day; try again tomorrow' using errcode = '54000';
    end if;
    new.expires_at := now() + interval '60 days';
  else
    if not v_svc and (new.featured_until is distinct from old.featured_until or new.views is distinct from old.views) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if new.seller_id is distinct from old.seller_id then
      raise exception 'HG_LISTING_LOCKED: an ad cannot move to another member' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    -- (re)activating starts a fresh 60 days
    if new.status = 'active' and old.status <> 'active' and not v_svc then
      new.expires_at := now() + interval '60 days';
    end if;
  end if;
  if exists (select 1 from jsonb_array_elements(new.photos) e
             where jsonb_typeof(e) <> 'object' or coalesce(e ->> 'path', '') not like new.seller_id::text || '/%'
                or char_length(e ->> 'path') > 300 or char_length(coalesce(e ->> 'alt', '')) > 200) then
    raise exception 'HG_LISTING_PHOTO: upload photos to your own folder first' using errcode = '22023';
  end if;
  if new.status = 'active' and (char_length(btrim(new.title)) < 3 or new.kind is null
       or (jsonb_array_length(new.photos) = 0 and new.kind not in ('tack', 'property'))) then
    raise exception 'HG_LISTING_INCOMPLETE: add a title and at least one photo before the ad goes live' using errcode = '22023';
  end if;
  if new.price_mode = 'free' then new.price_cents := null; end if;
  return new;
end $$;
create trigger listings_guard before insert or update on horsegpt.listings
  for each row execute function horsegpt.guard_listing();

create table horsegpt.listing_saves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index listing_saves_listing_idx on horsegpt.listing_saves (listing_id);

create table horsegpt.listing_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  filters jsonb not null default '{}'::jsonb check (jsonb_typeof(filters) = 'object' and pg_column_size(filters) <= 4000),
  created_at timestamptz not null default now(),
  last_matched_at timestamptz
);
create index listing_alerts_owner_idx on horsegpt.listing_alerts (owner_id);

-- row security (piece 1)
alter table horsegpt.listings enable row level security;
alter table horsegpt.listings force row level security;
alter table horsegpt.listing_saves enable row level security;
alter table horsegpt.listing_saves force row level security;
alter table horsegpt.listing_alerts enable row level security;
alter table horsegpt.listing_alerts force row level security;

-- (seller and page admins are checked on the row itself so a new ad is visible to its own insert ... returning)
create policy listings_select on horsegpt.listings for select to authenticated
  using (seller_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id))
    or horsegpt.can_view_listing(id));
create policy listings_insert on horsegpt.listings for insert to authenticated
  with check (seller_id = (select auth.uid()) and horsegpt.is_member()
    and (profile_id is null or horsegpt.is_team_admin(profile_id))
    and (animal_id is null or horsegpt.can_manage_animal(animal_id)));
create policy listings_update on horsegpt.listings for update to authenticated
  using (seller_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id)))
  with check ((seller_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id)))
    and horsegpt.is_member()
    and (profile_id is null or horsegpt.is_team_admin(profile_id))
    and (animal_id is null or horsegpt.can_manage_animal(animal_id)));
create policy listings_delete on horsegpt.listings for delete to authenticated
  using (seller_id = (select auth.uid()));

create policy listing_saves_select on horsegpt.listing_saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy listing_saves_insert on horsegpt.listing_saves for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.can_view_listing(listing_id));
create policy listing_saves_delete on horsegpt.listing_saves for delete to authenticated
  using (user_id = (select auth.uid()));

create policy listing_alerts_select on horsegpt.listing_alerts for select to authenticated
  using (owner_id = (select auth.uid()));
create policy listing_alerts_insert on horsegpt.listing_alerts for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
    and (select count(*) from horsegpt.listing_alerts a where a.owner_id = (select auth.uid())) < 20);
create policy listing_alerts_update on horsegpt.listing_alerts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy listing_alerts_delete on horsegpt.listing_alerts for delete to authenticated
  using (owner_id = (select auth.uid()));

-- storage: private bucket "listings" (photos only). Folder per member: <user id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listings', 'listings', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- May the signed-in member see this ad photo? Own folder, or the photo belongs to an ad they can see.
create or replace function horsegpt.listing_photo_visible(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
    or exists (select 1 from horsegpt.listings l
               where l.seller_id::text = split_part(p_name, '/', 1)
                 and l.photos @> jsonb_build_array(jsonb_build_object('path', p_name))
                 and horsegpt.can_view_listing(l.id)));
$$;

create policy horsegpt_listings_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_listings_update on storage.objects for update to authenticated
  using (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_listings_delete on storage.objects for delete to authenticated
  using (bucket_id = 'listings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_listings_select on storage.objects for select to authenticated
  using (bucket_id = 'listings' and horsegpt.listing_photo_visible(name));

-- grants (piece 1). Rows are still decided by row security. anon gets nothing.
revoke all on horsegpt.listings, horsegpt.listing_saves, horsegpt.listing_alerts from public, anon, authenticated;
grant all on horsegpt.listings, horsegpt.listing_saves, horsegpt.listing_alerts to service_role;
grant select, delete on horsegpt.listings to authenticated;
grant insert (profile_id, kind, status, title, description, price_cents, price_mode, animal_id, registry_horse_id, breed, sex,
  color, foal_year, height_hands, disciplines, sire, dam, city, state, details, photos, video_url, share_records)
  on horsegpt.listings to authenticated;
grant update (profile_id, kind, status, title, description, price_cents, price_mode, animal_id, registry_horse_id, breed, sex,
  color, foal_year, height_hands, disciplines, sire, dam, city, state, details, photos, video_url, share_records)
  on horsegpt.listings to authenticated;
grant select, insert (listing_id), delete on horsegpt.listing_saves to authenticated;
grant select, insert (label, filters), update (label, filters, last_matched_at), delete on horsegpt.listing_alerts to authenticated;
revoke all on function horsegpt.member_label(uuid, uuid), horsegpt.member_page_slug(uuid, uuid),
  horsegpt.can_view_listing(uuid), horsegpt.listing_is_mine(uuid), horsegpt.guard_listing(),
  horsegpt.listing_photo_visible(text) from public, anon;
grant execute on function horsegpt.member_label(uuid, uuid), horsegpt.member_page_slug(uuid, uuid),
  horsegpt.can_view_listing(uuid), horsegpt.listing_is_mine(uuid), horsegpt.listing_photo_visible(text) to authenticated;

-- ===========================================================================
-- PIECE 2 OF 4: inquiries, reviews, featured-ad orders and the market functions
-- ===========================================================================

create table horsegpt.listing_inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  buyer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('question', 'trial', 'offer', 'visit')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  offer_cents bigint check (offer_cents is null or offer_cents between 1 and 10000000000),
  status text not null default 'open' check (status in ('open', 'answered', 'accepted', 'declined', 'closed')),
  dm_thread_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint listing_inquiries_offer check (kind <> 'offer' or offer_cents is not null)
);
create index listing_inquiries_listing_idx on horsegpt.listing_inquiries (listing_id, created_at desc);
create index listing_inquiries_buyer_idx on horsegpt.listing_inquiries (buyer_id, created_at desc);
create trigger listing_inquiries_touch before update on horsegpt.listing_inquiries
  for each row execute function horsegpt.touch_updated_at();

-- Buyers may only close their own inquiry; sellers move it through answered / accepted / declined / closed.
create or replace function horsegpt.guard_listing_inquiry()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not horsegpt.listing_is_mine(old.listing_id)
     and new.status is distinct from old.status and new.status <> 'closed' then
    raise exception 'HG_INQUIRY_LOCKED: only the seller can answer, accept or decline' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger listing_inquiries_guard before update on horsegpt.listing_inquiries
  for each row execute function horsegpt.guard_listing_inquiry();

create table horsegpt.seller_reviews (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users (id) on delete cascade,
  reviewer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  listing_id uuid references horsegpt.listings (id) on delete set null,
  rating int not null check (rating between 1 and 5),
  body text check (body is null or char_length(body) <= 1000),
  reply text check (reply is null or char_length(reply) <= 1000),
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reviewer_id, listing_id),
  constraint seller_reviews_not_self check (reviewer_id <> seller_id)
);
create index seller_reviews_seller_idx on horsegpt.seller_reviews (seller_id, created_at desc);
create index seller_reviews_listing_idx on horsegpt.seller_reviews (listing_id);

-- May the signed-in member review this seller for this ad? They asked about the ad, and it is that seller's ad.
create or replace function horsegpt.can_review_listing(p_listing uuid, p_seller uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and p_seller <> (select auth.uid()) and exists (
    select 1 from horsegpt.listing_inquiries i join horsegpt.listings l on l.id = i.listing_id
    where i.listing_id = p_listing and i.buyer_id = (select auth.uid()) and l.seller_id = p_seller);
$$;

-- Reviewer edits rating and words; the seller writes one reply. Nobody else changes anything.
create or replace function horsegpt.guard_seller_review()
returns trigger language plpgsql set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return new; end if;
  if (new.rating is distinct from old.rating or new.body is distinct from old.body) and v_me <> old.reviewer_id then
    raise exception 'HG_REVIEW_LOCKED: only the reviewer can change a review' using errcode = '42501';
  end if;
  if new.reply is distinct from old.reply then
    if v_me <> old.seller_id then
      raise exception 'HG_REVIEW_LOCKED: only the seller can reply' using errcode = '42501';
    end if;
    if old.reply is not null then
      raise exception 'HG_REVIEW_LOCKED: the seller can reply once' using errcode = '42501';
    end if;
    new.replied_at := now();
  end if;
  new.seller_id := old.seller_id; new.reviewer_id := old.reviewer_id; new.listing_id := old.listing_id;
  new.created_at := old.created_at;
  return new;
end $$;
create trigger seller_reviews_guard before update on horsegpt.seller_reviews
  for each row execute function horsegpt.guard_seller_review();

create table horsegpt.listing_feature_orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  buyer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  days int not null check (days in (7, 30)),
  amount_cents bigint not null check (amount_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  stripe_session_id text check (stripe_session_id is null or char_length(stripe_session_id) <= 200),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index listing_feature_orders_listing_idx on horsegpt.listing_feature_orders (listing_id);
create index listing_feature_orders_buyer_idx on horsegpt.listing_feature_orders (buyer_id, created_at desc);
create unique index listing_feature_orders_session on horsegpt.listing_feature_orders (stripe_session_id)
  where stripe_session_id is not null;

-- Featured ad prices in cents. Kinnon 2026-12-16 03:27Z: featured ads are FREE FOR EVERYONE until there is a big
-- base of paid subscribers. Price 0 = featured at once, no checkout. The paid Stripe path stays built but is off:
-- to switch it on later, set nonzero cents here (e.g. {"7":1500,"30":4500}); members in the first month of a paid
-- plan stay free (Kinnon 03:22Z).
insert into horsegpt.system_settings (key, value, is_public, owner_only, description)
values ('featured_ad_prices', '{"7": 0, "30": 0}'::jsonb, false, true,
        'Featured ad price in cents by days (7 or 30). 0 = free for everyone (Kinnon, Dec 16). Always free in the first month of a paid plan.')
on conflict (key) do nothing;

-- Lockbox: one view counted per member per ad per day.
create table horsegpt_lockbox.listing_views (
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  viewer_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  primary key (listing_id, viewer_id, day)
);
create index lockbox_listing_views_viewer_idx on horsegpt_lockbox.listing_views (viewer_id);

-- row security (piece 2)
alter table horsegpt.listing_inquiries enable row level security;
alter table horsegpt.listing_inquiries force row level security;
alter table horsegpt.seller_reviews enable row level security;
alter table horsegpt.seller_reviews force row level security;
alter table horsegpt.listing_feature_orders enable row level security;
alter table horsegpt.listing_feature_orders force row level security;
alter table horsegpt_lockbox.listing_views enable row level security;
alter table horsegpt_lockbox.listing_views force row level security;

create policy listing_inquiries_select on horsegpt.listing_inquiries for select to authenticated
  using (buyer_id = (select auth.uid()) or horsegpt.listing_is_mine(listing_id));
create policy listing_inquiries_update on horsegpt.listing_inquiries for update to authenticated
  using (buyer_id = (select auth.uid()) or horsegpt.listing_is_mine(listing_id))
  with check (buyer_id = (select auth.uid()) or horsegpt.listing_is_mine(listing_id));

create policy seller_reviews_select on horsegpt.seller_reviews for select to authenticated
  using (horsegpt.is_member());
create policy seller_reviews_insert on horsegpt.seller_reviews for insert to authenticated
  with check (reviewer_id = (select auth.uid()) and listing_id is not null
    and horsegpt.can_review_listing(listing_id, seller_id));
create policy seller_reviews_update on horsegpt.seller_reviews for update to authenticated
  using (reviewer_id = (select auth.uid()) or seller_id = (select auth.uid()))
  with check (reviewer_id = (select auth.uid()) or seller_id = (select auth.uid()));
create policy seller_reviews_delete on horsegpt.seller_reviews for delete to authenticated
  using (reviewer_id = (select auth.uid()) or horsegpt.is_admin());

create policy listing_feature_orders_select on horsegpt.listing_feature_orders for select to authenticated
  using (buyer_id = (select auth.uid()) or horsegpt.is_admin());

-- Market search: active ads as cards (max 50 a page). Rows come through row security (members, not blocked).
create or replace function horsegpt.market_search(p_kind text default null, p_q text default null, p_breed text default null,
  p_sex text default null, p_discipline text default null, p_state text default null, p_min_cents bigint default null,
  p_max_cents bigint default null, p_min_age int default null, p_max_age int default null, p_sort text default 'new',
  p_limit int default 24, p_offset int default 0)
returns table (id uuid, kind text, title text, price_cents bigint, price_mode text, breed text, sex text, color text,
  foal_year int, city text, state text, photo_path text, featured boolean, saved boolean, seller_label text,
  created_at timestamptz, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  with f as (
    select left(btrim(translate(coalesce(p_q, ''), '%_\', '')), 80) q,
           extract(year from now())::int y
  )
  select l.id, l.kind, l.title, l.price_cents, l.price_mode, l.breed, l.sex, l.color, l.foal_year, l.city, l.state,
         l.photos -> 0 ->> 'path', coalesce(l.featured_until > now(), false),
         exists (select 1 from horsegpt.listing_saves s where s.listing_id = l.id and s.user_id = (select auth.uid())),
         horsegpt.member_label(l.seller_id, l.profile_id), l.created_at, count(*) over ()
  from horsegpt.listings l, f
  where horsegpt.is_member() and l.status = 'active' and l.expires_at > now()
    and (p_kind is null or l.kind = p_kind
         or (p_kind = 'lease_share' and l.kind in ('horse_lease', 'horse_share')))
    and (f.q = '' or l.title ilike '%' || f.q || '%' or l.description ilike '%' || f.q || '%'
         or l.breed ilike '%' || f.q || '%' or l.sire ilike '%' || f.q || '%' or l.dam ilike '%' || f.q || '%')
    and (p_breed is null or l.breed ilike p_breed)
    and (p_sex is null or l.sex = p_sex)
    and (p_discipline is null or p_discipline = any (l.disciplines))
    and (p_state is null or l.state = upper(p_state))
    and (p_min_cents is null or l.price_cents >= p_min_cents)
    and (p_max_cents is null or l.price_cents <= p_max_cents)
    and (p_min_age is null or l.foal_year <= f.y - p_min_age)
    and (p_max_age is null or l.foal_year >= f.y - p_max_age)
  order by
    case when p_sort = 'featured' or p_sort is null then coalesce(l.featured_until > now(), false) end desc nulls last,
    case when p_sort = 'price_low' then l.price_cents end asc nulls last,
    case when p_sort = 'price_high' then l.price_cents end desc nulls last,
    l.created_at desc, l.id
  limit least(greatest(coalesce(p_limit, 24), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
$$;

-- One ad with its seller card and auction lot (if in a live auction). Counts one view per member per day.
create or replace function horsegpt.market_listing(p_id uuid)
returns table (id uuid, seller_id uuid, kind text, status text, title text, description text, price_cents bigint,
  price_mode text, animal_id uuid, registry_horse_id text, breed text, sex text, color text, foal_year int,
  height_hands numeric, disciplines text[], sire text, dam text, city text, state text, details jsonb, photos jsonb,
  video_url text, share_records boolean, featured boolean, views int, expires_at timestamptz, created_at timestamptz,
  updated_at timestamptz, seller_label text, seller_profile_slug text, seller_rating numeric, seller_reviews int,
  is_mine boolean, saved boolean, lot_id uuid, lot_current_cents bigint, lot_ends_at timestamptz, lot_reserve_met boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n int;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.can_view_listing(p_id) then return; end if;
  if not horsegpt.listing_is_mine(p_id) then
    insert into horsegpt_lockbox.listing_views (listing_id, viewer_id) values (p_id, v_me) on conflict do nothing;
    get diagnostics v_n = row_count;
    if v_n > 0 then
      perform set_config('horsegpt.allow_listing_system', 'on', true);
      update horsegpt.listings l set views = l.views + 1 where l.id = p_id;
      perform set_config('horsegpt.allow_listing_system', 'off', true);
    end if;
  end if;
  return query
    select l.id, l.seller_id, l.kind, l.status, l.title, l.description, l.price_cents, l.price_mode, l.animal_id,
           l.registry_horse_id, l.breed, l.sex, l.color, l.foal_year, l.height_hands, l.disciplines, l.sire, l.dam,
           l.city, l.state, l.details, l.photos, l.video_url, l.share_records, coalesce(l.featured_until > now(), false),
           l.views, l.expires_at, l.created_at, l.updated_at,
           horsegpt.member_label(l.seller_id, l.profile_id), horsegpt.member_page_slug(l.seller_id, l.profile_id),
           (select round(avg(r.rating), 1) from horsegpt.seller_reviews r where r.seller_id = l.seller_id),
           (select count(*)::int from horsegpt.seller_reviews r where r.seller_id = l.seller_id),
           horsegpt.listing_is_mine(l.id),
           exists (select 1 from horsegpt.listing_saves s where s.listing_id = l.id and s.user_id = v_me),
           lot.id, lot.current_cents, lot.ends_at,
           case when lot.id is null then null
                else coalesce(lot.current_cents >= (select r.reserve_cents from horsegpt_lockbox.auction_reserves r
                                                    where r.lot_id = lot.id), lot.bid_count > 0) end
    from horsegpt.listings l
    left join lateral (
      select al.id, al.current_cents, al.ends_at, al.bid_count from horsegpt.auction_lots al
      join horsegpt.auctions a on a.id = al.auction_id
      where al.listing_id = l.id and a.status = 'live' and al.status = 'open'
      order by al.ends_at limit 1) lot on true
    where l.id = p_id;
end $$;

-- Contact a seller: question, trial request, offer or visit. Opens (or reuses) a private thread with the seller,
-- sends the message, and adds a lead to the seller's sales leads (buyer shown as "Member 1024"). 20 a day.
create or replace function horsegpt.listing_contact(p_listing uuid, p_kind text, p_body text, p_offer_cents bigint default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid()); v_l horsegpt.listings%rowtype; v_thread uuid; v_id uuid; v_text text;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.listings l where l.id = p_listing;
  if not found or not horsegpt.can_view_listing(p_listing) or v_l.status <> 'active' or v_l.expires_at <= now() then
    raise exception 'HG_NOT_FOUND: this ad is not open' using errcode = '22023';
  end if;
  if v_l.seller_id = v_me or horsegpt.listing_is_mine(p_listing) then
    raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_l.seller_id) then
    raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('question', 'trial', 'offer', 'visit') then
    raise exception 'HG_BAD_KIND: pick question, trial, offer or visit' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'HG_BAD_BODY: write a message (up to 2000 characters)' using errcode = '22023';
  end if;
  if p_kind = 'offer' and (p_offer_cents is null or p_offer_cents < 1 or p_offer_cents > 10000000000) then
    raise exception 'HG_BAD_OFFER: enter your offer' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_inquiries i where i.buyer_id = v_me and i.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 messages to sellers a day; try again tomorrow' using errcode = '54000';
  end if;
  v_thread := horsegpt.dm_open(v_l.seller_id);   -- raises HG_DM_NOT_ALLOWED (blocked, youth rule, unavailable)
  v_text := case p_kind when 'question' then 'Question' when 'trial' then 'Trial request' when 'offer' then 'Offer'
                        else 'Visit request' end
            || ' about your ad "' || v_l.title || '"'
            || case when p_kind = 'offer' then ': $' || to_char(p_offer_cents / 100.0, 'FM999,999,999,990.00') else '' end
            || E'\n\n' || v_body;
  perform horsegpt.dm_send(v_thread, left(v_text, 4000), '[]'::jsonb,
    case when v_l.animal_id is not null then jsonb_build_object('kind', 'animal', 'id', v_l.animal_id) end);
  insert into horsegpt.listing_inquiries (listing_id, buyer_id, kind, body, offer_cents, dm_thread_id)
  values (p_listing, v_me, p_kind, v_body, case when p_kind = 'offer' then p_offer_cents end, v_thread)
  returning id into v_id;
  insert into horsegpt.sales_leads (created_by, barn_id, animal_id, buyer_name, buyer_user_id, source, status, listing_ref, notes)
  values (v_l.seller_id, null, v_l.animal_id, left(horsegpt.member_label(v_me, null), 120), v_me, 'HorseGPT market',
          case p_kind when 'offer' then 'offer' when 'visit' then 'visit' when 'trial' then 'visit' else 'new' end,
          p_listing, left(v_body, 2000));
  return v_id;
end $$;

-- The seller's leads view: inquiries on my ads (buyer shown by member label, never a name).
create or replace function horsegpt.my_listing_inquiries()
returns table (id uuid, listing_id uuid, listing_title text, buyer_label text, kind text, body text, offer_cents bigint,
  status text, dm_thread_id uuid, created_at timestamptz, lead_id uuid, lead_status text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.listing_id, l.title, horsegpt.member_label(i.buyer_id, null), i.kind, i.body, i.offer_cents, i.status,
         i.dm_thread_id, i.created_at, ld.id, ld.status
  from horsegpt.listing_inquiries i join horsegpt.listings l on l.id = i.listing_id
  left join lateral (select sl.id, sl.status from horsegpt.sales_leads sl
                     where sl.listing_ref = i.listing_id and sl.buyer_user_id = i.buyer_id
                     order by sl.created_at desc limit 1) ld on true
  where horsegpt.is_member() and (l.seller_id = (select auth.uid())
        or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id)))
    and not horsegpt.blocked_by_me(i.buyer_id)
  order by i.created_at desc
  limit 500;
$$;

-- Records a seller chose to share on an active ad (share_records = true): health/vet/hoof/dental care records and
-- uploaded papers for the ad's horse. Titles, kinds and dates only; files themselves stay private.
create or replace function horsegpt.listing_shared_records(p_listing uuid)
returns table (section text, id uuid, kind text, title text, on_date date)
language sql stable security definer set search_path = '' as $$
  with l as (
    select li.animal_id from horsegpt.listings li
    where li.id = p_listing and li.share_records and li.animal_id is not null and horsegpt.is_member()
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
revoke all on function horsegpt.listing_shared_records(uuid) from public, anon;
grant execute on function horsegpt.listing_shared_records(uuid) to authenticated;

-- Start a featured-ad order (7 or 30 days). The app then calls the stripe-checkout edge function (kind 'featured_ad').
create or replace function horsegpt.feature_listing_start(p_listing uuid, p_days int)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_amount bigint; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_days is null or p_days not in (7, 30) then
    raise exception 'HG_BAD_DAYS: pick 7 or 30 days' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.listings l where l.id = p_listing and l.seller_id = v_me
                 and l.status = 'active' and l.expires_at > now()) then
    raise exception 'HG_NOT_FOUND: only your own live ad can be featured' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_feature_orders o where o.buyer_id = v_me
      and o.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_RATE_LIMIT: 10 orders a day; try again tomorrow' using errcode = '54000';
  end if;
  v_amount := coalesce((horsegpt.setting('featured_ad_prices') ->> p_days::text)::bigint,
                       0);  -- no setting = free (Kinnon 03:27Z)
  -- Free in the first month of a paid subscription: a trialing/active plan whose first start is under 30 days ago.
  if exists (select 1 from horsegpt.subscriptions s
             where (s.account_id = v_me or s.beneficiary_id = v_me) and s.status in ('trialing', 'active'))
     and (select min(s.created_at) from horsegpt.subscriptions s
          where (s.account_id = v_me or s.beneficiary_id = v_me) and s.status not in ('incomplete', 'incomplete_expired'))
         > now() - interval '30 days' then
    v_amount := 0;
  end if;
  insert into horsegpt.listing_feature_orders (listing_id, buyer_id, days, amount_cents)
  values (p_listing, v_me, p_days, v_amount) returning id into v_id;
  if v_amount = 0 then perform horsegpt.svc_feature_order_paid(v_id, null); end if; -- free: featured now
  return v_id;
end $$;

-- Service role only (the Stripe webhook): mark an order paid and feature the ad. Repeats do nothing.
create or replace function horsegpt.svc_feature_order_paid(p_order uuid, p_stripe_session_id text default null)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare v_o horsegpt.listing_feature_orders%rowtype; v_until timestamptz;
begin
  select * into v_o from horsegpt.listing_feature_orders o where o.id = p_order for update;
  if not found then raise exception 'HG_NOT_FOUND: no such order' using errcode = '22023'; end if;
  if v_o.status = 'paid' then
    return (select l.featured_until from horsegpt.listings l where l.id = v_o.listing_id);
  end if;
  update horsegpt.listing_feature_orders set status = 'paid', paid_at = now(),
         stripe_session_id = coalesce(p_stripe_session_id, stripe_session_id) where id = p_order;
  perform set_config('horsegpt.allow_listing_system', 'on', true);
  update horsegpt.listings set featured_until = greatest(coalesce(featured_until, now()), now()) + make_interval(days => v_o.days)
   where id = v_o.listing_id returning featured_until into v_until;
  perform set_config('horsegpt.allow_listing_system', 'off', true);
  return v_until;
end $$;

-- grants (piece 2). anon gets nothing.
revoke all on horsegpt.listing_inquiries, horsegpt.seller_reviews, horsegpt.listing_feature_orders from public, anon, authenticated;
revoke all on horsegpt_lockbox.listing_views from public, anon, authenticated;
grant all on horsegpt.listing_inquiries, horsegpt.seller_reviews, horsegpt.listing_feature_orders to service_role;
grant select, update (status) on horsegpt.listing_inquiries to authenticated;
grant select, insert (seller_id, listing_id, rating, body), update (rating, body, reply), delete
  on horsegpt.seller_reviews to authenticated;
grant select on horsegpt.listing_feature_orders to authenticated;
revoke all on function horsegpt.guard_listing_inquiry(), horsegpt.can_review_listing(uuid, uuid), horsegpt.guard_seller_review(),
  horsegpt.market_search(text, text, text, text, text, text, bigint, bigint, int, int, text, int, int),
  horsegpt.market_listing(uuid), horsegpt.listing_contact(uuid, text, text, bigint), horsegpt.my_listing_inquiries(),
  horsegpt.feature_listing_start(uuid, int), horsegpt.svc_feature_order_paid(uuid, text) from public, anon;
grant execute on function horsegpt.can_review_listing(uuid, uuid),
  horsegpt.market_search(text, text, text, text, text, text, bigint, bigint, int, int, text, int, int),
  horsegpt.market_listing(uuid), horsegpt.listing_contact(uuid, text, text, bigint), horsegpt.my_listing_inquiries(),
  horsegpt.feature_listing_start(uuid, int) to authenticated;
revoke all on function horsegpt.svc_feature_order_paid(uuid, text) from authenticated;
grant execute on function horsegpt.svc_feature_order_paid(uuid, text) to service_role;

-- ===========================================================================
-- PIECE 3 OF 4: online auctions (lots, hidden reserve, bids, proxy bids, anti-snipe)
-- ===========================================================================

create table horsegpt.auctions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (description is null or char_length(description) <= 5000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'live', 'closed', 'cancelled')),
  terms text check (terms is null or char_length(terms) <= 5000),
  buyer_premium_pct numeric(4, 2) not null default 0 check (buyer_premium_pct between 0 and 25),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint auctions_dates check (ends_at > starts_at and ends_at <= starts_at + interval '60 days')
);
create index auctions_host_idx on horsegpt.auctions (host_id);
create index auctions_profile_idx on horsegpt.auctions (profile_id);
create index auctions_live_idx on horsegpt.auctions (starts_at) where status = 'live';
create trigger auctions_touch before update on horsegpt.auctions for each row execute function horsegpt.touch_updated_at();

create table horsegpt.auction_lots (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references horsegpt.auctions (id) on delete cascade,
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  lot_no int not null check (lot_no between 1 and 9999),
  opening_cents bigint not null check (opening_cents between 0 and 10000000000),
  increment_cents bigint not null default 10000 check (increment_cents between 100 and 100000000),
  ends_at timestamptz not null,
  current_cents bigint check (current_cents is null or current_cents >= 0),
  bid_count int not null default 0 check (bid_count >= 0),
  status text not null default 'open' check (status in ('open', 'sold', 'passed', 'withdrawn')),
  created_at timestamptz not null default now(),
  unique (auction_id, lot_no),
  unique (auction_id, listing_id)
);
create index auction_lots_listing_idx on horsegpt.auction_lots (listing_id);
create index auction_lots_due_idx on horsegpt.auction_lots (ends_at) where status = 'open';

-- Lockbox: the reserve (members only learn reserve_met), the current leader and their maximum, bidder numbers.
create table horsegpt_lockbox.auction_reserves (
  lot_id uuid primary key references horsegpt.auction_lots (id) on delete cascade,
  reserve_cents bigint not null check (reserve_cents between 0 and 10000000000)
);
create table horsegpt_lockbox.auction_leaders (
  lot_id uuid primary key references horsegpt.auction_lots (id) on delete cascade,
  bidder_id uuid not null references auth.users (id) on delete cascade,
  max_cents bigint not null
);
create index lockbox_auction_leaders_bidder_idx on horsegpt_lockbox.auction_leaders (bidder_id);
create table horsegpt_lockbox.auction_bidders (
  auction_id uuid not null references horsegpt.auctions (id) on delete cascade,
  bidder_id uuid not null references auth.users (id) on delete cascade,
  bidder_no int not null,
  primary key (auction_id, bidder_id),
  unique (auction_id, bidder_no)
);
create index lockbox_auction_bidders_bidder_idx on horsegpt_lockbox.auction_bidders (bidder_id);

create table horsegpt.auction_bids (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references horsegpt.auction_lots (id) on delete cascade,
  bidder_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bidder_no int not null,
  amount_cents bigint not null check (amount_cents between 0 and 10000000000),
  max_cents bigint check (max_cents is null or max_cents between 0 and 10000000000),
  is_proxy boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index auction_bids_lot_idx on horsegpt.auction_bids (lot_id, created_at desc);
create index auction_bids_bidder_idx on horsegpt.auction_bids (bidder_id, created_at desc);

create or replace function horsegpt.can_view_auction(p_auction uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.auctions a
    where a.id = p_auction and horsegpt.is_member() and (
      a.host_id = (select auth.uid())
      or (a.profile_id is not null and horsegpt.is_team_admin(a.profile_id))
      or horsegpt.is_admin()
      or (a.status in ('live', 'closed') and horsegpt.account_active(a.host_id) and not horsegpt.blocked_either(a.host_id))));
$$;

create or replace function horsegpt.is_auction_host(p_auction uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.auctions a where a.id = p_auction
      and (a.host_id = (select auth.uid()) or (a.profile_id is not null and horsegpt.is_team_admin(a.profile_id))));
$$;

-- Guard on lots: price, count and the sold/passed result move only through place_bid and the closing job.
-- The host may withdraw a lot, and may change its terms only before the first bid.
create or replace function horsegpt.guard_auction_lot()
returns trigger language plpgsql set search_path = '' as $$
declare v_sys boolean := coalesce(current_setting('horsegpt.allow_auction_system', true), 'off') = 'on'
                         or (select auth.uid()) is null;
begin
  if tg_op = 'INSERT' then
    if not v_sys and (new.current_cents is not null or new.bid_count <> 0 or new.status <> 'open') then
      raise exception 'HG_LOT_LOCKED: price and bids are set by bidding' using errcode = '42501';
    end if;
    return new;
  end if;
  if v_sys then return new; end if;
  if new.current_cents is distinct from old.current_cents or new.bid_count is distinct from old.bid_count
     or new.auction_id is distinct from old.auction_id
     or (new.status is distinct from old.status and new.status <> 'withdrawn') then
    raise exception 'HG_LOT_LOCKED: price and bids are set by bidding' using errcode = '42501';
  end if;
  if old.bid_count > 0 and (new.opening_cents is distinct from old.opening_cents
       or new.increment_cents is distinct from old.increment_cents or new.ends_at is distinct from old.ends_at
       or new.listing_id is distinct from old.listing_id) then
    raise exception 'HG_LOT_LOCKED: a lot with bids cannot change its terms' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger auction_lots_guard before insert or update on horsegpt.auction_lots
  for each row execute function horsegpt.guard_auction_lot();

-- Guard on auctions: hosts cannot reopen a closed or cancelled sale, or move the host.
create or replace function horsegpt.guard_auction()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null or coalesce(current_setting('horsegpt.allow_auction_system', true), 'off') = 'on' then
    return new;
  end if;
  if new.host_id is distinct from old.host_id then
    raise exception 'HG_AUCTION_LOCKED: the host cannot change' using errcode = '42501';
  end if;
  if old.status in ('closed', 'cancelled') and new.status is distinct from old.status then
    raise exception 'HG_AUCTION_LOCKED: a finished sale cannot reopen' using errcode = '42501';
  end if;
  if new.status = 'closed' and old.status <> 'closed' then
    raise exception 'HG_AUCTION_LOCKED: sales close by themselves when the last lot ends' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger auctions_guard before update on horsegpt.auctions
  for each row execute function horsegpt.guard_auction();

-- row security (piece 3)
do $$ declare t text; begin
  foreach t in array array['auctions', 'auction_lots', 'auction_bids'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
  end loop;
  foreach t in array array['auction_reserves', 'auction_leaders', 'auction_bidders'] loop
    execute format('alter table horsegpt_lockbox.%I enable row level security', t);
    execute format('alter table horsegpt_lockbox.%I force row level security', t);
  end loop;
end $$;

create policy auctions_select on horsegpt.auctions for select to authenticated
  using (host_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id))
    or horsegpt.can_view_auction(id));
create policy auctions_insert on horsegpt.auctions for insert to authenticated
  with check (host_id = (select auth.uid()) and horsegpt.is_member()
    and (profile_id is null or horsegpt.is_team_admin(profile_id)) and status in ('draft', 'live'));
create policy auctions_update on horsegpt.auctions for update to authenticated
  using (horsegpt.is_auction_host(id))
  with check (horsegpt.is_auction_host(id) and (profile_id is null or horsegpt.is_team_admin(profile_id)));
create policy auctions_delete on horsegpt.auctions for delete to authenticated
  using (host_id = (select auth.uid()) and status = 'draft');

create policy auction_lots_select on horsegpt.auction_lots for select to authenticated
  using (horsegpt.can_view_auction(auction_id));
create policy auction_lots_insert on horsegpt.auction_lots for insert to authenticated
  with check (horsegpt.is_auction_host(auction_id)
    and exists (select 1 from horsegpt.listings l where l.id = listing_id and l.seller_id = (select auth.uid())));
create policy auction_lots_update on horsegpt.auction_lots for update to authenticated
  using (horsegpt.is_auction_host(auction_id))
  with check (horsegpt.is_auction_host(auction_id)
    and exists (select 1 from horsegpt.listings l where l.id = listing_id and l.seller_id = (select auth.uid())));
create policy auction_lots_delete on horsegpt.auction_lots for delete to authenticated
  using (horsegpt.is_auction_host(auction_id) and bid_count = 0);

-- Bids: a bidder sees their own; the host sees every bid on their lots (as "Bidder 3": bidder_id and max are not granted).
create policy auction_bids_select on horsegpt.auction_bids for select to authenticated
  using (bidder_id = (select auth.uid())
    or exists (select 1 from horsegpt.auction_lots l where l.id = lot_id and horsegpt.is_auction_host(l.auction_id)));

-- Host sets or clears a lot's hidden reserve.
create or replace function horsegpt.auction_lot_set_reserve(p_lot uuid, p_reserve_cents bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_auction uuid; v_bids int;
begin
  select l.auction_id, l.bid_count into v_auction, v_bids from horsegpt.auction_lots l where l.id = p_lot;
  if v_auction is null or not horsegpt.is_auction_host(v_auction) then
    raise exception 'HG_NOT_FOUND: not your lot' using errcode = '42501';
  end if;
  if v_bids > 0 then raise exception 'HG_LOT_LOCKED: the reserve cannot change after the first bid' using errcode = '42501'; end if;
  if p_reserve_cents is null then
    delete from horsegpt_lockbox.auction_reserves where lot_id = p_lot;
  elsif p_reserve_cents < 0 or p_reserve_cents > 10000000000 then
    raise exception 'HG_BAD_AMOUNT' using errcode = '22023';
  else
    insert into horsegpt_lockbox.auction_reserves (lot_id, reserve_cents) values (p_lot, p_reserve_cents)
    on conflict (lot_id) do update set reserve_cents = excluded.reserve_cents;
  end if;
end $$;

-- Place a bid (an offer: no money moves in HorseGPT). Race-safe: the lot row is locked first.
-- Rules: lot open and before its end; amount >= opening (first bid) or current + increment; not the host or seller;
-- 60 bids an hour; a bid in the last 2 minutes pushes the end to now + 2 minutes; proxy maximums bid for you.
create or replace function horsegpt.place_bid(p_lot uuid, p_amount_cents bigint, p_max_cents bigint default null)
returns table (current_cents bigint, you_lead boolean, ends_at timestamptz, reserve_met boolean, bid_count int)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_lot horsegpt.auction_lots%rowtype; v_a horsegpt.auctions%rowtype; v_seller uuid;
  v_lead horsegpt_lockbox.auction_leaders%rowtype; v_max bigint; v_min bigint; v_new bigint; v_no int; v_lead_no int;
  v_added int := 0; v_reserve bigint; v_outbid uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_lot from horsegpt.auction_lots l where l.id = p_lot for update;
  if not found then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select * into v_a from horsegpt.auctions a where a.id = v_lot.auction_id;
  if not horsegpt.can_view_auction(v_a.id) then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select l.seller_id into v_seller from horsegpt.listings l where l.id = v_lot.listing_id;
  if v_a.host_id = v_me or v_seller = v_me or horsegpt.is_auction_host(v_a.id) then
    raise exception 'HG_OWN_LOT: you cannot bid on your own lot' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_a.host_id) or horsegpt.blocked_either(v_seller) then
    raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023';
  end if;
  if v_a.status <> 'live' or now() < v_a.starts_at then
    raise exception 'HG_AUCTION_NOT_OPEN: bidding has not started' using errcode = '22023';
  end if;
  if v_lot.status <> 'open' or now() >= v_lot.ends_at then
    raise exception 'HG_LOT_CLOSED: bidding on this lot has ended' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.auction_bids b where b.bidder_id = v_me and not b.is_proxy
      and b.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'HG_RATE_LIMIT: 60 bids an hour; try again soon' using errcode = '54000';
  end if;
  v_min := case when v_lot.bid_count = 0 then v_lot.opening_cents else v_lot.current_cents + v_lot.increment_cents end;
  if p_amount_cents is null or p_amount_cents > 10000000000 then
    raise exception 'HG_BAD_AMOUNT: enter a bid' using errcode = '22023';
  end if;
  v_max := greatest(coalesce(p_max_cents, p_amount_cents), p_amount_cents);
  if v_max > 10000000000 then raise exception 'HG_BAD_AMOUNT: that maximum is too high' using errcode = '22023'; end if;

  -- bidder numbers per sale ("Bidder 3"); one lock per sale so numbers never repeat
  perform pg_advisory_xact_lock(hashtextextended('horsegpt.auction.' || v_a.id::text, 0));
  select b.bidder_no into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id and b.bidder_id = v_me;
  if v_no is null then
    select coalesce(max(b.bidder_no), 0) + 1 into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id;
    insert into horsegpt_lockbox.auction_bidders (auction_id, bidder_id, bidder_no) values (v_a.id, v_me, v_no);
  end if;

  select * into v_lead from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot;
  if found and v_lead.bidder_id = v_me then
    -- already winning: only the maximum can go up (the price does not rise against yourself)
    if v_max <= v_lead.max_cents then
      raise exception 'HG_BID_TOO_LOW: you already lead with a higher maximum' using errcode = '22023';
    end if;
    update horsegpt_lockbox.auction_leaders set max_cents = v_max where lot_id = p_lot;
    insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents, is_proxy)
    values (p_lot, v_me, v_no, v_lot.current_cents, v_max, true);
    v_new := v_lot.current_cents;
  else
    if p_amount_cents < v_min then
      raise exception 'HG_BID_TOO_LOW: the lowest bid now is %', v_min using errcode = '22023';
    end if;
    if not found then
      v_new := p_amount_cents;
      insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
      values (p_lot, v_me, v_no, v_new, v_max);
      v_added := 1;
      insert into horsegpt_lockbox.auction_leaders (lot_id, bidder_id, max_cents) values (p_lot, v_me, v_max);
    else
      select b.bidder_no into v_lead_no from horsegpt_lockbox.auction_bidders b
       where b.auction_id = v_a.id and b.bidder_id = v_lead.bidder_id;
      if v_max > v_lead.max_cents then
        -- the old leader's proxy bids up to their maximum, then this bid takes the lead one step above it
        if v_lead.max_cents > v_lot.current_cents then
          insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
          values (p_lot, v_lead.bidder_id, v_lead_no, v_lead.max_cents, true);
          v_added := v_added + 1;
        end if;
        v_new := greatest(p_amount_cents, least(v_max, v_lead.max_cents + v_lot.increment_cents));
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, v_new, v_max);
        v_added := v_added + 1;
        v_outbid := v_lead.bidder_id;
        update horsegpt_lockbox.auction_leaders set bidder_id = v_me, max_cents = v_max where lot_id = p_lot;
      else
        -- the leader's maximum covers this bid: their proxy answers (ties go to the earlier bidder)
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, p_amount_cents, v_max);
        v_added := v_added + 1;
        v_new := least(v_lead.max_cents, v_max + v_lot.increment_cents);
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
        values (p_lot, v_lead.bidder_id, v_lead_no, v_new, true);
        v_added := v_added + 1;
      end if;
    end if;
  end if;

  -- a hidden reserve: once the leader's maximum reaches it, the price jumps to the reserve (as at a live sale)
  select r.reserve_cents into v_reserve from horsegpt_lockbox.auction_reserves r where r.lot_id = p_lot;
  if v_reserve is not null and v_new < v_reserve
     and (select ld.max_cents from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot) >= v_reserve then
    v_new := v_reserve;
  end if;

  perform set_config('horsegpt.allow_auction_system', 'on', true);
  update horsegpt.auction_lots l
     set current_cents = v_new, bid_count = l.bid_count + v_added,
         ends_at = case when l.ends_at - now() < interval '2 minutes' then now() + interval '2 minutes' else l.ends_at end
   where l.id = p_lot
  returning * into v_lot;
  if v_lot.ends_at > v_a.ends_at then
    update horsegpt.auctions set ends_at = v_lot.ends_at where id = v_a.id;
  end if;
  perform set_config('horsegpt.allow_auction_system', 'off', true);

  if v_outbid is not null then
    perform horsegpt.notify(v_outbid, 'messages', 'auction_outbid', 'You were outbid', v_a.title,
                            '/auctions/' || v_a.id, null, 'auction_lot', p_lot);
  end if;
  return query select v_lot.current_cents,
    (select ld.bidder_id = v_me from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot),
    v_lot.ends_at, v_reserve is null or v_lot.current_cents >= v_reserve, v_lot.bid_count;
end $$;

-- A sale's lots for the signed-in member: price, count, end, reserve met, whether you lead and your maximum.
create or replace function horsegpt.auction_lots_view(p_auction uuid)
returns table (lot_id uuid, lot_no int, listing_id uuid, title text, photo_path text, opening_cents bigint,
  increment_cents bigint, current_cents bigint, bid_count int, ends_at timestamptz, status text, reserve_met boolean,
  you_lead boolean, your_max_cents bigint, has_reserve boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.lot_no, l.listing_id, li.title, li.photos -> 0 ->> 'path', l.opening_cents, l.increment_cents,
         l.current_cents, l.bid_count, l.ends_at, l.status,
         case when r.reserve_cents is null then true else coalesce(l.current_cents >= r.reserve_cents, false) end,
         coalesce(ld.bidder_id = (select auth.uid()), false),
         (select max(b.max_cents) from horsegpt.auction_bids b where b.lot_id = l.id and b.bidder_id = (select auth.uid())),
         r.reserve_cents is not null
  from horsegpt.auction_lots l
  join horsegpt.listings li on li.id = l.listing_id
  left join horsegpt_lockbox.auction_reserves r on r.lot_id = l.id
  left join horsegpt_lockbox.auction_leaders ld on ld.lot_id = l.id
  where l.auction_id = p_auction and horsegpt.can_view_auction(p_auction)
  order by l.lot_no
  limit 500;
$$;

-- Every minute: close ended lots (sold when there are bids and the reserve is met, else passed), close sales whose lots
-- are all done, and expire ads past their date. Tells the winner and the host.
create or replace function horsegpt.market_tick()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; v_n int := 0; v_sold boolean;
begin
  perform set_config('horsegpt.allow_auction_system', 'on', true);
  for r in select l.id, l.auction_id, l.current_cents, l.bid_count, a.host_id, a.title,
                  (select rs.reserve_cents from horsegpt_lockbox.auction_reserves rs where rs.lot_id = l.id) reserve,
                  (select ld.bidder_id from horsegpt_lockbox.auction_leaders ld where ld.lot_id = l.id) leader
           from horsegpt.auction_lots l join horsegpt.auctions a on a.id = l.auction_id
           where l.status = 'open' and l.ends_at <= now() and a.status = 'live'
           for update of l skip locked loop
    v_sold := r.bid_count > 0 and (r.reserve is null or r.current_cents >= r.reserve);
    update horsegpt.auction_lots set status = case when v_sold then 'sold' else 'passed' end where id = r.id;
    if v_sold and r.leader is not null then
      perform horsegpt.notify(r.leader, 'messages', 'auction_won', 'You won a lot', r.title || '. Contact the seller to pay; HorseGPT doesn''t take payment.',
                              '/auctions/' || r.auction_id, null, 'auction_lot', r.id);
    end if;
    perform horsegpt.notify(r.host_id, 'messages', 'auction_lot_closed', case when v_sold then 'A lot sold' else 'A lot passed' end,
                            r.title, '/auctions/' || r.auction_id, null, 'auction_lot', r.id);
    v_n := v_n + 1;
  end loop;
  update horsegpt.auctions a set status = 'closed'
   where a.status = 'live' and a.ends_at <= now()
     and not exists (select 1 from horsegpt.auction_lots l where l.auction_id = a.id and l.status = 'open');
  perform set_config('horsegpt.allow_auction_system', 'off', true);
  perform set_config('horsegpt.allow_listing_system', 'on', true);
  update horsegpt.listings set status = 'expired' where status = 'active' and expires_at <= now();
  perform set_config('horsegpt.allow_listing_system', 'off', true);
  return v_n;
end $$;

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-market-tick';
    perform cron.schedule('horsegpt-market-tick', '* * * * *', 'select horsegpt.market_tick()');
  end if;
end $$;

-- grants (piece 3). anon gets nothing; bidder_id and max_cents are never granted.
revoke all on horsegpt.auctions, horsegpt.auction_lots, horsegpt.auction_bids from public, anon, authenticated;
revoke all on horsegpt_lockbox.auction_reserves, horsegpt_lockbox.auction_leaders, horsegpt_lockbox.auction_bidders
  from public, anon, authenticated;
grant all on horsegpt.auctions, horsegpt.auction_lots, horsegpt.auction_bids to service_role;
grant select, delete on horsegpt.auctions to authenticated;
grant insert (profile_id, title, description, starts_at, ends_at, status, terms, buyer_premium_pct),
  update (profile_id, title, description, starts_at, ends_at, status, terms, buyer_premium_pct) on horsegpt.auctions to authenticated;
grant select, delete on horsegpt.auction_lots to authenticated;
grant insert (auction_id, listing_id, lot_no, opening_cents, increment_cents, ends_at),
  update (listing_id, lot_no, opening_cents, increment_cents, ends_at, status) on horsegpt.auction_lots to authenticated;
grant select (id, lot_id, bidder_no, amount_cents, is_proxy, created_at) on horsegpt.auction_bids to authenticated;
revoke all on function horsegpt.can_view_auction(uuid), horsegpt.is_auction_host(uuid), horsegpt.guard_auction_lot(),
  horsegpt.guard_auction(), horsegpt.auction_lot_set_reserve(uuid, bigint), horsegpt.place_bid(uuid, bigint, bigint),
  horsegpt.auction_lots_view(uuid), horsegpt.market_tick() from public, anon;
grant execute on function horsegpt.can_view_auction(uuid), horsegpt.is_auction_host(uuid),
  horsegpt.auction_lot_set_reserve(uuid, bigint), horsegpt.place_bid(uuid, bigint, bigint),
  horsegpt.auction_lots_view(uuid) to authenticated;
revoke all on function horsegpt.market_tick() from authenticated;
grant execute on function horsegpt.market_tick() to service_role;

-- ===========================================================================
-- PIECE 4 OF 4: breeding additions, stallion directory, booking requests, breeding board
-- ===========================================================================

alter table horsegpt.breedings
  add column recipient_name text check (recipient_name is null or char_length(recipient_name) <= 120),
  add column recipient_animal_id uuid references horsegpt.animals (id) on delete set null,
  add column contract_id uuid references horsegpt.client_contracts (id) on delete set null,
  add column fee_cents bigint check (fee_cents is null or fee_cents between 0 and 10000000000),
  add column fee_paid_cents bigint check (fee_paid_cents is null or fee_paid_cents between 0 and 10000000000);
create index breedings_recipient_idx on horsegpt.breedings (recipient_animal_id);
create index breedings_contract_idx on horsegpt.breedings (contract_id);

-- The recipient mare must be a horse you can see; the contract one you are party to.
create or replace function horsegpt.guard_breeding_links()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.recipient_animal_id is not null and new.recipient_animal_id is distinct from
       (case when tg_op = 'UPDATE' then old.recipient_animal_id end)
     and not horsegpt.can_view_animal(new.recipient_animal_id) then
    raise exception 'HG_NOT_FOUND: recipient mare not found' using errcode = '42501';
  end if;
  if new.contract_id is not null and new.contract_id is distinct from (case when tg_op = 'UPDATE' then old.contract_id end)
     and not horsegpt.breeding_contract_ok(new.contract_id) then
    raise exception 'HG_NOT_FOUND: contract not found' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function horsegpt.breeding_contract_ok(p_contract uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.client_contracts c where c.id = p_contract
      and (c.client_user_id = (select auth.uid()) or c.created_by = (select auth.uid()) or horsegpt.barn_can(c.barn_id, 'manage')));
$$;
create trigger breedings_links_guard before insert or update on horsegpt.breedings
  for each row execute function horsegpt.guard_breeding_links();

-- Members' own stallions standing at stud and taking bookings (no booking contact, owner or personal data). Max 50.
create or replace function horsegpt.stallion_directory(p_q text default null, p_method text default null,
  p_state text default null, p_limit int default 24)
returns table (animal_id uuid, name text, breed text, color text, foal_year int, fee_cents bigint, fee_year int,
  methods text[], incentives text[], station_name text, state text, standing_profile_slug text, registry_ref text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.name, a.breed, a.color, a.foal_year, sd.fee_cents, sd.fee_year, sd.methods, sd.incentives,
         sd.station_name, coalesce(sp.state, fp.state),
         case when sp.visibility = 'members' and sp.hidden_at is null then sp.slug end,
         a.registry_ref
  from horsegpt.stallion_details sd
  join horsegpt.animals a on a.id = sd.animal_id
  left join horsegpt.profiles sp on sp.id = sd.standing_at_profile_id
  left join horsegpt.profiles fp on fp.id = a.farm_id and fp.visibility = 'members' and fp.hidden_at is null
  where horsegpt.is_member() and sd.accepting_bookings
    and a.visibility = 'members' and a.hidden_at is null
    and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id)
    and (coalesce(btrim(p_q), '') = '' or a.name ilike '%' || left(btrim(translate(p_q, '%_\', '')), 80) || '%')
    and (p_method is null or p_method = any (sd.methods))
    and (p_state is null or coalesce(sp.state, fp.state) = upper(p_state))
  order by a.name, a.id
  limit least(greatest(coalesce(p_limit, 24), 1), 50);
$$;

-- Ask to book a mare to a member's stallion. Makes a 'booked' breeding the stallion side sees, and tells them. 20 a day.
create or replace function horsegpt.stallion_booking_request(p_stallion uuid, p_mare_animal uuid default null,
  p_mare_name text default null, p_mare_registry_id text default null, p_method text default null,
  p_season_year int default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_name text; v_methods text[]; v_mare text; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id, a.name, sd.methods into v_owner, v_name, v_methods
  from horsegpt.stallion_details sd join horsegpt.animals a on a.id = sd.animal_id
  where sd.animal_id = p_stallion and sd.accepting_bookings and a.visibility = 'members' and a.hidden_at is null
    and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id);
  if v_owner is null then raise exception 'HG_NOT_FOUND: this stallion is not taking bookings' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_STALLION: add bookings to your own stallion from his page' using errcode = '22023'; end if;
  if p_mare_animal is not null then
    if not horsegpt.can_edit_animal(p_mare_animal) then
      raise exception 'HG_NOT_FOUND: mare not found' using errcode = '42501';
    end if;
    select a.name into v_mare from horsegpt.animals a where a.id = p_mare_animal;
  else
    v_mare := nullif(left(btrim(coalesce(p_mare_name, '')), 120), '');
    if v_mare is null then raise exception 'HG_BAD_MARE: pick your mare or type her name' using errcode = '22023'; end if;
  end if;
  if p_method is not null and (p_method not in ('live_cover', 'fresh_cooled', 'frozen', 'ai_on_farm', 'embryo_transfer', 'icsi')
       or (cardinality(v_methods) > 0 and not p_method = any (v_methods))) then
    raise exception 'HG_BAD_METHOD: this stallion does not offer that method' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.breedings b where b.created_by = v_me and b.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 booking requests a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.breedings (season_year, mare_animal_id, mare_registry_id, mare_name, stallion_animal_id, stallion_name,
    method, status, notes, created_by)
  values (coalesce(p_season_year, extract(year from now())::int), p_mare_animal,
          nullif(left(btrim(coalesce(p_mare_registry_id, '')), 80), ''), v_mare, p_stallion, v_name, p_method, 'booked',
          nullif(left(btrim(coalesce(p_note, '')), 2000), ''), v_me)
  returning id into v_id;
  perform horsegpt.notify(v_owner, 'messages', 'breeding_request', 'New breeding request for ' || v_name,
                          coalesce(v_mare, 'A mare'), '/breeding/stallion/' || p_stallion, v_me, 'breeding', v_id);
  return v_id;
end $$;

-- My breedings this season (mare side and stallion side): due date countdown, last and next check, foal.
-- Rows come through row security on breedings, horses and care records.
create or replace function horsegpt.breeding_board(p_season_year int default null)
returns table (id uuid, side text, season_year int, mare_animal_id uuid, mare_name text, stallion_animal_id uuid,
  stallion_name text, method text, status text, last_bred_on date, due_on date, days_to_due int, last_check_on date,
  last_check_kind text, next_check_due date, recipient_name text, fee_cents bigint, fee_paid_cents bigint,
  contract_id uuid, foaled_on date, foal_animal_id uuid, foal_sex text, foal_color text)
language sql stable security invoker set search_path = '' as $$
  select b.id,
         case when b.mare_animal_id is not null and horsegpt.can_edit_animal(b.mare_animal_id) then 'mare'
              when b.stallion_animal_id is not null and (horsegpt.can_edit_animal(b.stallion_animal_id)
                   or horsegpt.has_animal_tie(b.stallion_animal_id, array['stallion_manager', 'standing_location'])) then 'stallion'
              else 'mare' end,
         b.season_year, b.mare_animal_id, coalesce(m.name, b.mare_name), b.stallion_animal_id, coalesce(s.name, b.stallion_name),
         b.method, b.status, lb.d,
         coalesce(b.due_on, lb.d + 340),
         (coalesce(b.due_on, lb.d + 340) - current_date)::int,
         chk.occurred_on, chk.kind, chk.next_due_on,
         b.recipient_name, b.fee_cents, b.fee_paid_cents, b.contract_id, b.foaled_on, b.foal_animal_id, b.foal_sex, b.foal_color
  from horsegpt.breedings b
  left join horsegpt.animals m on m.id = b.mare_animal_id
  left join horsegpt.animals s on s.id = b.stallion_animal_id
  left join lateral (select max(x) d from unnest(b.bred_dates) x) lb on true
  left join lateral (
    select r.occurred_on, r.kind, r.next_due_on from horsegpt.care_records r
    where r.animal_id = coalesce(b.recipient_animal_id, b.mare_animal_id) and r.area_code = 'breeding'
      and r.kind in ('ultrasound', 'pregnancy_check', 'heat_cycle', 'breeding')
      and r.occurred_on >= make_date(b.season_year - 1, 1, 1)
    order by r.occurred_on desc limit 1) chk on true
  where horsegpt.is_member() and b.season_year = coalesce(p_season_year, extract(year from now())::int)
    and b.status <> 'cancelled'
  order by coalesce(b.due_on, lb.d + 340) nulls last, b.created_at
  limit 500;
$$;

-- grants (piece 4). anon gets nothing.
revoke all on horsegpt.breedings from anon;
grant insert (recipient_name, recipient_animal_id, contract_id, fee_cents, fee_paid_cents),
  update (recipient_name, recipient_animal_id, contract_id, fee_cents, fee_paid_cents) on horsegpt.breedings to authenticated;
revoke all on function horsegpt.guard_breeding_links(), horsegpt.breeding_contract_ok(uuid),
  horsegpt.stallion_directory(text, text, text, int),
  horsegpt.stallion_booking_request(uuid, uuid, text, text, text, int, text), horsegpt.breeding_board(int) from public, anon;
grant execute on function horsegpt.breeding_contract_ok(uuid), horsegpt.stallion_directory(text, text, text, int),
  horsegpt.stallion_booking_request(uuid, uuid, text, text, text, int, text), horsegpt.breeding_board(int) to authenticated;
