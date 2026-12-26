-- What the directory and services app keeps: business pages, quote requests and jobs, clients and visit workbooks, reviews, recommendations, waiting lists and packs.
-- Every table is readable only by the person or the business it belongs to; everybody else gets what they may see from functions.
-- Undo: supabase/undo/UNDO_20261225190100_horsegpt_biz_tables.sql

-- Whether I run this business: its owner, somebody acting for them, or a team admin. Never a page nobody has claimed yet.
create or replace function horsegpt.runs_business(p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.profiles p where p.id = p_page and not p.is_minor and p.claim_status in ('claimed', 'verified')
    and (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id)
      or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id and m.user_id = (select auth.uid()) and m.status = 'active' and m.role = 'admin')));
$$;
create or replace function horsegpt.owns_offer(p_offer uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.booking_offers o where o.id = p_offer and o.owner_id = (select auth.uid()));
$$;
revoke all on function horsegpt.runs_business(uuid), horsegpt.owns_offer(uuid) from public, anon;
grant execute on function horsegpt.runs_business(uuid), horsegpt.owns_offer(uuid) to authenticated;

create table if not exists horsegpt.biz_details (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade unique,
  categories text[] not null default '{}' check (cardinality(categories) <= 10),
  tags text[] not null default '{}' check (cardinality(tags) <= 50),
  accepting text check (accepting in ('yes', 'waitlist', 'no')),
  accepting_note text check (char_length(accepting_note) <= 200),
  comes_to_you boolean not null default false,
  area_miles integer check (area_miles between 1 and 1000),
  area_note text check (char_length(area_note) <= 300),
  hours jsonb not null default '[]' check (jsonb_typeof(hours) = 'array' and jsonb_array_length(hours) <= 21),
  hours_note text check (char_length(hours_note) <= 200),
  tz text not null default 'America/Denver' check (char_length(tz) <= 60),
  phone text check (phone ~ '^[0-9+() .-]{7,25}$'),
  email text check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address text check (char_length(address) <= 200),
  hidden_facts text[] not null default '{}' check (hidden_facts <@ array['phone', 'email', 'address', 'people', 'rating', 'description', 'links', 'map']),
  pays text[] not null default '{}' check (cardinality(pays) <= 20),
  since_year integer check (since_year between 1800 and 2100),
  takes_quotes boolean not null default true,
  closed boolean not null default false,
  goal text check (char_length(goal) <= 200),
  goal_count integer check (goal_count between 1 and 1000000),
  goal_from date,
  replies text[] not null default '{}' check (cardinality(replies) <= 20),
  updated_at timestamptz not null default now()
);
alter table horsegpt.biz_details enable row level security;
alter table horsegpt.biz_details force row level security;
create policy biz_details_read on horsegpt.biz_details for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_details is 'What a business page says beyond its name and town: hours, tags, who it takes, how far it travels, and which listed facts it hides. The goal and saved replies are private to the business.';

create table if not exists horsegpt.biz_services (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  details text check (char_length(details) <= 500),
  price_cents integer check (price_cents between 0 and 100000000),
  price_to_cents integer check (price_to_cents between 0 and 100000000),
  unit text check (char_length(unit) <= 60),
  offer_id uuid references horsegpt.booking_offers (id) on delete set null,
  sort integer not null default 100,
  created_at timestamptz not null default now()
);
create index if not exists biz_services_1_idx on horsegpt.biz_services (profile_id, sort);
create index if not exists biz_services_2_idx on horsegpt.biz_services (offer_id) where offer_id is not null;
alter table horsegpt.biz_services enable row level security;
alter table horsegpt.biz_services force row level security;
create policy biz_services_read on horsegpt.biz_services for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_services is 'Services and rates on a business page.';

create table if not exists horsegpt.biz_photos (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  added_by uuid not null references auth.users (id) on delete cascade,
  path text not null check (char_length(path) between 3 and 300),
  caption text check (char_length(caption) <= 200),
  sort integer not null default 100,
  created_at timestamptz not null default now()
);
create index if not exists biz_photos_1_idx on horsegpt.biz_photos (profile_id, sort);
create index if not exists biz_photos_2_idx on horsegpt.biz_photos (added_by);
alter table horsegpt.biz_photos enable row level security;
alter table horsegpt.biz_photos force row level security;
create policy biz_photos_read on horsegpt.biz_photos for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_photos is 'Photos of a businesss work.';

create table if not exists horsegpt.biz_places (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 2 and 80),
  address text check (char_length(address) <= 200),
  city text check (char_length(city) <= 80),
  state text check (state ~ '^[A-Z]{2}$'),
  phone text check (phone ~ '^[0-9+() .-]{7,25}$'),
  created_at timestamptz not null default now()
);
create index if not exists biz_places_1_idx on horsegpt.biz_places (profile_id);
alter table horsegpt.biz_places enable row level security;
alter table horsegpt.biz_places force row level security;
create policy biz_places_read on horsegpt.biz_places for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_places is 'The places one business works from.';

create table if not exists horsegpt.biz_papers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  kind text not null check (char_length(kind) <= 60),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  issuer text check (char_length(issuer) <= 120),
  number text check (char_length(number) <= 80),
  runs_out date,
  checked_at timestamptz,
  checked_by uuid references auth.users (id) on delete set null,
  warned_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists biz_papers_1_idx on horsegpt.biz_papers (profile_id);
create index if not exists biz_papers_2_idx on horsegpt.biz_papers (checked_by) where checked_by is not null;
alter table horsegpt.biz_papers enable row level security;
alter table horsegpt.biz_papers force row level security;
create policy biz_papers_read on horsegpt.biz_papers for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_papers is 'Licenses, insurance and certificates a business lists. Others never see the number, and an expired one never shows.';

create table if not exists horsegpt.biz_travel_days (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  day date not null,
  area text not null check (char_length(btrim(area)) between 2 and 120),
  state text check (state ~ '^[A-Z]{2}$'),
  spots integer check (spots between 1 and 200),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (profile_id, day, area)
);
create index if not exists biz_travel_days_1_idx on horsegpt.biz_travel_days (day, state);
alter table horsegpt.biz_travel_days enable row level security;
alter table horsegpt.biz_travel_days force row level security;
create policy biz_travel_days_read on horsegpt.biz_travel_days for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_travel_days is 'Where a pro will be on which day.';

create table if not exists horsegpt.biz_deals (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 100),
  details text check (char_length(details) <= 500),
  starts_on date not null default current_date,
  ends_on date not null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index if not exists biz_deals_1_idx on horsegpt.biz_deals (profile_id, ends_on);
alter table horsegpt.biz_deals enable row level security;
alter table horsegpt.biz_deals force row level security;
create policy biz_deals_read on horsegpt.biz_deals for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_deals is 'Deals a business shows on its page.';

create table if not exists horsegpt.biz_edits (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  field text not null check (field in ('name', 'city', 'state', 'phone', 'email', 'website', 'address', 'hours', 'closed', 'other')),
  said text not null check (char_length(btrim(said)) between 1 and 300),
  note text check (char_length(note) <= 500),
  state text not null default 'new' check (state in ('new', 'used', 'declined')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists biz_edits_1_idx on horsegpt.biz_edits (profile_id) where state = 'new';
create index if not exists biz_edits_2_idx on horsegpt.biz_edits (user_id, created_at);
create index if not exists biz_edits_3_idx on horsegpt.biz_edits (decided_by) where decided_by is not null;
alter table horsegpt.biz_edits enable row level security;
alter table horsegpt.biz_edits force row level security;
create policy biz_edits_read on horsegpt.biz_edits for select to authenticated using (user_id = (select auth.uid()) or horsegpt.runs_business(profile_id) or horsegpt.is_admin());
comment on table horsegpt.biz_edits is 'Fixes members suggest to a business page. The business decides; staff decide while nobody has claimed it.';

create table if not exists horsegpt.biz_listing_states (
  id uuid primary key default gen_random_uuid(),
  listing_ref text not null unique check (char_length(listing_ref) between 1 and 80),
  state text not null check (state in ('hidden', 'merged')),
  into_ref text check (char_length(into_ref) <= 80),
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  set_by uuid references auth.users (id) on delete set null,
  set_at timestamptz not null default now(),
  check ((state = 'merged') = (into_ref is not null) and into_ref is distinct from listing_ref)
);
create index if not exists biz_listing_states_1_idx on horsegpt.biz_listing_states (set_by) where set_by is not null;
alter table horsegpt.biz_listing_states enable row level security;
alter table horsegpt.biz_listing_states force row level security;
create policy biz_listing_states_read on horsegpt.biz_listing_states for select to authenticated using (horsegpt.is_admin());
comment on table horsegpt.biz_listing_states is 'Listings staff took down or joined to the right one. The lists leave them out; the listing itself is kept.';

create table if not exists horsegpt.biz_counts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  day date not null default current_date,
  what text not null check (what in ('view', 'call', 'text', 'email', 'directions', 'website', 'save', 'ask', 'book')),
  n integer not null default 1 check (n >= 0),
  unique (profile_id, day, what)
);
alter table horsegpt.biz_counts enable row level security;
alter table horsegpt.biz_counts force row level security;
create policy biz_counts_read on horsegpt.biz_counts for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_counts is 'How often a business page was opened and its buttons tapped, by day. Nobody is named.';

create table if not exists horsegpt.biz_sponsors (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  fits text check (char_length(fits) <= 40),
  state text check (state ~ '^[A-Z]{2}$'),
  starts_on date not null default current_date,
  ends_on date not null,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index if not exists biz_sponsors_1_idx on horsegpt.biz_sponsors (profile_id);
create index if not exists biz_sponsors_2_idx on horsegpt.biz_sponsors (ends_on);
create index if not exists biz_sponsors_3_idx on horsegpt.biz_sponsors (added_by) where added_by is not null;
alter table horsegpt.biz_sponsors enable row level security;
alter table horsegpt.biz_sponsors force row level security;
create policy biz_sponsors_read on horsegpt.biz_sponsors for select to authenticated using (horsegpt.runs_business(profile_id) or horsegpt.is_admin());
comment on table horsegpt.biz_sponsors is 'Businesses staff show above the results, labeled Sponsored.';

create table if not exists horsegpt.biz_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 100),
  query text not null check (char_length(query) <= 600),
  fits text check (char_length(fits) <= 40),
  state text check (state ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  unique (user_id, query)
);
create index if not exists biz_searches_1_idx on horsegpt.biz_searches (fits, state);
alter table horsegpt.biz_searches enable row level security;
alter table horsegpt.biz_searches force row level security;
create policy biz_searches_read on horsegpt.biz_searches for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.biz_searches is 'A directory search a member wants to hear about.';

create table if not exists horsegpt.biz_asks (
  id uuid primary key default gen_random_uuid(),
  asker_id uuid not null references auth.users (id) on delete cascade,
  what text not null check (char_length(btrim(what)) between 3 and 120),
  details text check (char_length(details) <= 2000),
  fits text check (char_length(fits) <= 40),
  readiness text check (char_length(readiness) <= 60),
  when_text text check (char_length(when_text) <= 120),
  city text check (char_length(city) <= 80),
  state text check (state ~ '^[A-Z]{2}$'),
  lat numeric(8,5) check (lat between -90 and 90),
  lng numeric(8,5) check (lng between -180 and 180),
  horse_ids uuid[] not null default '{}' check (cardinality(horse_ids) <= 50),
  horse_names text check (char_length(horse_names) <= 500),
  photos text[] not null default '{}' check (cardinality(photos) <= 30),
  open_to_all boolean not null default false,
  travel_day_id uuid references horsegpt.biz_travel_days (id) on delete set null,
  state_now text not null default 'open' check (state_now in ('open', 'hired', 'closed')),
  closes_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists biz_asks_1_idx on horsegpt.biz_asks (asker_id, created_at desc);
create index if not exists biz_asks_2_idx on horsegpt.biz_asks (fits, state) where state_now = 'open' and open_to_all;
create index if not exists biz_asks_3_idx on horsegpt.biz_asks (travel_day_id) where travel_day_id is not null;
alter table horsegpt.biz_asks enable row level security;
alter table horsegpt.biz_asks force row level security;
create policy biz_asks_read on horsegpt.biz_asks for select to authenticated using (asker_id = (select auth.uid()));
comment on table horsegpt.biz_asks is 'A member asking one or more businesses for a price.';

create table if not exists horsegpt.biz_ask_pros (
  id uuid primary key default gen_random_uuid(),
  ask_id uuid not null references horsegpt.biz_asks (id) on delete cascade,
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  state text not null default 'sent' check (state in ('sent', 'quoted', 'passed')),
  seen_at timestamptz,
  replied_at timestamptz,
  sent_at timestamptz not null default now(),
  unique (ask_id, profile_id)
);
create index if not exists biz_ask_pros_1_idx on horsegpt.biz_ask_pros (profile_id, sent_at desc);
alter table horsegpt.biz_ask_pros enable row level security;
alter table horsegpt.biz_ask_pros force row level security;
create policy biz_ask_pros_read on horsegpt.biz_ask_pros for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_ask_pros is 'Which businesses a quote request went to, and when each one answered.';

create table if not exists horsegpt.biz_quotes (
  id uuid primary key default gen_random_uuid(),
  ask_id uuid not null references horsegpt.biz_asks (id) on delete cascade,
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 200),
  total_cents bigint not null check (total_cents >= 0),
  note text check (char_length(note) <= 2000),
  when_text text check (char_length(when_text) <= 120),
  good_until date not null,
  state text not null default 'sent' check (state in ('sent', 'accepted', 'declined', 'withdrawn')),
  sent_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (ask_id, profile_id)
);
create index if not exists biz_quotes_1_idx on horsegpt.biz_quotes (profile_id, sent_at desc);
alter table horsegpt.biz_quotes enable row level security;
alter table horsegpt.biz_quotes force row level security;
create policy biz_quotes_read on horsegpt.biz_quotes for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_quotes is 'A businesss price for one request. Sending again replaces it until somebody says yes.';

create table if not exists horsegpt.biz_jobs (
  id uuid primary key default gen_random_uuid(),
  ask_id uuid references horsegpt.biz_asks (id) on delete set null,
  quote_id uuid unique references horsegpt.biz_quotes (id) on delete set null,
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  client_id uuid not null references auth.users (id) on delete cascade,
  what text not null check (char_length(what) between 1 and 120),
  total_cents bigint check (total_cents >= 0),
  stage text not null default 'yes' check (stage in ('yes', 'set', 'doing', 'done', 'paid', 'off')),
  set_for timestamptz,
  done_at timestamptz,
  paid_at timestamptz,
  off_by text check (off_by in ('business', 'client')),
  no_show text check (no_show in ('business', 'client')),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists biz_jobs_1_idx on horsegpt.biz_jobs (profile_id, created_at desc);
create index if not exists biz_jobs_2_idx on horsegpt.biz_jobs (client_id, created_at desc);
create index if not exists biz_jobs_3_idx on horsegpt.biz_jobs (ask_id) where ask_id is not null;
alter table horsegpt.biz_jobs enable row level security;
alter table horsegpt.biz_jobs force row level security;
create policy biz_jobs_read on horsegpt.biz_jobs for select to authenticated using (client_id = (select auth.uid()) or horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_jobs is 'A quote somebody said yes to, step by step until it is paid. Money is settled between the two; HorseGPT only writes down that it was.';

create table if not exists horsegpt.biz_clients (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  phone text check (phone ~ '^[0-9+() .-]{7,25}$'),
  email text check (char_length(email) <= 254),
  place text check (char_length(place) <= 200),
  gate_note text check (char_length(gate_note) <= 500),
  note text check (char_length(note) <= 2000),
  every_weeks integer check (every_weeks between 1 and 104),
  gone_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, user_id)
);
create index if not exists biz_clients_1_idx on horsegpt.biz_clients (user_id) where user_id is not null;
alter table horsegpt.biz_clients enable row level security;
alter table horsegpt.biz_clients force row level security;
create policy biz_clients_read on horsegpt.biz_clients for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_clients is 'A businesss own client list, with private gate notes. A client taken off is kept, only hidden.';

create table if not exists horsegpt.biz_workbooks (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  client_id uuid references horsegpt.biz_clients (id) on delete set null,
  written_by uuid not null references auth.users (id) on delete cascade,
  kind text not null check (char_length(kind) <= 60),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  visit_on date not null default current_date,
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 12000),
  photos text[] not null default '{}' check (cardinality(photos) <= 30),
  next_on date,
  shared_at timestamptz,
  kept_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists biz_workbooks_1_idx on horsegpt.biz_workbooks (profile_id, visit_on desc);
create index if not exists biz_workbooks_2_idx on horsegpt.biz_workbooks (client_id) where client_id is not null;
create index if not exists biz_workbooks_3_idx on horsegpt.biz_workbooks (written_by);
create index if not exists biz_workbooks_4_idx on horsegpt.biz_workbooks (animal_id) where animal_id is not null;
alter table horsegpt.biz_workbooks enable row level security;
alter table horsegpt.biz_workbooks force row level security;
create policy biz_workbooks_read on horsegpt.biz_workbooks for select to authenticated using (horsegpt.runs_business(profile_id));
comment on table horsegpt.biz_workbooks is 'What a pro wrote down at a visit. The client sees it once it is shared, and it reaches the horses records only when they add it.';

create table if not exists horsegpt.biz_reviews (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  reviewer_id uuid not null references auth.users (id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  points jsonb not null default '{}' check (jsonb_typeof(points) = 'object' and pg_column_size(points) <= 2000),
  recommends boolean not null default true,
  body text check (char_length(body) <= 2000),
  what text check (char_length(what) <= 80),
  photos text[] not null default '{}' check (cardinality(photos) <= 20),
  reply text check (char_length(reply) <= 1000),
  replied_at timestamptz,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  unique (profile_id, reviewer_id)
);
create index if not exists biz_reviews_1_idx on horsegpt.biz_reviews (reviewer_id, created_at desc);
create index if not exists biz_reviews_2_idx on horsegpt.biz_reviews (hidden_by) where hidden_by is not null;
alter table horsegpt.biz_reviews enable row level security;
alter table horsegpt.biz_reviews force row level security;
create policy biz_reviews_read on horsegpt.biz_reviews for select to authenticated using (reviewer_id = (select auth.uid()));
comment on table horsegpt.biz_reviews is 'One review per member for each business. Others read them through biz_reviews_of.';

create table if not exists horsegpt.biz_review_flags (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references horsegpt.biz_reviews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('fake', 'rude', 'private', 'wrong_business', 'other')),
  note text check (char_length(note) <= 500),
  state text not null default 'new' check (state in ('new', 'hidden', 'kept')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (review_id, user_id)
);
create index if not exists biz_review_flags_1_idx on horsegpt.biz_review_flags (created_at) where state = 'new';
create index if not exists biz_review_flags_2_idx on horsegpt.biz_review_flags (user_id);
create index if not exists biz_review_flags_3_idx on horsegpt.biz_review_flags (decided_by) where decided_by is not null;
alter table horsegpt.biz_review_flags enable row level security;
alter table horsegpt.biz_review_flags force row level security;
create policy biz_review_flags_read on horsegpt.biz_review_flags for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
comment on table horsegpt.biz_review_flags is 'A review somebody says is not right. Staff decide.';

create table if not exists horsegpt.biz_wants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  what text not null check (char_length(btrim(what)) between 3 and 120),
  details text check (char_length(details) <= 1000),
  fits text check (char_length(fits) <= 40),
  city text check (char_length(city) <= 80),
  state text check (state ~ '^[A-Z]{2}$'),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists biz_wants_1_idx on horsegpt.biz_wants (created_at desc) where closed_at is null;
create index if not exists biz_wants_2_idx on horsegpt.biz_wants (user_id, created_at desc);
alter table horsegpt.biz_wants enable row level security;
alter table horsegpt.biz_wants force row level security;
create policy biz_wants_read on horsegpt.biz_wants for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.biz_wants is 'Who would you recommend: a members question to others.';

create table if not exists horsegpt.biz_want_answers (
  id uuid primary key default gen_random_uuid(),
  want_id uuid not null references horsegpt.biz_wants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (want_id, user_id, profile_id)
);
create index if not exists biz_want_answers_1_idx on horsegpt.biz_want_answers (user_id);
create index if not exists biz_want_answers_2_idx on horsegpt.biz_want_answers (profile_id);
alter table horsegpt.biz_want_answers enable row level security;
alter table horsegpt.biz_want_answers force row level security;
create policy biz_want_answers_read on horsegpt.biz_want_answers for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.biz_want_answers is 'A business somebody recommended when asked.';

create table if not exists horsegpt.biz_faves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  fits text not null check (char_length(fits) <= 40),
  state text not null check (state ~ '^[A-Z]{2}$'),
  year integer not null check (year between 2026 and 2100),
  voted_at timestamptz not null default now(),
  unique (user_id, year, fits)
);
create index if not exists biz_faves_1_idx on horsegpt.biz_faves (year, state, fits, profile_id);
create index if not exists biz_faves_2_idx on horsegpt.biz_faves (profile_id);
alter table horsegpt.biz_faves enable row level security;
alter table horsegpt.biz_faves force row level security;
create policy biz_faves_read on horsegpt.biz_faves for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.biz_faves is 'Barn Faves: one vote a year for each kind of business.';

create table if not exists horsegpt.biz_days_off (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  from_on date not null,
  to_on date not null,
  why text check (char_length(why) <= 120),
  created_at timestamptz not null default now(),
  check (to_on >= from_on)
);
create index if not exists biz_days_off_1_idx on horsegpt.biz_days_off (owner_id, to_on);
alter table horsegpt.biz_days_off enable row level security;
alter table horsegpt.biz_days_off force row level security;
create policy biz_days_off_read on horsegpt.biz_days_off for select to authenticated using (owner_id = (select auth.uid()));
comment on table horsegpt.biz_days_off is 'Days somebody takes no bookings.';

create table if not exists horsegpt.biz_waits (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references horsegpt.booking_offers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  told_at timestamptz,
  created_at timestamptz not null default now(),
  unique (offer_id, user_id, day)
);
create index if not exists biz_waits_1_idx on horsegpt.biz_waits (offer_id, day, created_at) where told_at is null;
create index if not exists biz_waits_2_idx on horsegpt.biz_waits (user_id);
alter table horsegpt.biz_waits enable row level security;
alter table horsegpt.biz_waits force row level security;
create policy biz_waits_read on horsegpt.biz_waits for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.biz_waits is 'Who wants to hear when a time opens up on a full day.';

create table if not exists horsegpt.biz_passes (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references horsegpt.booking_offers (id) on delete cascade,
  holder_id uuid not null references auth.users (id) on delete cascade,
  total integer not null check (total between 1 and 500),
  used integer not null default 0,
  note text check (char_length(note) <= 200),
  good_until date,
  created_at timestamptz not null default now(),
  check (used between 0 and total)
);
create index if not exists biz_passes_1_idx on horsegpt.biz_passes (offer_id, holder_id);
create index if not exists biz_passes_2_idx on horsegpt.biz_passes (holder_id);
alter table horsegpt.biz_passes enable row level security;
alter table horsegpt.biz_passes force row level security;
create policy biz_passes_read on horsegpt.biz_passes for select to authenticated using (holder_id = (select auth.uid()) or horsegpt.owns_offer(offer_id));
comment on table horsegpt.biz_passes is 'A pack of lessons or visits somebody already paid the pro for. Each booking takes one off.';

revoke all on horsegpt.biz_details, horsegpt.biz_services, horsegpt.biz_photos, horsegpt.biz_places, horsegpt.biz_papers, horsegpt.biz_travel_days, horsegpt.biz_deals, horsegpt.biz_edits, horsegpt.biz_listing_states, horsegpt.biz_counts, horsegpt.biz_sponsors, horsegpt.biz_searches, horsegpt.biz_asks, horsegpt.biz_ask_pros, horsegpt.biz_quotes, horsegpt.biz_jobs, horsegpt.biz_clients, horsegpt.biz_workbooks, horsegpt.biz_reviews, horsegpt.biz_review_flags, horsegpt.biz_wants, horsegpt.biz_want_answers, horsegpt.biz_faves, horsegpt.biz_days_off, horsegpt.biz_waits, horsegpt.biz_passes from public, anon, authenticated;
grant select on horsegpt.biz_details, horsegpt.biz_services, horsegpt.biz_photos, horsegpt.biz_places, horsegpt.biz_papers, horsegpt.biz_travel_days, horsegpt.biz_deals, horsegpt.biz_edits, horsegpt.biz_listing_states, horsegpt.biz_counts, horsegpt.biz_sponsors, horsegpt.biz_searches, horsegpt.biz_asks, horsegpt.biz_ask_pros, horsegpt.biz_quotes, horsegpt.biz_jobs, horsegpt.biz_clients, horsegpt.biz_workbooks, horsegpt.biz_reviews, horsegpt.biz_review_flags, horsegpt.biz_wants, horsegpt.biz_want_answers, horsegpt.biz_faves, horsegpt.biz_days_off, horsegpt.biz_waits, horsegpt.biz_passes to authenticated;
grant select, insert, update, delete on horsegpt.biz_details, horsegpt.biz_services, horsegpt.biz_photos, horsegpt.biz_places, horsegpt.biz_papers, horsegpt.biz_travel_days, horsegpt.biz_deals, horsegpt.biz_edits, horsegpt.biz_listing_states, horsegpt.biz_counts, horsegpt.biz_sponsors, horsegpt.biz_searches, horsegpt.biz_asks, horsegpt.biz_ask_pros, horsegpt.biz_quotes, horsegpt.biz_jobs, horsegpt.biz_clients, horsegpt.biz_workbooks, horsegpt.biz_reviews, horsegpt.biz_review_flags, horsegpt.biz_wants, horsegpt.biz_want_answers, horsegpt.biz_faves, horsegpt.biz_days_off, horsegpt.biz_waits, horsegpt.biz_passes to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, owner_column, owner_relation, private_links, on_demand, description) values
  ('biz_details', 'id', '{id}', 'organization', 'biz_detail', null, 'belongs_to', true, true, 'What a business page says beyond its name and town, made a node when first looked up'),
  ('biz_services', 'id', '{id}', 'organization', 'biz_service', null, 'belongs_to', true, true, 'Services and rates on a business page, made a node when first looked up'),
  ('biz_photos', 'id', '{id}', 'post_media_content', 'biz_photo', 'added_by', 'belongs_to', true, true, 'Photos of a businesss work, made a node when first looked up'),
  ('biz_places', 'id', '{id}', 'organization', 'biz_place', null, 'belongs_to', true, true, 'The places one business works from, made a node when first looked up'),
  ('biz_papers', 'id', '{id}', 'organization', 'biz_paper', null, 'belongs_to', true, true, 'Licenses, insurance and certificates a business lists, made a node when first looked up'),
  ('biz_travel_days', 'id', '{id}', 'task_schedule_trip', 'biz_travel_day', null, 'belongs_to', true, true, 'Where a pro will be on which day, made a node when first looked up'),
  ('biz_deals', 'id', '{id}', 'listing_offer_order', 'biz_deal', null, 'belongs_to', true, true, 'Deals a business shows on its page, made a node when first looked up'),
  ('biz_edits', 'id', '{id}', 'organization', 'biz_edit', 'user_id', 'belongs_to', true, true, 'Fixes members suggest to a business page, made a node when first looked up'),
  ('biz_listing_states', 'id', '{id}', 'organization', 'biz_listing_state', null, 'belongs_to', true, true, 'Listings staff took down or joined to the right one, made a node when first looked up'),
  ('biz_counts', 'id', '{id}', 'organization', 'biz_count', null, 'belongs_to', true, true, 'How often a business page was opened and its buttons tapped, by day, made a node when first looked up'),
  ('biz_sponsors', 'id', '{id}', 'listing_offer_order', 'biz_sponsor', null, 'belongs_to', true, true, 'Businesses staff show above the results, labeled Sponsored, made a node when first looked up'),
  ('biz_searches', 'id', '{id}', 'document_artifact', 'biz_searche', 'user_id', 'belongs_to', true, true, 'A directory search a member wants to hear about, made a node when first looked up'),
  ('biz_asks', 'id', '{id}', 'listing_offer_order', 'biz_ask', 'asker_id', 'belongs_to', true, true, 'A member asking one or more businesses for a price, made a node when first looked up'),
  ('biz_ask_pros', 'id', '{id}', 'listing_offer_order', 'biz_ask_pro', null, 'belongs_to', true, true, 'Which businesses a quote request went to, and when each one answered, made a node when first looked up'),
  ('biz_quotes', 'id', '{id}', 'listing_offer_order', 'biz_quote', null, 'belongs_to', true, true, 'A businesss price for one request, made a node when first looked up'),
  ('biz_jobs', 'id', '{id}', 'task_schedule_trip', 'biz_job', 'client_id', 'belongs_to', true, true, 'A quote somebody said yes to, step by step until it is paid, made a node when first looked up'),
  ('biz_clients', 'id', '{id}', 'crm_subscription_consent', 'biz_client', null, 'belongs_to', true, true, 'A businesss own client list, with private gate notes, made a node when first looked up'),
  ('biz_workbooks', 'id', '{id}', 'document_artifact', 'biz_workbook', 'written_by', 'belongs_to', true, true, 'What a pro wrote down at a visit, made a node when first looked up'),
  ('biz_reviews', 'id', '{id}', 'post_media_content', 'biz_review', 'reviewer_id', 'belongs_to', true, true, 'One review per member for each business, made a node when first looked up'),
  ('biz_review_flags', 'id', '{id}', 'document_artifact', 'biz_review_flag', 'user_id', 'belongs_to', true, true, 'A review somebody says is not right, made a node when first looked up'),
  ('biz_wants', 'id', '{id}', 'post_media_content', 'biz_want', 'user_id', 'belongs_to', true, true, 'Who would you recommend, made a node when first looked up'),
  ('biz_want_answers', 'id', '{id}', 'post_media_content', 'biz_want_answer', 'user_id', 'belongs_to', true, true, 'A business somebody recommended when asked, made a node when first looked up'),
  ('biz_faves', 'id', '{id}', 'post_media_content', 'biz_fave', 'user_id', 'belongs_to', true, true, 'Barn Faves, made a node when first looked up'),
  ('biz_days_off', 'id', '{id}', 'task_schedule_trip', 'biz_days_off', 'owner_id', 'belongs_to', true, true, 'Days somebody takes no bookings, made a node when first looked up'),
  ('biz_waits', 'id', '{id}', 'task_schedule_trip', 'biz_wait', 'user_id', 'belongs_to', true, true, 'Who wants to hear when a time opens up on a full day, made a node when first looked up'),
  ('biz_passes', 'id', '{id}', 'listing_offer_order', 'biz_passe', 'holder_id', 'belongs_to', true, true, 'A pack of lessons or visits somebody already paid the pro for, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger biz_details_node after delete on horsegpt.biz_details for each row execute function core.sync_node_trigger();
create trigger biz_services_node after delete on horsegpt.biz_services for each row execute function core.sync_node_trigger();
create trigger biz_photos_node after delete on horsegpt.biz_photos for each row execute function core.sync_node_trigger();
create trigger biz_places_node after delete on horsegpt.biz_places for each row execute function core.sync_node_trigger();
create trigger biz_papers_node after delete on horsegpt.biz_papers for each row execute function core.sync_node_trigger();
create trigger biz_travel_days_node after delete on horsegpt.biz_travel_days for each row execute function core.sync_node_trigger();
create trigger biz_deals_node after delete on horsegpt.biz_deals for each row execute function core.sync_node_trigger();
create trigger biz_edits_node after delete on horsegpt.biz_edits for each row execute function core.sync_node_trigger();
create trigger biz_listing_states_node after delete on horsegpt.biz_listing_states for each row execute function core.sync_node_trigger();
create trigger biz_counts_node after delete on horsegpt.biz_counts for each row execute function core.sync_node_trigger();
create trigger biz_sponsors_node after delete on horsegpt.biz_sponsors for each row execute function core.sync_node_trigger();
create trigger biz_searches_node after delete on horsegpt.biz_searches for each row execute function core.sync_node_trigger();
create trigger biz_asks_node after delete on horsegpt.biz_asks for each row execute function core.sync_node_trigger();
create trigger biz_ask_pros_node after delete on horsegpt.biz_ask_pros for each row execute function core.sync_node_trigger();
create trigger biz_quotes_node after delete on horsegpt.biz_quotes for each row execute function core.sync_node_trigger();
create trigger biz_jobs_node after delete on horsegpt.biz_jobs for each row execute function core.sync_node_trigger();
create trigger biz_clients_node after delete on horsegpt.biz_clients for each row execute function core.sync_node_trigger();
create trigger biz_workbooks_node after delete on horsegpt.biz_workbooks for each row execute function core.sync_node_trigger();
create trigger biz_reviews_node after delete on horsegpt.biz_reviews for each row execute function core.sync_node_trigger();
create trigger biz_review_flags_node after delete on horsegpt.biz_review_flags for each row execute function core.sync_node_trigger();
create trigger biz_wants_node after delete on horsegpt.biz_wants for each row execute function core.sync_node_trigger();
create trigger biz_want_answers_node after delete on horsegpt.biz_want_answers for each row execute function core.sync_node_trigger();
create trigger biz_faves_node after delete on horsegpt.biz_faves for each row execute function core.sync_node_trigger();
create trigger biz_days_off_node after delete on horsegpt.biz_days_off for each row execute function core.sync_node_trigger();
create trigger biz_waits_node after delete on horsegpt.biz_waits for each row execute function core.sync_node_trigger();
create trigger biz_passes_node after delete on horsegpt.biz_passes for each row execute function core.sync_node_trigger();

-- Booking rules a pro sets for each thing they offer, and more about each booking.
alter table horsegpt.booking_offers
  add column if not exists yes_at_once boolean not null default false,
  add column if not exists gap_minutes integer not null default 0 check (gap_minutes between 0 and 480),
  add column if not exists notice_hours integer not null default 0 check (notice_hours between 0 and 720),
  add column if not exists ahead_days integer not null default 60 check (ahead_days between 1 and 365),
  add column if not exists cancel_hours integer not null default 24 check (cancel_hours between 0 and 720),
  add column if not exists again_weeks integer check (again_weeks between 1 and 104),
  add column if not exists needs_address boolean not null default false;
create index if not exists booking_offers_profile_idx on horsegpt.booking_offers (profile_id) where profile_id is not null;
alter table horsegpt.offer_bookings
  add column if not exists address text check (char_length(address) <= 300),
  add column if not exists animal_id uuid references horsegpt.animals (id) on delete set null,
  add column if not exists pass_id uuid references horsegpt.biz_passes (id) on delete set null,
  add column if not exists late_cancel boolean not null default false,
  add column if not exists outcome text check (outcome in ('done', 'client_no_show', 'pro_no_show')),
  add column if not exists nudged_at timestamptz;
create index if not exists offer_bookings_animal_idx on horsegpt.offer_bookings (animal_id) where animal_id is not null;
create index if not exists offer_bookings_pass_idx on horsegpt.offer_bookings (pass_id) where pass_id is not null;
