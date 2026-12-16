-- HorseGPT Wave 5: content (2026-12-17). Horse news and podcasts, sponsors and "Sponsored" cards, the pros directory,
-- the jobs board, remote coaching on ride videos, and the done-for-you entry / custom software request forms.
-- Target: Supabase project "HorseGPT APP", schema horsegpt only (plus one extra read rule on the private care-files
-- bucket). Nothing here touches fleet_ops, mail or public.
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   News (#60/#264)
--     * Admins keep a list of public news and podcast feeds (RSS/Atom). A new feed starts "unchecked" and members
--       never see it until the server has read it once without errors.
--     * The server reads each feed at most every 30 minutes, and keeps only the headline, link, date, a short
--       summary (300 letters at most, no formatting) and a podcast's audio link. Never the full article.
--     * Members follow sources and topics; "Following" shows only those.
--   Sponsors (#61)
--     * Admins keep a short list of sponsors. Members see them as cards clearly labelled "Sponsored". No ad
--       network, no tracking, and nobody under 13 ever sees them (nor event sponsor lists).
--   Directory (#69)
--     * A business, trainer, farm or organization page can be listed in the pros directory with what it does
--       (vet, farrier, boarding barn ...) and, if the owner wants, a map point for "near me".
--     * From the directory a member can open the page, message the owner, or save the business to their own
--       private list of pros ("Vets, farriers and other pros").
--   Jobs (#70)
--     * Job and working-student posts by members 18 or older. Posts can't ask for anyone under 18, can't hold a
--       phone number or email (contact is only by HorseGPT message), and end after at most 90 days.
--     * Anyone can report a post; three reports hide it until an admin looks. Under-18 members can read posts but
--       can't answer them.
--   Remote coaching (#51/#280)
--     * A rider shares a ride video with a coach (another member). The coach can watch it and leave comments at a
--       time in the video; the rider sees them. Sharing follows the message rules (blocks, and under-18 riders only
--       share with people they follow or ride with).
--   Services (#205/#206)
--     * Requests for the done-for-you entry service and for custom software / white-label become a support ticket,
--       so a person answers within 2 business days.
--
-- UNDO (run as the database owner; removes everything this file adds)
--   drop policy if exists horsegpt_care_files_coach_select on storage.objects;
--   drop policy if exists video_comments_coach_select on horsegpt.video_comments;
--   drop policy if exists video_comments_coach_insert on horsegpt.video_comments;
--   drop trigger if exists video_comments_notify on horsegpt.video_comments;
--   drop table if exists horsegpt.service_requests, horsegpt.video_shares, horsegpt.job_contacts, horsegpt.job_reports,
--     horsegpt.job_posts, horsegpt.sponsors, horsegpt.news_follows, horsegpt.news_items, horsegpt.news_sources cascade;
--   alter table horsegpt.providers drop column source_profile_id;
--   alter table horsegpt.profiles drop constraint profiles_service_kind_pages, drop column service_kind,
--     drop column lat, drop column lng;
--   -- then drop every function listed in v_mine in the grants section at the end (same loop as 20261216140000).

-- ===========================================================================
-- 0. small helpers
-- ===========================================================================
-- Has this member told us they are 18 or older (or turned 18 since)? Unknown age = no.
create or replace function horsegpt.is_confirmed_adult(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a
                 where a.user_id = p_user
                   and (a.adult_on is null or a.adult_on <= current_date)
                   and (a.is_18_plus is true or a.age_group = '18_plus' or (a.adult_on is not null and a.adult_on <= current_date)));
$$;

-- Under 13? (parent-managed children have no login; this is a second lock for ads and sponsor lists.)
create or replace function horsegpt.is_under_13_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.adult_on > current_date + interval '5 years');
$$;

-- May the signed-in member see sponsors? (signed-in member, not under 13)
create or replace function horsegpt.sponsors_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and not horsegpt.is_under_13_account((select auth.uid()));
$$;

-- ===========================================================================
-- 1. NEWS (#60/#264)
-- ===========================================================================
create table horsegpt.news_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  kind text not null default 'publication' check (kind in ('publication', 'podcast')),
  site_url text check (site_url is null or (site_url ~ '^https://[^ ]+$' and char_length(site_url) <= 500)),
  feed_url text not null unique check (feed_url ~ '^https://[^ ]+$' and char_length(feed_url) <= 500),
  topics text[] not null default '{}' check (cardinality(topics) <= 8 and topics <@ array['general', 'health', 'training',
    'barrel_racing', 'reining', 'cutting', 'roping', 'rodeo', 'dressage', 'eventing', 'hunter_jumper', 'racing', 'breeding',
    'western', 'english', 'trail', 'youth', 'business']::text[]),
  status text not null default 'unchecked' check (status in ('unchecked', 'ok', 'failing', 'off')),
  last_fetched_at timestamptz,
  last_ok_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 300),
  fail_count int not null default 0 check (fail_count >= 0),
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index news_sources_status_idx on horsegpt.news_sources (status, last_fetched_at);
create index news_sources_added_by_idx on horsegpt.news_sources (added_by);
create trigger news_sources_touch before update on horsegpt.news_sources
  for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.news_sources enable row level security;
alter table horsegpt.news_sources force row level security;

create table horsegpt.news_items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references horsegpt.news_sources (id) on delete cascade,
  guid text not null check (char_length(guid) between 1 and 500),
  title text not null check (char_length(btrim(title)) between 1 and 300),
  link text not null check (link ~ '^https?://[^ ]+$' and char_length(link) <= 1000),
  published_at timestamptz,
  summary text check (summary is null or char_length(summary) <= 300),
  audio_url text check (audio_url is null or (audio_url ~ '^https://[^ ]+$' and char_length(audio_url) <= 1000)),
  audio_type text check (audio_type is null or audio_type ~ '^audio/[a-z0-9.+-]{1,40}$'),
  fetched_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  unique (source_id, guid)
);
create index news_items_published_idx on horsegpt.news_items (published_at desc nulls last);
create index news_items_source_idx on horsegpt.news_items (source_id, published_at desc nulls last);
create index news_items_hidden_by_idx on horsegpt.news_items (hidden_by);
alter table horsegpt.news_items enable row level security;
alter table horsegpt.news_items force row level security;

-- A member follows a source (target = its id) or a topic (target = topic code).
create table horsegpt.news_follows (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('source', 'topic')),
  target text not null check (char_length(target) between 2 and 60),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target),
  constraint news_follows_target_ok check (
    (kind = 'source' and target ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    or (kind = 'topic' and target ~ '^[a-z_]{2,40}$'))
);
alter table horsegpt.news_follows enable row level security;
alter table horsegpt.news_follows force row level security;

create policy news_sources_select on horsegpt.news_sources for select to authenticated
  using (horsegpt.is_member() and (status = 'ok' or horsegpt.is_admin()));
create policy news_sources_admin_insert on horsegpt.news_sources for insert to authenticated with check (horsegpt.is_admin());
create policy news_sources_admin_update on horsegpt.news_sources for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy news_sources_admin_delete on horsegpt.news_sources for delete to authenticated using (horsegpt.is_admin());

create policy news_items_select on horsegpt.news_items for select to authenticated
  using (horsegpt.is_member() and (horsegpt.is_admin() or (hidden_at is null and exists (
    select 1 from horsegpt.news_sources s where s.id = source_id and s.status = 'ok'))));
create policy news_items_admin_update on horsegpt.news_items for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());

create policy news_follows_select on horsegpt.news_follows for select to authenticated using (user_id = (select auth.uid()));
-- (counted in a helper so the rule doesn't read its own table under row security)
create or replace function horsegpt.news_follow_count()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from horsegpt.news_follows f where f.user_id = (select auth.uid());
$$;
create policy news_follows_insert on horsegpt.news_follows for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.news_follow_count() < 200);
create policy news_follows_delete on horsegpt.news_follows for delete to authenticated using (user_id = (select auth.uid()));

-- Latest headlines for the signed-in member. p_scope 'following' = followed sources or topics only.
create or replace function horsegpt.news_feed(p_scope text default 'all', p_topic text default null, p_source uuid default null,
  p_before timestamptz default null, p_limit int default 30)
returns table (id uuid, title text, link text, published_at timestamptz, summary text, audio_url text, audio_type text,
               source_id uuid, source_name text, source_kind text, site_url text, topics text[])
language sql stable set search_path = '' as $$
  select i.id, i.title, i.link, i.published_at, i.summary, i.audio_url, i.audio_type,
         s.id, s.name, s.kind, s.site_url, s.topics
  from horsegpt.news_items i join horsegpt.news_sources s on s.id = i.source_id
  where s.status = 'ok' and i.hidden_at is null
    and (p_topic is null or p_topic = any (s.topics))
    and (p_source is null or s.id = p_source)
    and (p_before is null or coalesce(i.published_at, i.fetched_at) < p_before)
    and (coalesce(p_scope, 'all') <> 'following' or exists (
          select 1 from horsegpt.news_follows f
          where f.user_id = (select auth.uid())
            and ((f.kind = 'source' and f.target = s.id::text) or (f.kind = 'topic' and f.target = any (s.topics)))))
  order by coalesce(i.published_at, i.fetched_at) desc
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;

-- SERVER ONLY. Picks feeds due for a read (not read in 30 minutes; or one named feed when an admin taps
-- "Check now") and stamps them, so two page views never read the same feed twice.
create or replace function horsegpt.svc_news_claim(p_limit int default 6, p_source uuid default null)
returns table (id uuid, feed_url text, kind text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
    with due as (
      select x.id from horsegpt.news_sources x
      where x.status <> 'off'
        and ((p_source is not null and x.id = p_source)
             or (p_source is null and (x.last_fetched_at is null or x.last_fetched_at < now() - interval '30 minutes')))
      order by x.last_fetched_at nulls first
      limit greatest(1, least(coalesce(p_limit, 6), 20))
      for update skip locked
    ), u as (
      update horsegpt.news_sources s set last_fetched_at = now()
      from due where s.id = due.id
      returning s.id, s.feed_url, s.kind
    )
    select u.id, u.feed_url, u.kind from u;
end $$;

-- SERVER ONLY. Saves one feed read. p_items: [{guid, title, link, published_at, summary, audio_url, audio_type}].
-- Bad items are skipped. A feed that was fine keeps showing through two failed reads in a row.
create or replace function horsegpt.svc_news_ingest(p_source uuid, p_ok boolean, p_error text, p_items jsonb)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int := 0; it jsonb; v_pub timestamptz;
begin
  if not exists (select 1 from horsegpt.news_sources s where s.id = p_source) then return 0; end if;
  if not coalesce(p_ok, false) then
    update horsegpt.news_sources s
       set fail_count = s.fail_count + 1, last_error = left(coalesce(p_error, 'read failed'), 300),
           status = case when s.status = 'off' then 'off' when s.status = 'ok' and s.fail_count + 1 < 3 then 'ok' else 'failing' end
     where s.id = p_source;
    return 0;
  end if;
  for it in select value from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) limit 60 loop
    begin
      v_pub := nullif(it ->> 'published_at', '')::timestamptz;
      if v_pub > now() + interval '1 day' then v_pub := now(); end if;
      insert into horsegpt.news_items (source_id, guid, title, link, published_at, summary, audio_url, audio_type)
      values (p_source, left(it ->> 'guid', 500), left(btrim(it ->> 'title'), 300), it ->> 'link', v_pub,
              nullif(left(btrim(coalesce(it ->> 'summary', '')), 300), ''), nullif(it ->> 'audio_url', ''), nullif(it ->> 'audio_type', ''))
      on conflict (source_id, guid) do update
        set title = excluded.title, link = excluded.link, summary = excluded.summary,
            published_at = coalesce(excluded.published_at, horsegpt.news_items.published_at),
            audio_url = excluded.audio_url, audio_type = excluded.audio_type;
      v_n := v_n + 1;
    exception when check_violation or not_null_violation or invalid_datetime_format or datetime_field_overflow
                   or string_data_right_truncation then
      null; -- skip a bad item, keep the rest
    end;
  end loop;
  update horsegpt.news_sources s
     set status = case when s.status = 'off' then 'off' else 'ok' end, last_ok_at = now(), fail_count = 0, last_error = null
   where s.id = p_source;
  -- keep the newest 200 per source
  delete from horsegpt.news_items i
   where i.source_id = p_source and i.id not in (
     select k.id from horsegpt.news_items k where k.source_id = p_source
     order by coalesce(k.published_at, k.fetched_at) desc limit 200);
  return v_n;
end $$;

-- Seed: public feeds of horse publications. Hidden from members until the first good read (status 'unchecked').
insert into horsegpt.news_sources (name, kind, site_url, feed_url, topics, added_by) values
  ('The Horse', 'publication', 'https://thehorse.com', 'https://thehorse.com/feed/', array['health', 'general'], null),
  ('Horse & Rider', 'publication', 'https://horseandrider.com', 'https://horseandrider.com/feed/', array['western', 'training', 'trail'], null),
  ('Practical Horseman', 'publication', 'https://practicalhorsemanmag.com', 'https://practicalhorsemanmag.com/feed/', array['english', 'hunter_jumper', 'eventing'], null),
  ('Dressage Today', 'publication', 'https://dressagetoday.com', 'https://dressagetoday.com/feed/', array['dressage', 'english'], null),
  ('EquiManagement', 'publication', 'https://equimanagement.com', 'https://equimanagement.com/feed/', array['health', 'business'], null),
  ('Paulick Report', 'publication', 'https://paulickreport.com', 'https://paulickreport.com/feed/', array['racing'], null),
  ('Horse Network', 'publication', 'https://horsenetwork.com', 'https://horsenetwork.com/feed/', array['general', 'english'], null)
on conflict (feed_url) do nothing;

-- ===========================================================================
-- 2. SPONSORS (#61)
-- ===========================================================================
create table horsegpt.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  blurb text check (blurb is null or char_length(blurb) <= 280),
  website text not null check (website ~ '^https://[^ ]+$' and char_length(website) <= 500),
  cta_label text not null default 'Visit website' check (char_length(btrim(cta_label)) between 2 and 40),
  status text not null default 'active' check (status in ('active', 'paused')),
  starts_on date,
  ends_on date,
  sort int not null default 100,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sponsors_dates check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index sponsors_status_idx on horsegpt.sponsors (status, sort);
create index sponsors_created_by_idx on horsegpt.sponsors (created_by);
create trigger sponsors_touch before update on horsegpt.sponsors
  for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.sponsors enable row level security;
alter table horsegpt.sponsors force row level security;
create policy sponsors_select on horsegpt.sponsors for select to authenticated
  using (horsegpt.is_admin() or (horsegpt.sponsors_allowed() and status = 'active'
         and (starts_on is null or starts_on <= current_date) and (ends_on is null or ends_on >= current_date)));
create policy sponsors_admin_insert on horsegpt.sponsors for insert to authenticated with check (horsegpt.is_admin());
create policy sponsors_admin_update on horsegpt.sponsors for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy sponsors_admin_delete on horsegpt.sponsors for delete to authenticated using (horsegpt.is_admin());

-- ===========================================================================
-- 3. DIRECTORY OF PROS (#69)
-- ===========================================================================
alter table horsegpt.profiles
  add column service_kind text check (service_kind is null or service_kind in ('vet', 'farrier', 'dentist', 'chiropractor',
    'therapist', 'trainer', 'boarding_barn', 'hauler', 'feed_store', 'tack_store', 'breeding_station', 'insurance', 'other')),
  add column lat numeric(8,5) check (lat is null or lat between -90 and 90),
  add column lng numeric(8,5) check (lng is null or lng between -180 and 180),
  add constraint profiles_service_kind_pages check (
    service_kind is null or (kind::text in ('business', 'trainer', 'farm', 'organization') and not is_minor)),
  add constraint profiles_lat_lng_pair check ((lat is null) = (lng is null));
create index profiles_service_kind_idx on horsegpt.profiles (service_kind, state) where service_kind is not null;

-- Which directory page a saved pro came from (so "Saved" shows and it isn't saved twice).
alter table horsegpt.providers add column source_profile_id uuid references horsegpt.profiles (id) on delete set null;
create index providers_source_profile_idx on horsegpt.providers (source_profile_id);

-- Directory search. Runs with the caller's own read rules (hidden, blocked, private and team pages drop out).
-- Near me: with a map point, nearest listed pages first (distance in whole km); otherwise same city, then name.
create or replace function horsegpt.directory_search(p_q text default null, p_kind text default null, p_state text default null,
  p_city text default null, p_lat numeric default null, p_lng numeric default null, p_limit int default 30)
returns table (id uuid, slug text, name text, page_kind text, service_kind text, city text, state text, photo_path text,
               verified boolean, about text, distance_km int, saved boolean)
language sql stable set search_path = '' as $$
  select p.id, p.slug, p.name, p.kind::text, p.service_kind, p.city, p.state, p.photo_path, p.verified_at is not null,
         left(p.about, 200),
         case when p_lat is not null and p_lng is not null and p.lat is not null then
           round(6371 * 2 * asin(sqrt(power(sin(radians(p.lat - p_lat) / 2), 2)
             + cos(radians(p_lat)) * cos(radians(p.lat)) * power(sin(radians(p.lng - p_lng) / 2), 2))))::int end,
         exists (select 1 from horsegpt.providers v where v.source_profile_id = p.id and v.created_by = (select auth.uid()))
  from horsegpt.profiles p
  where horsegpt.is_member() and p.service_kind is not null and not p.is_minor and p.visibility = 'members'
    and p.hidden_at is null and not horsegpt.blocked_either(p.owner_id)
    and (p_kind is null or p.service_kind = p_kind)
    and (p_state is null or p.state = upper(p_state))
    and (coalesce(btrim(p_city), '') = '' or lower(p.city) = lower(btrim(p_city)))
    and (char_length(btrim(coalesce(p_q, ''))) < 2
         or position(lower(btrim(p_q)) in lower(p.name)) > 0
         or position(lower(btrim(p_q)) in lower(coalesce(p.about, ''))) > 0)
  order by
    case when p_lat is not null and p_lng is not null and p.lat is not null then
      power(p.lat - p_lat, 2) + power((p.lng - p_lng) * cos(radians(p_lat)), 2) end nulls last,
    p.verified_at is null, p.name
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;

-- Save a directory page to my own private list of pros. Returns the provider row id (existing one if saved before).
create or replace function horsegpt.directory_save(p_profile uuid)
returns uuid language plpgsql volatile set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; p record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.id, x.name, x.slug, x.service_kind, x.city, x.state into p
  from horsegpt.profiles x where x.id = p_profile and x.service_kind is not null and not x.is_minor and x.hidden_at is null;
  if p.id is null then raise exception 'HG_NOT_FOUND: that page is not in the directory' using errcode = '22023'; end if;
  select v.id into v_id from horsegpt.providers v where v.source_profile_id = p.id and v.created_by = v_me and v.barn_id is null;
  if v_id is not null then return v_id; end if;
  insert into horsegpt.providers (created_by, kind, name, city, state, notes, source_profile_id)
  values (v_me,
          case when p.service_kind in ('vet', 'farrier', 'dentist', 'chiropractor', 'therapist', 'trainer', 'hauler', 'feed_store',
                                       'breeding_station', 'insurance') then p.service_kind else 'other' end,
          p.name, p.city, p.state, 'From the HorseGPT directory: /profiles/' || p.slug, p.id)
  returning id into v_id;
  return v_id;
end $$;

-- ===========================================================================
-- 4. JOBS BOARD (#70)
-- ===========================================================================
create table horsegpt.job_posts (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,   -- posting for one of my pages (optional)
  title text not null check (char_length(btrim(title)) between 3 and 120),
  kind text not null check (kind in ('full_time', 'part_time', 'seasonal', 'working_student', 'day_work', 'contract')),
  discipline text check (discipline is null or char_length(discipline) <= 60),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  pay_text text check (pay_text is null or char_length(pay_text) <= 120),
  housing boolean not null default false,
  description text not null check (char_length(btrim(description)) between 20 and 4000),
  min_age smallint not null default 18 check (min_age between 18 and 99),  -- job posts never target minors
  expires_on date not null default (current_date + 30),
  status text not null default 'open' check (status in ('open', 'filled', 'closed')),
  report_count int not null default 0 check (report_count >= 0),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index job_posts_list_idx on horsegpt.job_posts (created_at desc) where status = 'open' and hidden_at is null;
create index job_posts_poster_idx on horsegpt.job_posts (poster_id, created_at desc);
create index job_posts_profile_idx on horsegpt.job_posts (profile_id);
create index job_posts_hidden_by_idx on horsegpt.job_posts (hidden_by);
create trigger job_posts_touch before update on horsegpt.job_posts
  for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.job_posts enable row level security;
alter table horsegpt.job_posts force row level security;

create table horsegpt.job_reports (
  job_id uuid not null references horsegpt.job_posts (id) on delete cascade,
  reporter uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other')),
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  primary key (job_id, reporter)
);
create index job_reports_reporter_idx on horsegpt.job_reports (reporter);
alter table horsegpt.job_reports enable row level security;
alter table horsegpt.job_reports force row level security;

-- Who answered a post (the message itself lives in the private messages lockbox).
create table horsegpt.job_contacts (
  job_id uuid not null references horsegpt.job_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (job_id, user_id)
);
create index job_contacts_user_idx on horsegpt.job_contacts (user_id);
alter table horsegpt.job_contacts enable row level security;
alter table horsegpt.job_contacts force row level security;

-- Rules a row policy can't say: adults only, own page, no phone or email in the text, 90 days at most, 5 posts a
-- day, and the moderation fields only through admins or the report function.
create or replace function horsegpt.guard_job_posts()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_internal boolean := coalesce(current_setting('horsegpt.job_internal', true), 'off') = 'on';
        v_admin boolean := horsegpt.is_admin();
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null or new.report_count <> 0 then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_confirmed_adult(new.poster_id) then
      raise exception 'HG_ADULTS_ONLY: job posts are for members 18 or older' using errcode = '42501';
    end if;
    if not v_admin and (select count(*) from horsegpt.job_posts j
                        where j.poster_id = new.poster_id and j.created_at > now() - interval '1 day') >= 5 then
      raise exception 'HG_JOB_LIMIT: 5 job posts a day' using errcode = '54000';
    end if;
  else
    if new.poster_id is distinct from old.poster_id or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by
        or new.report_count is distinct from old.report_count) and not v_admin and not v_internal then
      raise exception 'Only an admin can change that' using errcode = '42501';
    end if;
  end if;
  if new.profile_id is not null and (tg_op = 'INSERT' or new.profile_id is distinct from old.profile_id)
     and not exists (select 1 from horsegpt.profiles p where p.id = new.profile_id and p.owner_id = new.poster_id and not p.is_minor) then
    raise exception 'HG_NOT_YOUR_PAGE: post for a page you own' using errcode = '42501';
  end if;
  if (tg_op = 'INSERT' or new.expires_on is distinct from old.expires_on)
     and not v_internal and (new.expires_on < current_date or new.expires_on > current_date + 90) then
    raise exception 'HG_JOB_EXPIRY: pick an end date within 90 days' using errcode = '22023';
  end if;
  if (tg_op = 'INSERT' or new.description is distinct from old.description or new.title is distinct from old.title
      or new.pay_text is distinct from old.pay_text)
     and (concat_ws(' ', new.title, new.description, new.pay_text) ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
          or concat_ws(' ', new.title, new.description, new.pay_text) ~ '\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}') then
    raise exception 'HG_NO_CONTACT: leave out phone numbers and emails; people answer by HorseGPT message' using errcode = '22023';
  end if;
  if new.hidden_at is not null and new.hidden_by is null and v_admin then new.hidden_by := (select auth.uid()); end if;
  if new.hidden_at is null then new.hidden_by := null; end if;
  return new;
end $$;
create trigger job_posts_guard before insert or update on horsegpt.job_posts
  for each row execute function horsegpt.guard_job_posts();

create policy job_posts_select on horsegpt.job_posts for select to authenticated
  using (horsegpt.is_member() and (poster_id = (select auth.uid()) or horsegpt.is_admin()
         or (hidden_at is null and status = 'open' and expires_on >= current_date
             and horsegpt.account_active(poster_id) and not horsegpt.blocked_either(poster_id))));
create policy job_posts_insert on horsegpt.job_posts for insert to authenticated
  with check (poster_id = (select auth.uid()) and horsegpt.is_member());
create policy job_posts_update on horsegpt.job_posts for update to authenticated
  using ((poster_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin())
  with check ((poster_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());
create policy job_posts_delete on horsegpt.job_posts for delete to authenticated
  using (poster_id = (select auth.uid()) or horsegpt.is_admin());

create policy job_reports_select on horsegpt.job_reports for select to authenticated
  using (reporter = (select auth.uid()) or horsegpt.is_admin());

create policy job_contacts_select on horsegpt.job_contacts for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin()
         or exists (select 1 from horsegpt.job_posts j where j.id = job_id and j.poster_id = (select auth.uid())));

-- The board (caller's own read rules apply). mine = I posted it.
create or replace function horsegpt.job_list(p_q text default null, p_kind text default null, p_state text default null,
  p_mine boolean default false, p_before timestamptz default null, p_limit int default 30)
returns table (id uuid, title text, kind text, discipline text, city text, state text, pay_text text, housing boolean,
               expires_on date, status text, created_at timestamptz, poster_name text, page_name text, page_slug text,
               mine boolean, contacts int)
language sql stable set search_path = '' as $$
  select j.id, j.title, j.kind, j.discipline, j.city, j.state, j.pay_text, j.housing, j.expires_on,
         case when j.hidden_at is not null then 'hidden' when j.expires_on < current_date then 'expired' else j.status end,
         j.created_at, horsegpt.display_name(j.poster_id), p.name, p.slug, j.poster_id = (select auth.uid()),
         case when j.poster_id = (select auth.uid()) then (select count(*)::int from horsegpt.job_contacts c where c.job_id = j.id) end
  from horsegpt.job_posts j left join horsegpt.profiles p on p.id = j.profile_id
  where (case when coalesce(p_mine, false) then j.poster_id = (select auth.uid())
              else j.status = 'open' and j.hidden_at is null and j.expires_on >= current_date end)
    and (p_kind is null or j.kind = p_kind)
    and (p_state is null or j.state = upper(p_state))
    and (char_length(btrim(coalesce(p_q, ''))) < 2
         or position(lower(btrim(p_q)) in lower(j.title || ' ' || coalesce(j.discipline, '') || ' ' || j.description)) > 0)
    and (p_before is null or j.created_at < p_before)
  order by j.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;

-- One post with what the viewer may do: can_contact = ok | own | minor | closed | youth_rule | unavailable | contacted
create or replace function horsegpt.job_get(p_id uuid)
returns table (id uuid, title text, kind text, discipline text, city text, state text, pay_text text, housing boolean,
               description text, min_age int, expires_on date, status text, created_at timestamptz, poster_name text,
               page_name text, page_slug text, mine boolean, contacts int, can_contact text, reported boolean)
language sql stable set search_path = '' as $$
  select j.id, j.title, j.kind, j.discipline, j.city, j.state, j.pay_text, j.housing, j.description, j.min_age::int,
         j.expires_on,
         case when j.hidden_at is not null then 'hidden' when j.expires_on < current_date then 'expired' else j.status end,
         j.created_at, horsegpt.display_name(j.poster_id), p.name, p.slug, j.poster_id = (select auth.uid()),
         case when j.poster_id = (select auth.uid()) then (select count(*)::int from horsegpt.job_contacts c where c.job_id = j.id) end,
         case when j.poster_id = (select auth.uid()) then 'own'
              when horsegpt.is_minor_account((select auth.uid())) then 'minor'
              when j.status <> 'open' or j.hidden_at is not null or j.expires_on < current_date then 'closed'
              when exists (select 1 from horsegpt.job_contacts c where c.job_id = j.id and c.user_id = (select auth.uid())) then 'contacted'
              when horsegpt.dm_can_message(j.poster_id) = 'ok' then 'ok'
              else horsegpt.dm_can_message(j.poster_id) end,
         exists (select 1 from horsegpt.job_reports r where r.job_id = j.id and r.reporter = (select auth.uid()))
  from horsegpt.job_posts j left join horsegpt.profiles p on p.id = j.profile_id
  where j.id = p_id;
$$;

-- Answer a post: opens (or reuses) the message thread with the poster and sends the first message. Returns the thread.
create or replace function horsegpt.job_contact(p_job uuid, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); j record; v_thread uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then
    raise exception 'HG_JOB_ADULTS: job posts are answered by members 18 or older' using errcode = '42501';
  end if;
  select x.id, x.poster_id, x.title into j from horsegpt.job_posts x
  where x.id = p_job and x.status = 'open' and x.hidden_at is null and x.expires_on >= current_date
    and horsegpt.account_active(x.poster_id) and not horsegpt.blocked_either(x.poster_id);
  if j.id is null then raise exception 'HG_NOT_FOUND: this post is closed' using errcode = '22023'; end if;
  if j.poster_id = v_me then raise exception 'HG_OWN_ITEM: this is your own post' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 2 then raise exception 'HG_EMPTY: write a message' using errcode = '22023'; end if;
  v_thread := horsegpt.dm_open(j.poster_id);
  perform horsegpt.dm_send(v_thread, left('About your job post "' || j.title || '": ' || btrim(p_body), 4000));
  insert into horsegpt.job_contacts (job_id, user_id) values (j.id, v_me) on conflict do nothing;
  return v_thread;
end $$;

-- Report a post. Goes into the admins' report queue (against the poster, with the post named in the note);
-- three different reporters hide the post until an admin looks.
create or replace function horsegpt.job_report(p_job uuid, p_reason text, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); j record; v_new boolean;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.id, x.poster_id, x.title into j from horsegpt.job_posts x
  where x.id = p_job and (x.hidden_at is null or horsegpt.is_admin()) and not horsegpt.blocked_by_me(x.poster_id);
  if j.id is null then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
  if j.poster_id = v_me then raise exception 'HG_OWN_ITEM: you cannot report your own post' using errcode = '22023'; end if;
  perform horsegpt.report_item('member', j.poster_id, p_reason,
    left('Job post "' || j.title || '" (/jobs/' || j.id || ')' || coalesce(': ' || nullif(btrim(p_note), ''), ''), 1000));
  insert into horsegpt.job_reports (job_id, reporter, reason, note)
  values (j.id, v_me, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict do nothing returning true into v_new;
  if v_new then
    perform set_config('horsegpt.job_internal', 'on', true);
    update horsegpt.job_posts x set report_count = x.report_count + 1,
           hidden_at = case when x.report_count + 1 >= 3 and x.hidden_at is null then now() else x.hidden_at end
     where x.id = j.id;
    perform set_config('horsegpt.job_internal', 'off', true);
  end if;
  return 'ok';
end $$;

-- ===========================================================================
-- 5. REMOTE COACHING ON RIDE VIDEOS (#51/#280, flow #235)
-- ===========================================================================
create table horsegpt.video_shares (
  id uuid primary key default gen_random_uuid(),
  training_log_id uuid not null references horsegpt.training_logs (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  coach_id uuid not null references auth.users (id) on delete cascade,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (training_log_id, coach_id),
  constraint video_shares_not_self check (owner_id <> coach_id)
);
create index video_shares_coach_idx on horsegpt.video_shares (coach_id, created_at desc);
create index video_shares_owner_idx on horsegpt.video_shares (owner_id, created_at desc);
alter table horsegpt.video_shares enable row level security;
alter table horsegpt.video_shares force row level security;

-- Is the signed-in member an active coach on this log (shared, not taken back, rider active and not blocked)?
create or replace function horsegpt.coach_can(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.video_shares s
    where s.training_log_id = p_log and s.coach_id = (select auth.uid()) and s.revoked_at is null
      and horsegpt.account_active(s.owner_id) and not horsegpt.blocked_either(s.owner_id));
$$;

-- Storage rule helper: may the signed-in coach read this care-files object (the video of a log shared with them)?
create or replace function horsegpt.coach_video_can(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_name is not null and exists (
    select 1 from horsegpt.training_logs l
    where l.video_path = p_name and horsegpt.coach_can(l.id));
$$;

create or replace function horsegpt.guard_video_shares()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_why text;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from horsegpt.training_logs l
                   where l.id = new.training_log_id and l.rider_id = new.owner_id and l.video_path is not null) then
      raise exception 'HG_NO_VIDEO: share one of your own rides that has a video' using errcode = '22023';
    end if;
    v_why := horsegpt.dm_can_message(new.coach_id);
    if v_why <> 'ok' then
      raise exception 'HG_COACH_NOT_ALLOWED: %', v_why using errcode = '42501';
    end if;
    if (select count(*) from horsegpt.video_shares s where s.owner_id = new.owner_id and s.created_at > now() - interval '1 day') >= 30 then
      raise exception 'HG_SHARE_LIMIT: 30 shares a day' using errcode = '54000';
    end if;
    perform horsegpt.notify(new.coach_id, 'messages', 'video_shared', horsegpt.display_name(new.owner_id) || ' shared a ride video with you',
      left(new.note, 300), '/coaching/' || new.training_log_id, new.owner_id, 'training_log', new.training_log_id);
  else
    if new.training_log_id is distinct from old.training_log_id or new.owner_id is distinct from old.owner_id
       or new.coach_id is distinct from old.coach_id or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger video_shares_guard before insert or update on horsegpt.video_shares
  for each row execute function horsegpt.guard_video_shares();

create policy video_shares_select on horsegpt.video_shares for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin()
         or (coach_id = (select auth.uid()) and revoked_at is null and horsegpt.account_active(owner_id)
             and not horsegpt.blocked_either(owner_id)));
create policy video_shares_insert on horsegpt.video_shares for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy video_shares_update on horsegpt.video_shares for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy video_shares_delete on horsegpt.video_shares for delete to authenticated using (owner_id = (select auth.uid()));

-- Extra (additive) rules on the barn-care tables: a coach reads and adds comments on a log shared with them.
create policy video_comments_coach_select on horsegpt.video_comments for select to authenticated
  using (horsegpt.coach_can(training_log_id));
create policy video_comments_coach_insert on horsegpt.video_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and horsegpt.coach_can(training_log_id));

-- The rider hears about a coach's comment (the coach hears about the rider's reply).
create or replace function horsegpt.on_video_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rider uuid; r record;
begin
  select l.rider_id into v_rider from horsegpt.training_logs l where l.id = new.training_log_id;
  if v_rider is distinct from new.author_id then
    perform horsegpt.notify(v_rider, 'comments', 'video_comment', horsegpt.display_name(new.author_id) || ' commented on your ride video',
      left(new.body, 300), '/coaching/' || new.training_log_id, new.author_id, 'training_log', new.training_log_id);
  else
    for r in select s.coach_id from horsegpt.video_shares s where s.training_log_id = new.training_log_id and s.revoked_at is null loop
      perform horsegpt.notify(r.coach_id, 'comments', 'video_comment', horsegpt.display_name(new.author_id) || ' replied on a ride video',
        left(new.body, 300), '/coaching/' || new.training_log_id, new.author_id, 'training_log', new.training_log_id);
    end loop;
  end if;
  return new;
end $$;
create trigger video_comments_notify after insert on horsegpt.video_comments
  for each row execute function horsegpt.on_video_comment();

-- My shared rides and rides shared with me (one row per log).
create or replace function horsegpt.coaching_list()
returns table (log_id uuid, role text, on_date date, what text, horse_name text, other_names text, comments int,
               last_comment_at timestamptz, shared_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select l.id, 'rider'::text as role, l.on_date, l.what, l.animal_id,
           (select string_agg(horsegpt.display_name(s.coach_id), ', ' order by s.created_at)
              from horsegpt.video_shares s where s.training_log_id = l.id and s.revoked_at is null) as others,
           (select max(s.created_at) from horsegpt.video_shares s where s.training_log_id = l.id) as shared_at
    from horsegpt.training_logs l
    where l.rider_id = (select auth.uid()) and l.video_path is not null
      and exists (select 1 from horsegpt.video_shares s where s.training_log_id = l.id)
  ), coached as (
    select l.id, 'coach'::text, l.on_date, l.what, l.animal_id, horsegpt.display_name(l.rider_id), s.created_at
    from horsegpt.video_shares s join horsegpt.training_logs l on l.id = s.training_log_id
    where s.coach_id = (select auth.uid()) and horsegpt.coach_can(l.id)
  )
  select x.id, x.role, x.on_date, x.what, a.name, x.others,
         (select count(*)::int from horsegpt.video_comments c where c.training_log_id = x.id),
         (select max(c.created_at) from horsegpt.video_comments c where c.training_log_id = x.id),
         x.shared_at
  from (select * from mine union all select * from coached) x
  left join horsegpt.animals a on a.id = x.animal_id
  where horsegpt.is_member()
  order by coalesce((select max(c.created_at) from horsegpt.video_comments c where c.training_log_id = x.id), x.shared_at) desc nulls last
  limit 200;
$$;

-- One shared ride for the rider or a coach. Rider's private notes go only to the rider; never GPS.
create or replace function horsegpt.coaching_log(p_log uuid)
returns table (log_id uuid, role text, on_date date, kind text, what text, minutes int, notes text, video_path text,
               horse_name text, rider_name text, share_note text, coaches jsonb)
language sql stable security definer set search_path = '' as $$
  select l.id, case when l.rider_id = (select auth.uid()) then 'rider' else 'coach' end, l.on_date, l.kind, l.what, l.minutes,
         case when l.rider_id = (select auth.uid()) then l.notes end, l.video_path, a.name, horsegpt.display_name(l.rider_id),
         (select s.note from horsegpt.video_shares s where s.training_log_id = l.id
            and (s.coach_id = (select auth.uid()) or l.rider_id = (select auth.uid())) order by s.created_at limit 1),
         case when l.rider_id = (select auth.uid()) then coalesce((
           select jsonb_agg(jsonb_build_object('share_id', s.id, 'name', horsegpt.display_name(s.coach_id), 'shared_at', s.created_at)
                            order by s.created_at)
           from horsegpt.video_shares s where s.training_log_id = l.id and s.revoked_at is null), '[]'::jsonb) end
  from horsegpt.training_logs l left join horsegpt.animals a on a.id = l.animal_id
  where l.id = p_log and l.video_path is not null and horsegpt.is_member()
    and (l.rider_id = (select auth.uid()) or horsegpt.coach_can(l.id));
$$;

-- Comments on a shared ride, oldest first, with the author's shown name.
create or replace function horsegpt.coaching_comments(p_log uuid)
returns table (id uuid, at_ms int, body text, author_name text, mine boolean, from_rider boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.at_ms, c.body, horsegpt.display_name(c.author_id), c.author_id = (select auth.uid()),
         c.author_id = l.rider_id, c.created_at
  from horsegpt.video_comments c join horsegpt.training_logs l on l.id = c.training_log_id
  where c.training_log_id = p_log and horsegpt.is_member()
    and (l.rider_id = (select auth.uid()) or horsegpt.coach_can(l.id))
    and not horsegpt.blocked_either(c.author_id)
  order by c.at_ms, c.created_at
  limit 500;
$$;

-- Share a ride with a coach by member number. Returns the share id.
create or replace function horsegpt.coaching_share(p_log uuid, p_coach_no bigint, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_coach uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.user_id into v_coach from horsegpt.accounts a where a.member_no = p_coach_no and a.status = 'active';
  if v_coach is null then raise exception 'HG_NO_MEMBER: no member with that number' using errcode = '22023'; end if;
  if v_coach = (select auth.uid()) then raise exception 'HG_SELF: pick someone else as your coach' using errcode = '22023'; end if;
  insert into horsegpt.video_shares (training_log_id, owner_id, coach_id, note)
  values (p_log, (select auth.uid()), v_coach, nullif(left(btrim(coalesce(p_note, '')), 500), ''))
  on conflict (training_log_id, coach_id) do update set revoked_at = null, note = coalesce(excluded.note, horsegpt.video_shares.note)
  returning id into v_id;
  return v_id;
end $$;

-- Coaches read the shared video file in the private care-files bucket (extra rule; the bucket's own rules stay).
create policy horsegpt_care_files_coach_select on storage.objects for select to authenticated
  using (bucket_id = 'care-files' and horsegpt.coach_video_can(name));

-- ===========================================================================
-- 6. DONE-FOR-YOU ENTRY SERVICE (#205) AND CUSTOM SOFTWARE / WHITE-LABEL (#206)
-- ===========================================================================
create table horsegpt.service_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('entry_service', 'custom_software')),
  ticket_id uuid not null references horsegpt.support_tickets (id) on delete cascade,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 8000),
  created_at timestamptz not null default now()
);
create index service_requests_user_idx on horsegpt.service_requests (user_id, created_at desc);
create index service_requests_ticket_idx on horsegpt.service_requests (ticket_id);
alter table horsegpt.service_requests enable row level security;
alter table horsegpt.service_requests force row level security;
create policy service_requests_select on horsegpt.service_requests for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());

-- Send a request: becomes a support ticket (a person answers within 2 business days). Returns the ticket.
create or replace function horsegpt.service_request_create(p_kind text, p_subject text, p_body text, p_details jsonb default '{}'::jsonb)
returns table (request_id uuid, ticket_id uuid, ticket_no bigint, due_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); t record; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind not in ('entry_service', 'custom_software') then raise exception 'HG_BAD_KIND: unknown service' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 10 then raise exception 'HG_EMPTY: tell us a bit more' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.service_requests s where s.user_id = v_me and s.created_at > now() - interval '1 day') >= 5 then
    raise exception 'HG_SERVICE_LIMIT: 5 requests a day' using errcode = '54000';
  end if;
  select * into t from horsegpt.support_ticket_create('other',
    left((case p_kind when 'entry_service' then 'Entry service: ' else 'Custom software: ' end) || btrim(coalesce(p_subject, 'request')), 160),
    left(btrim(p_body), 8000), null, case p_kind when 'entry_service' then '/services/entries' else '/services/custom' end);
  insert into horsegpt.service_requests (user_id, kind, ticket_id, details)
  values (v_me, p_kind, t.id, case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end)
  returning id into v_id;
  return query select v_id, t.id, t.ticket_no, t.due_at;
end $$;

-- My requests with their ticket status.
create or replace function horsegpt.my_service_requests()
returns table (id uuid, kind text, ticket_id uuid, ticket_no bigint, subject text, status text, due_at timestamptz, created_at timestamptz)
language sql stable set search_path = '' as $$
  select r.id, r.kind, r.ticket_id, t.ticket_no, t.subject, t.status, t.due_at, r.created_at
  from horsegpt.service_requests r join horsegpt.support_tickets t on t.id = r.ticket_id
  where r.user_id = (select auth.uid())
  order by r.created_at desc limit 100;
$$;

-- ===========================================================================
-- 7. GRANTS
-- ===========================================================================
revoke all on horsegpt.news_sources, horsegpt.news_items, horsegpt.news_follows, horsegpt.sponsors, horsegpt.job_posts,
  horsegpt.job_reports, horsegpt.job_contacts, horsegpt.video_shares, horsegpt.service_requests from anon, authenticated;
grant select, insert (name, kind, site_url, feed_url, topics, status), update (name, kind, site_url, feed_url, topics, status),
  delete on horsegpt.news_sources to authenticated;
grant select, update (hidden_at, hidden_by) on horsegpt.news_items to authenticated;
grant select, insert (kind, target), delete on horsegpt.news_follows to authenticated;
grant select, insert (name, blurb, website, cta_label, status, starts_on, ends_on, sort),
  update (name, blurb, website, cta_label, status, starts_on, ends_on, sort), delete on horsegpt.sponsors to authenticated;
grant select, insert (profile_id, title, kind, discipline, city, state, pay_text, housing, description, min_age, expires_on),
  update (profile_id, title, kind, discipline, city, state, pay_text, housing, description, min_age, expires_on, status, hidden_at),
  delete on horsegpt.job_posts to authenticated;
grant select on horsegpt.job_reports, horsegpt.job_contacts, horsegpt.service_requests to authenticated;
grant select, insert (training_log_id, coach_id, note), update (note, revoked_at), delete on horsegpt.video_shares to authenticated;
grant all on horsegpt.news_sources, horsegpt.news_items, horsegpt.news_follows, horsegpt.sponsors, horsegpt.job_posts,
  horsegpt.job_reports, horsegpt.job_contacts, horsegpt.video_shares, horsegpt.service_requests to service_role;

do $$
declare
  v_mine text[] := array['news_follow_count', 'is_confirmed_adult', 'is_under_13_account', 'sponsors_allowed', 'news_feed', 'svc_news_claim',
    'svc_news_ingest', 'directory_search', 'directory_save', 'guard_job_posts', 'job_list', 'job_get', 'job_contact',
    'job_report', 'coach_can', 'coach_video_can', 'guard_video_shares', 'on_video_comment', 'coaching_list', 'coaching_log',
    'coaching_comments', 'coaching_share', 'service_request_create', 'my_service_requests'];
  r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'horsegpt' and p.proname = any (v_mine) loop
    execute 'revoke all on function ' || r.f || ' from public, anon, authenticated';
  end loop;
end $$;
-- helpers used in row rules and the storage rule
grant execute on function horsegpt.news_follow_count(), horsegpt.is_confirmed_adult(uuid), horsegpt.is_under_13_account(uuid), horsegpt.sponsors_allowed(),
  horsegpt.coach_can(uuid), horsegpt.coach_video_can(text) to authenticated;
-- member functions
grant execute on function horsegpt.news_feed(text, text, uuid, timestamptz, int),
  horsegpt.directory_search(text, text, text, text, numeric, numeric, int), horsegpt.directory_save(uuid),
  horsegpt.job_list(text, text, text, boolean, timestamptz, int), horsegpt.job_get(uuid), horsegpt.job_contact(uuid, text),
  horsegpt.job_report(uuid, text, text), horsegpt.coaching_list(), horsegpt.coaching_log(uuid), horsegpt.coaching_comments(uuid),
  horsegpt.coaching_share(uuid, bigint, text), horsegpt.service_request_create(text, text, text, jsonb),
  horsegpt.my_service_requests()
  to authenticated;
-- server only (the app server with the secret key)
grant execute on function horsegpt.svc_news_claim(int, uuid), horsegpt.svc_news_ingest(uuid, boolean, text, jsonb) to service_role;

-- ===========================================================================
-- 8. SAFETY EPILOGUE: every table made here has row security on (forced) and nothing for signed-out visitors.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['news_sources', 'news_items', 'news_follows', 'sponsors', 'job_posts', 'job_reports', 'job_contacts',
                           'video_shares', 'service_requests'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
    execute format('revoke all on horsegpt.%I from anon', t);
  end loop;
end $$;
