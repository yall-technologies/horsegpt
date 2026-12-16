-- Community (group b): fundraisers and donations, jobs board, rescue/adoption/rehoming, meet horse people
-- (ride buddies + adults-only dating), fan judging and fantasy stable.
--
-- Sits on top of the backend migrations (horsegpt.is_member, is_team_admin, is_minor_account, display_name,
-- blocked_either, blocked_by_me, notify, can_view_event, result_public_ok, events/classes/entries/results, profiles).
-- Every table: row level security on and forced, rows by auth.uid(), nothing for anon.
-- Lists are for signed-in members only.
--
-- Undo:
--   drop table if exists horsegpt.fundraiser_donations, horsegpt.fundraisers, horsegpt.job_applications,
--     horsegpt.job_saves, horsegpt.jobs, horsegpt.rehoming_enquiries, horsegpt.rehoming_listings,
--     horsegpt.meet_waves, horsegpt.meet_cards, horsegpt.community_fan_scores, horsegpt.fantasy_teams cascade;
--   drop function if exists horsegpt.community_name(uuid), horsegpt.fundraiser_progress(uuid[]),
--     horsegpt.fundraiser_donors(uuid), horsegpt.donation_start(uuid, int, boolean, text),
--     horsegpt.donation_set_session(uuid, text), horsegpt.donation_confirm(uuid, text),
--     horsegpt.job_applicants(uuid), horsegpt.job_apply(uuid, text), horsegpt.rehoming_enquiries_for(uuid),
--     horsegpt.rehoming_enquire(uuid, text), horsegpt.meet_allowed(uuid, text), horsegpt.meet_browse(text, text, text, text),
--     horsegpt.meet_wave(uuid, text), horsegpt.meet_unwave(uuid, text), horsegpt.meet_inbox(text),
--     horsegpt.meet_connections(text), horsegpt.fan_entry_ok(uuid, uuid), horsegpt.fan_judge_classes(uuid),
--     horsegpt.fan_judge_runs(uuid), horsegpt.fantasy_cost(int), horsegpt.fantasy_entries(uuid),
--     horsegpt.fantasy_save(uuid, uuid[]), horsegpt.fantasy_board(uuid), horsegpt.fantasy_results(uuid),
--     horsegpt.community_events();

-- ===========================================================================
-- 0. Shared: the name a member shows in community lists. Members under 18 show initials only.
-- ===========================================================================
create or replace function horsegpt.community_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when horsegpt.is_minor_account(p_user)
              then left(a.first_name, 1) || '. ' || left(a.last_name, 1) || '.'
              else horsegpt.display_name(p_user) end
  from horsegpt.accounts a where a.user_id = p_user and horsegpt.is_member();
$$;

-- ===========================================================================
-- 1. FUNDRAISERS AND DONATIONS (a farm, rescue or club page raises money; members give through Stripe test mode)
-- ===========================================================================
create table horsegpt.fundraisers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  story text not null check (char_length(btrim(story)) between 1 and 4000),
  goal_cents bigint not null check (goal_cents between 100 and 100000000),
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  ends_on date,
  thank_you text check (thank_you is null or char_length(thank_you) <= 1000),
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fundraisers_profile_idx on horsegpt.fundraisers (profile_id);
create index fundraisers_created_by_idx on horsegpt.fundraisers (created_by);
create index fundraisers_status_idx on horsegpt.fundraisers (status, created_at desc);
create trigger fundraisers_touch before update on horsegpt.fundraisers
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt.fundraiser_donations (
  id uuid primary key default gen_random_uuid(),
  fundraiser_id uuid not null references horsegpt.fundraisers (id) on delete cascade,
  donor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount_cents int not null check (amount_cents between 100 and 1000000),
  show_name boolean not null default true,
  message text check (message is null or char_length(message) <= 300),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  stripe_session text unique check (stripe_session is null or char_length(stripe_session) <= 200),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index fundraiser_donations_fundraiser_idx on horsegpt.fundraiser_donations (fundraiser_id, status);
create index fundraiser_donations_donor_idx on horsegpt.fundraiser_donations (donor_id);

alter table horsegpt.fundraisers enable row level security;
alter table horsegpt.fundraisers force row level security;
alter table horsegpt.fundraiser_donations enable row level security;
alter table horsegpt.fundraiser_donations force row level security;

create policy fundraisers_select on horsegpt.fundraisers for select to authenticated
  using (horsegpt.is_member() and (horsegpt.is_team_admin(profile_id) or not horsegpt.blocked_either(created_by)));
create policy fundraisers_insert on horsegpt.fundraisers for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.is_member() and horsegpt.is_team_admin(profile_id)
              and exists (select 1 from horsegpt.profiles p where p.id = fundraisers.profile_id
                          and p.kind::text in ('farm', 'organization', 'business')));
create policy fundraisers_update on horsegpt.fundraisers for update to authenticated
  using (horsegpt.is_team_admin(profile_id)) with check (horsegpt.is_team_admin(profile_id));
create policy fundraisers_delete on horsegpt.fundraisers for delete to authenticated
  using (horsegpt.is_team_admin(profile_id)
         and not exists (select 1 from horsegpt.fundraiser_donations d where d.fundraiser_id = fundraisers.id and d.status = 'paid'));

-- Donors see their own gifts; the page's admins see every gift to their fundraiser. Writes only through functions.
create policy fundraiser_donations_select on horsegpt.fundraiser_donations for select to authenticated
  using (donor_id = (select auth.uid())
         or exists (select 1 from horsegpt.fundraisers f where f.id = fundraiser_id and horsegpt.is_team_admin(f.profile_id)));

-- Money raised and donor count for a list of fundraisers (paid gifts only).
create or replace function horsegpt.fundraiser_progress(p_ids uuid[])
returns table (fundraiser_id uuid, raised_cents bigint, donors int)
language sql stable security definer set search_path = '' as $$
  select f.id, coalesce(sum(d.amount_cents) filter (where d.status = 'paid'), 0)::bigint,
         (count(distinct d.donor_id) filter (where d.status = 'paid'))::int
  from horsegpt.fundraisers f
  left join horsegpt.fundraiser_donations d on d.fundraiser_id = f.id
  where f.id = any (p_ids) and horsegpt.is_member()
  group by f.id;
$$;

-- The donor list: name or "Anonymous", amount, message. Paid gifts only, newest first.
create or replace function horsegpt.fundraiser_donors(p_fundraiser uuid)
returns table (id uuid, name text, amount_cents int, message text, paid_at timestamptz, mine boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, case when d.show_name then horsegpt.community_name(d.donor_id) else null end,
         d.amount_cents, d.message, d.paid_at, d.donor_id = (select auth.uid())
  from horsegpt.fundraiser_donations d
  join horsegpt.fundraisers f on f.id = d.fundraiser_id
  where d.fundraiser_id = p_fundraiser and d.status = 'paid' and horsegpt.is_member()
    and (horsegpt.is_team_admin(f.profile_id) or not horsegpt.blocked_either(f.created_by))
  order by d.paid_at desc nulls last
  limit 500;
$$;

-- Step 1 of giving: a pending gift (the amount is fixed here and can't change later).
create or replace function horsegpt.donation_start(p_fundraiser uuid, p_amount_cents int, p_show_name boolean, p_message text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_f horsegpt.fundraisers;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_f from horsegpt.fundraisers f where f.id = p_fundraiser;
  if not found or horsegpt.blocked_either(v_f.created_by) then raise exception 'HG_NOT_FOUND: no such fundraiser' using errcode = '22023'; end if;
  if v_f.status <> 'open' or (v_f.ends_on is not null and v_f.ends_on < current_date) then
    raise exception 'HG_CLOSED: this fundraiser is closed' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents < 100 or p_amount_cents > 1000000 then
    raise exception 'HG_AMOUNT: give between $1 and $10,000' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.fundraiser_donations d
      where d.donor_id = (select auth.uid()) and d.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'HG_LIMIT: too many tries; wait an hour' using errcode = '54000';
  end if;
  insert into horsegpt.fundraiser_donations (fundraiser_id, amount_cents, show_name, message)
  values (p_fundraiser, p_amount_cents, coalesce(p_show_name, true), nullif(left(btrim(coalesce(p_message, '')), 300), ''))
  returning id into v_id;
  return v_id;
end $$;

-- Step 2: the server stores the Stripe Checkout session it made for this gift (once).
create or replace function horsegpt.donation_set_session(p_donation uuid, p_session text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.fundraiser_donations set stripe_session = p_session
  where id = p_donation and donor_id = (select auth.uid()) and status = 'pending' and stripe_session is null
    and p_session ~ '^[A-Za-z0-9_]{6,200}$';
  if not found then raise exception 'HG_NOT_FOUND: no such gift' using errcode = '22023'; end if;
end $$;

-- Step 3: after the server has checked the session with Stripe (paid, same amount), the gift counts.
-- Pick: test mode only. Before real money, move this step to a Stripe webhook with the service key.
create or replace function horsegpt.donation_confirm(p_donation uuid, p_session text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_d horsegpt.fundraiser_donations; v_f horsegpt.fundraisers; v_admin uuid;
begin
  select * into v_d from horsegpt.fundraiser_donations d
  where d.id = p_donation and d.donor_id = (select auth.uid()) and d.stripe_session = p_session;
  if not found then raise exception 'HG_NOT_FOUND: no such gift' using errcode = '22023'; end if;
  if v_d.status = 'paid' then return v_d.fundraiser_id; end if;
  update horsegpt.fundraiser_donations set status = 'paid', paid_at = now() where id = v_d.id;
  select * into v_f from horsegpt.fundraisers f where f.id = v_d.fundraiser_id;
  select p.owner_id into v_admin from horsegpt.profiles p where p.id = v_f.profile_id;
  perform horsegpt.notify(v_admin, 'account', 'donation', 'New gift to ' || v_f.title,
    case when v_d.show_name then horsegpt.community_name(v_d.donor_id) else 'Someone' end || ' gave $' || (v_d.amount_cents / 100)::text,
    '/community/fundraisers/' || v_f.id, case when v_d.show_name then v_d.donor_id else null end, 'fundraiser', v_f.id);
  return v_d.fundraiser_id;
end $$;

-- ===========================================================================
-- 2. JOBS BOARD (horse jobs and working-student spots)
-- ===========================================================================
create table horsegpt.jobs (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  kind text not null default 'job' check (kind in ('job', 'working_student')),
  role text not null check (char_length(btrim(role)) between 2 and 120),
  discipline text check (discipline is null or char_length(discipline) <= 60),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  pay_text text check (pay_text is null or char_length(pay_text) <= 120),
  housing boolean not null default false,
  start_on date,
  details text check (details is null or char_length(details) <= 3000),
  status text not null default 'open' check (status in ('open', 'filled')),
  filled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_poster_idx on horsegpt.jobs (poster_id);
create index jobs_profile_idx on horsegpt.jobs (profile_id);
create index jobs_open_idx on horsegpt.jobs (status, created_at desc);
create trigger jobs_touch before update on horsegpt.jobs for each row execute function horsegpt.touch_updated_at();

create table horsegpt.job_saves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id uuid not null references horsegpt.jobs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);
create index job_saves_job_idx on horsegpt.job_saves (job_id);

create table horsegpt.job_applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references horsegpt.jobs (id) on delete cascade,
  applicant_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note text not null check (char_length(btrim(note)) between 1 and 1500),
  created_at timestamptz not null default now(),
  unique (job_id, applicant_id)
);
create index job_applications_applicant_idx on horsegpt.job_applications (applicant_id);

alter table horsegpt.jobs enable row level security;              alter table horsegpt.jobs force row level security;
alter table horsegpt.job_saves enable row level security;         alter table horsegpt.job_saves force row level security;
alter table horsegpt.job_applications enable row level security;  alter table horsegpt.job_applications force row level security;

create policy jobs_select on horsegpt.jobs for select to authenticated
  using (poster_id = (select auth.uid()) or (horsegpt.is_member() and not horsegpt.blocked_either(poster_id)));
create policy jobs_insert on horsegpt.jobs for insert to authenticated
  with check (poster_id = (select auth.uid()) and horsegpt.is_member()
              and (profile_id is null or horsegpt.is_team_admin(profile_id)));
create policy jobs_update on horsegpt.jobs for update to authenticated
  using (poster_id = (select auth.uid()))
  with check (poster_id = (select auth.uid()) and (profile_id is null or horsegpt.is_team_admin(profile_id)));
create policy jobs_delete on horsegpt.jobs for delete to authenticated using (poster_id = (select auth.uid()));

create policy job_saves_select on horsegpt.job_saves for select to authenticated using (user_id = (select auth.uid()));
create policy job_saves_insert on horsegpt.job_saves for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
              and exists (select 1 from horsegpt.jobs j where j.id = job_saves.job_id));
create policy job_saves_delete on horsegpt.job_saves for delete to authenticated using (user_id = (select auth.uid()));

-- Applicants see their own; posters see applications to their jobs. Applying goes through job_apply.
create policy job_applications_select on horsegpt.job_applications for select to authenticated
  using (applicant_id = (select auth.uid())
         or exists (select 1 from horsegpt.jobs j where j.id = job_id and j.poster_id = (select auth.uid())));
create policy job_applications_delete on horsegpt.job_applications for delete to authenticated
  using (applicant_id = (select auth.uid()));

create or replace function horsegpt.job_apply(p_job uuid, p_note text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_job horsegpt.jobs; v_id uuid; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_job from horsegpt.jobs j where j.id = p_job;
  if not found or horsegpt.blocked_either(v_job.poster_id) then raise exception 'HG_NOT_FOUND: no such job' using errcode = '22023'; end if;
  if v_job.poster_id = v_me then raise exception 'HG_OWN_ITEM: this is your own post' using errcode = '22023'; end if;
  if v_job.status <> 'open' then raise exception 'HG_CLOSED: this spot is filled' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_note, ''))) < 1 then raise exception 'HG_NOTE: say a little about yourself' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.job_applications a where a.applicant_id = v_me and a.created_at > now() - interval '1 day') >= 30 then
    raise exception 'HG_LIMIT: 30 a day' using errcode = '54000';
  end if;
  insert into horsegpt.job_applications (job_id, note) values (p_job, left(btrim(p_note), 1500))
  on conflict (job_id, applicant_id) do update set note = excluded.note
  returning id into v_id;
  perform horsegpt.notify(v_job.poster_id, 'messages', 'job_application', 'New reply to your post: ' || v_job.role,
    left(btrim(p_note), 200), '/community/jobs/' || v_job.id, v_me, 'job', v_job.id);
  return v_id;
end $$;

-- For the poster: who applied, with the name they show.
create or replace function horsegpt.job_applicants(p_job uuid)
returns table (id uuid, applicant_id uuid, name text, note text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.applicant_id, horsegpt.community_name(a.applicant_id), a.note, a.created_at
  from horsegpt.job_applications a join horsegpt.jobs j on j.id = a.job_id
  where a.job_id = p_job and j.poster_id = (select auth.uid()) and horsegpt.is_member()
    and not horsegpt.blocked_either(a.applicant_id)
  order by a.created_at desc;
$$;

-- ===========================================================================
-- 3. RESCUE, ADOPTION AND REHOMING
-- ===========================================================================
create table horsegpt.rehoming_listings (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('adoption', 'rehoming')),
  profile_id uuid references horsegpt.profiles (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 80),
  breed text check (breed is null or char_length(breed) <= 60),
  sex text not null default 'unknown' check (sex in ('mare', 'gelding', 'stallion', 'unknown')),
  age_years int check (age_years is null or age_years between 0 and 45),
  height_hh numeric(4,1) check (height_hh is null or height_hh between 6 and 20),
  color text check (color is null or char_length(color) <= 40),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  fee_text text check (fee_text is null or char_length(fee_text) <= 80),
  suited_for text check (suited_for is null or char_length(suited_for) <= 200),
  story text not null check (char_length(btrim(story)) between 1 and 3000),
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  status text not null default 'available' check (status in ('available', 'pending', 'adopted')),
  adopted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rehoming_adoption_needs_page check (kind = 'rehoming' or profile_id is not null)
);
create index rehoming_listings_owner_idx on horsegpt.rehoming_listings (owner_id);
create index rehoming_listings_profile_idx on horsegpt.rehoming_listings (profile_id);
create index rehoming_listings_status_idx on horsegpt.rehoming_listings (status, created_at desc);
create trigger rehoming_listings_touch before update on horsegpt.rehoming_listings
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt.rehoming_enquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.rehoming_listings (id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 1500),
  created_at timestamptz not null default now(),
  unique (listing_id, sender_id)
);
create index rehoming_enquiries_sender_idx on horsegpt.rehoming_enquiries (sender_id);

alter table horsegpt.rehoming_listings enable row level security;  alter table horsegpt.rehoming_listings force row level security;
alter table horsegpt.rehoming_enquiries enable row level security; alter table horsegpt.rehoming_enquiries force row level security;

create policy rehoming_listings_select on horsegpt.rehoming_listings for select to authenticated
  using (owner_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id))
         or (horsegpt.is_member() and not horsegpt.blocked_either(owner_id)));
create policy rehoming_listings_insert on horsegpt.rehoming_listings for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
              and (profile_id is null or horsegpt.is_team_admin(profile_id)));
create policy rehoming_listings_update on horsegpt.rehoming_listings for update to authenticated
  using (owner_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id)))
  with check ((owner_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id)))
              and (profile_id is null or horsegpt.is_team_admin(profile_id)));
create policy rehoming_listings_delete on horsegpt.rehoming_listings for delete to authenticated
  using (owner_id = (select auth.uid()) or (profile_id is not null and horsegpt.is_team_admin(profile_id)));

create policy rehoming_enquiries_select on horsegpt.rehoming_enquiries for select to authenticated
  using (sender_id = (select auth.uid())
         or exists (select 1 from horsegpt.rehoming_listings l where l.id = listing_id
                    and (l.owner_id = (select auth.uid()) or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id)))));
create policy rehoming_enquiries_delete on horsegpt.rehoming_enquiries for delete to authenticated
  using (sender_id = (select auth.uid()));

create or replace function horsegpt.rehoming_enquire(p_listing uuid, p_message text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_l horsegpt.rehoming_listings; v_id uuid; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.rehoming_listings l where l.id = p_listing;
  if not found or horsegpt.blocked_either(v_l.owner_id) then raise exception 'HG_NOT_FOUND: no such horse' using errcode = '22023'; end if;
  if v_l.owner_id = v_me then raise exception 'HG_OWN_ITEM: this is your own listing' using errcode = '22023'; end if;
  if v_l.status = 'adopted' then raise exception 'HG_CLOSED: this horse has a home' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_message, ''))) < 1 then raise exception 'HG_NOTE: write a short message' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.rehoming_enquiries e where e.sender_id = v_me and e.created_at > now() - interval '1 day') >= 30 then
    raise exception 'HG_LIMIT: 30 a day' using errcode = '54000';
  end if;
  insert into horsegpt.rehoming_enquiries (listing_id, message) values (p_listing, left(btrim(p_message), 1500))
  on conflict (listing_id, sender_id) do update set message = excluded.message
  returning id into v_id;
  perform horsegpt.notify(v_l.owner_id, 'messages', 'rehoming_enquiry', 'Someone asked about ' || v_l.horse_name,
    left(btrim(p_message), 200), '/community/rescue/' || v_l.id, v_me, 'rehoming', v_l.id);
  return v_id;
end $$;

create or replace function horsegpt.rehoming_enquiries_for(p_listing uuid)
returns table (id uuid, sender_id uuid, name text, message text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, e.sender_id, horsegpt.community_name(e.sender_id), e.message, e.created_at
  from horsegpt.rehoming_enquiries e join horsegpt.rehoming_listings l on l.id = e.listing_id
  where e.listing_id = p_listing and horsegpt.is_member()
    and (l.owner_id = (select auth.uid()) or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id)))
    and not horsegpt.blocked_either(e.sender_id)
  order by e.created_at desc;
$$;

-- ===========================================================================
-- 4. MEET HORSE PEOPLE: ride buddies (every member) and dating (adults only, both sides; invisible to under-18s)
-- ===========================================================================
create table horsegpt.meet_cards (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('buddy', 'dating')),
  headline text check (headline is null or char_length(headline) <= 160),
  about text check (about is null or char_length(about) <= 600),
  disciplines text[] not null default '{}' check (cardinality(disciplines) <= 6),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  looking_for text[] not null default '{}'
    check (looking_for <@ array['riding_buddy', 'hauling_partner', 'barn_friend']::text[]),
  adult_confirmed_at timestamptz,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind),
  constraint meet_cards_dating_adult check (kind = 'buddy' or adult_confirmed_at is not null)
);
create index meet_cards_browse_idx on horsegpt.meet_cards (kind, state) where visible;
create trigger meet_cards_touch before update on horsegpt.meet_cards for each row execute function horsegpt.touch_updated_at();

create table horsegpt.meet_waves (
  from_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('buddy', 'dating')),
  created_at timestamptz not null default now(),
  primary key (from_id, to_id, kind),
  constraint meet_waves_not_self check (from_id <> to_id)
);
create index meet_waves_to_idx on horsegpt.meet_waves (to_id, kind);

alter table horsegpt.meet_cards enable row level security;  alter table horsegpt.meet_cards force row level security;
alter table horsegpt.meet_waves enable row level security;  alter table horsegpt.meet_waves force row level security;

-- Your own card only. Other members' cards come through meet_browse, which applies the age and block rules.
create policy meet_cards_select on horsegpt.meet_cards for select to authenticated using (user_id = (select auth.uid()));
create policy meet_cards_insert on horsegpt.meet_cards for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
              and (kind = 'buddy' or not horsegpt.is_minor_account((select auth.uid()))));
create policy meet_cards_update on horsegpt.meet_cards for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (kind = 'buddy' or not horsegpt.is_minor_account((select auth.uid()))));
create policy meet_cards_delete on horsegpt.meet_cards for delete to authenticated using (user_id = (select auth.uid()));

create policy meet_waves_select on horsegpt.meet_waves for select to authenticated using (from_id = (select auth.uid()));
create policy meet_waves_delete on horsegpt.meet_waves for delete to authenticated using (from_id = (select auth.uid()));

-- Can the signed-in member see (and wave at) p_other's card of this kind?
-- Dating: both must be adults (account age check where known) and both must have a visible dating card.
create or replace function horsegpt.meet_allowed(p_other uuid, p_kind text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and p_other <> (select auth.uid())
    and horsegpt.account_active(p_other) and not horsegpt.blocked_either(p_other)
    and exists (select 1 from horsegpt.meet_cards c where c.user_id = p_other and c.kind = p_kind and c.visible)
    and (p_kind = 'buddy' or (
          not horsegpt.is_minor_account((select auth.uid())) and not horsegpt.is_minor_account(p_other)
          and exists (select 1 from horsegpt.meet_cards m where m.user_id = (select auth.uid()) and m.kind = 'dating'
                      and m.visible and m.adult_confirmed_at is not null)));
$$;

create or replace function horsegpt.meet_browse(p_kind text, p_state text default null, p_discipline text default null,
  p_looking text default null)
returns table (user_id uuid, name text, headline text, about text, disciplines text[], city text, state text,
               looking_for text[], i_waved boolean, waved_me boolean)
language sql stable security definer set search_path = '' as $$
  select c.user_id, horsegpt.community_name(c.user_id), c.headline, c.about, c.disciplines, c.city, c.state, c.looking_for,
         exists (select 1 from horsegpt.meet_waves w where w.from_id = (select auth.uid()) and w.to_id = c.user_id and w.kind = p_kind),
         exists (select 1 from horsegpt.meet_waves w where w.from_id = c.user_id and w.to_id = (select auth.uid()) and w.kind = p_kind)
  from horsegpt.meet_cards c
  where c.kind = p_kind and c.visible and horsegpt.meet_allowed(c.user_id, p_kind)
    and (p_state is null or c.state = p_state)
    and (p_discipline is null or exists (select 1 from unnest(c.disciplines) d where lower(d) = lower(p_discipline)))
    and (p_looking is null or p_looking = any (c.looking_for))
  order by (c.state is not distinct from (select m.state from horsegpt.meet_cards m
                                            where m.user_id = (select auth.uid()) and m.kind = p_kind)) desc,
           c.updated_at desc
  limit 200;
$$;

create or replace function horsegpt.meet_wave(p_to uuid, p_kind text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_mutual boolean;
begin
  if p_kind not in ('buddy', 'dating') then raise exception 'HG_BAD_KIND' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.meet_cards m where m.user_id = v_me and m.kind = p_kind and m.visible) then
    raise exception 'HG_NO_CARD: make your card first' using errcode = '22023';
  end if;
  if not horsegpt.meet_allowed(p_to, p_kind) then raise exception 'HG_NOT_FOUND: no such card' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.meet_waves w where w.from_id = v_me and w.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_LIMIT: 50 waves a day' using errcode = '54000';
  end if;
  insert into horsegpt.meet_waves (to_id, kind) values (p_to, p_kind) on conflict do nothing;
  v_mutual := exists (select 1 from horsegpt.meet_waves w where w.from_id = p_to and w.to_id = v_me and w.kind = p_kind);
  perform horsegpt.notify(p_to, 'follows', case when v_mutual then 'meet_match' else 'meet_wave' end,
    case when v_mutual then 'You and ' || horsegpt.community_name(v_me) || ' both waved. Say hello!'
         else horsegpt.community_name(v_me) || ' waved at you' end,
    null, '/community/meet?tab=' || case when v_mutual then 'connections' else 'waves' end
          || case when p_kind = 'dating' then '&mode=dating' else '' end,
    v_me, 'meet', null);
  return v_mutual;
end $$;

create or replace function horsegpt.meet_unwave(p_to uuid, p_kind text)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt.meet_waves w where w.from_id = (select auth.uid()) and w.to_id = p_to and w.kind = p_kind;
$$;

-- Waves at me that I haven't answered (still visible under the rules).
create or replace function horsegpt.meet_inbox(p_kind text)
returns table (user_id uuid, name text, headline text, city text, state text, waved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select w.from_id, horsegpt.community_name(w.from_id), c.headline, c.city, c.state, w.created_at
  from horsegpt.meet_waves w join horsegpt.meet_cards c on c.user_id = w.from_id and c.kind = w.kind
  where w.to_id = (select auth.uid()) and w.kind = p_kind and horsegpt.meet_allowed(w.from_id, p_kind)
    and not exists (select 1 from horsegpt.meet_waves b where b.from_id = (select auth.uid()) and b.to_id = w.from_id and b.kind = p_kind)
  order by w.created_at desc;
$$;

-- Both waved: connected. These people can be messaged.
create or replace function horsegpt.meet_connections(p_kind text)
returns table (user_id uuid, name text, headline text, city text, state text, matched_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.to_id, horsegpt.community_name(a.to_id), c.headline, c.city, c.state, greatest(a.created_at, b.created_at)
  from horsegpt.meet_waves a
  join horsegpt.meet_waves b on b.from_id = a.to_id and b.to_id = a.from_id and b.kind = a.kind
  join horsegpt.meet_cards c on c.user_id = a.to_id and c.kind = a.kind
  where a.from_id = (select auth.uid()) and a.kind = p_kind and horsegpt.meet_allowed(a.to_id, p_kind)
  order by 6 desc;
$$;

-- ===========================================================================
-- 5. FAN JUDGING AND FANTASY STABLE (just for fun: no money, no prizes)
-- ===========================================================================
-- Runs are entries. Riders show as their page name (initials for under-18s), else initials of the typed name.
create table horsegpt.community_fan_scores (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  entry_id uuid not null references horsegpt.entries (id) on delete cascade,
  score numeric(6,2) not null check (score between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, entry_id)
);
create index community_fan_scores_class_idx on horsegpt.community_fan_scores (class_id);
create index community_fan_scores_entry_idx on horsegpt.community_fan_scores (entry_id);
create trigger community_fan_scores_touch before update on horsegpt.community_fan_scores for each row execute function horsegpt.touch_updated_at();

create table horsegpt.fantasy_teams (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  picks uuid[] not null check (cardinality(picks) between 1 and 5),
  cost int not null check (cost between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create index fantasy_teams_event_idx on horsegpt.fantasy_teams (event_id);

alter table horsegpt.community_fan_scores enable row level security;    alter table horsegpt.community_fan_scores force row level security;
alter table horsegpt.fantasy_teams enable row level security; alter table horsegpt.fantasy_teams force row level security;

-- Is this a run of this class, in an event I can see, with no official result yet (so scores can't be copied)?
create or replace function horsegpt.fan_entry_ok(p_class uuid, p_entry uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.entries e join horsegpt.classes c on c.id = e.class_id
    where e.id = p_entry and e.class_id = p_class and c.revoked_at is null and horsegpt.can_view_event(e.event_id)
      and e.status not in ('scratched', 'cancelled'))
    and not exists (select 1 from horsegpt.results r where r.entry_id = p_entry and r.status in ('official', 'corrected'));
$$;

create policy community_fan_scores_select on horsegpt.community_fan_scores for select to authenticated using (user_id = (select auth.uid()));
create policy community_fan_scores_insert on horsegpt.community_fan_scores for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.fan_entry_ok(class_id, entry_id));
create policy community_fan_scores_update on horsegpt.community_fan_scores for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.fan_entry_ok(class_id, entry_id));
create policy community_fan_scores_delete on horsegpt.community_fan_scores for delete to authenticated
  using (user_id = (select auth.uid()) and horsegpt.fan_entry_ok(class_id, entry_id));

-- Your own team; everyone's teams come through fantasy_board once the event has started.
create policy fantasy_teams_select on horsegpt.fantasy_teams for select to authenticated using (user_id = (select auth.uid()));
create policy fantasy_teams_delete on horsegpt.fantasy_teams for delete to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from horsegpt.events e where e.id = fantasy_teams.event_id and e.starts_on > current_date));

-- Events with games: published, visible, not cancelled, starting within the last 60 days or the next 120.
create or replace function horsegpt.community_events()
returns table (id uuid, name text, starts_on date, ends_on date, city text, state text, status text,
               classes int, runs int, results_in boolean, my_team boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.starts_on, e.ends_on, e.city, e.state, e.status,
         (select count(*) from horsegpt.classes c where c.event_id = e.id and c.revoked_at is null)::int,
         (select count(*) from horsegpt.entries n where n.event_id = e.id and n.status not in ('scratched', 'cancelled'))::int,
         exists (select 1 from horsegpt.results r where r.event_id = e.id and r.status in ('official', 'corrected')),
         exists (select 1 from horsegpt.fantasy_teams t where t.event_id = e.id and t.user_id = (select auth.uid()))
  from horsegpt.events e
  where horsegpt.is_member() and horsegpt.can_view_event(e.id) and e.status <> 'cancelled'
    and e.starts_on between current_date - 60 and current_date + 120
  order by abs(e.starts_on - current_date), e.starts_on
  limit 100;
$$;

create or replace function horsegpt.fan_judge_classes(p_event uuid)
returns table (id uuid, name text, discipline text, runs int, scored int, results_in boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.discipline,
         (select count(*) from horsegpt.entries n where n.class_id = c.id and n.status not in ('scratched', 'cancelled'))::int,
         (select count(*) from horsegpt.community_fan_scores s where s.class_id = c.id and s.user_id = (select auth.uid()))::int,
         exists (select 1 from horsegpt.results r where r.class_id = c.id and r.status in ('official', 'corrected'))
  from horsegpt.classes c
  where c.event_id = p_event and c.revoked_at is null and horsegpt.can_view_event(p_event)
  order by c.sort, c.name;
$$;

-- Runs of one class in draw order, my score, and (once posted) the official score and place and the crowd's average.
create or replace function horsegpt.fan_judge_runs(p_class uuid)
returns table (entry_id uuid, draw int, horse_name text, rider text, my_score numeric, official_score numeric,
               official_place int, official_time text, no_time_code text, crowd_avg numeric, crowd_n int)
language sql stable security definer set search_path = '' as $$
  with cls as (
    select c.id, c.event_id from horsegpt.classes c
    where c.id = p_class and c.revoked_at is null and horsegpt.can_view_event(c.event_id)
  ), off as (
    select distinct on (r.entry_id) r.entry_id, r.score, r.place, r.time_text, r.no_time_code
    from horsegpt.results r, cls
    where r.class_id = cls.id and r.entry_id is not null and r.status in ('official', 'corrected')
      and horsegpt.result_public_ok(r.id, r.event_id, r.class_id, r.data_source_id, r.rider_profile_id, r.rider_opt_in,
                                    r.rider_name, r.horse_name, r.animal_id, r.registry_horse_id)
    order by r.entry_id, r.go_round desc, r.updated_at desc
  )
  select e.id, e.draw_position, e.horse_name,
         coalesce(p.name, nullif(btrim(regexp_replace(coalesce(e.rider_name, ''), '(\S)\S*\s*', '\1. ', 'g')), '')),
         (select s.score from horsegpt.community_fan_scores s where s.entry_id = e.id and s.user_id = (select auth.uid())),
         off.score, off.place, off.time_text, off.no_time_code,
         case when off.entry_id is not null then (select round(avg(s.score), 2) from horsegpt.community_fan_scores s where s.entry_id = e.id) end,
         case when off.entry_id is not null then (select count(*) from horsegpt.community_fan_scores s where s.entry_id = e.id)::int end
  from cls join horsegpt.entries e on e.class_id = cls.id
  left join horsegpt.profiles p on p.id = e.rider_profile_id
  left join off on off.entry_id = e.id
  where e.status not in ('scratched', 'cancelled') and horsegpt.is_member()
  order by e.draw_position nulls last, e.created_at;
$$;

-- Fantasy cost for a horse-and-rider from recent form (top-3 finishes in the 365 days before the event).
-- Same rule as costFromForm in web/lib/fantasy.ts: 10 + 5 per top-3 finish, at most 40.
create or replace function horsegpt.fantasy_cost(p_top3 int)
returns int language sql immutable set search_path = '' as $$
  select 10 + 5 * least(greatest(coalesce(p_top3, 0), 0), 6);
$$;

create or replace function horsegpt.fantasy_entries(p_event uuid)
returns table (entry_id uuid, class_name text, horse_name text, rider text, top3 int, cost int, picked boolean)
language sql stable security definer set search_path = '' as $$
  with ev as (select e.id, e.starts_on from horsegpt.events e where e.id = p_event and horsegpt.can_view_event(e.id)),
  form as (
    select n.id, (select count(*) from horsegpt.results r join horsegpt.events re on re.id = r.event_id
                  where r.status in ('official', 'corrected') and r.place between 1 and 3
                    and re.starts_on < ev.starts_on and re.starts_on >= ev.starts_on - 365
                    and ((n.animal_id is not null and r.animal_id = n.animal_id)
                         or (n.registry_horse_id is not null and r.registry_horse_id = n.registry_horse_id)
                         or (n.horse_name is not null and lower(r.horse_name) = lower(n.horse_name))))::int as top3
    from horsegpt.entries n, ev where n.event_id = ev.id
  )
  select n.id, c.name, n.horse_name,
         coalesce(p.name, nullif(btrim(regexp_replace(coalesce(n.rider_name, ''), '(\S)\S*\s*', '\1. ', 'g')), '')),
         f.top3, horsegpt.fantasy_cost(f.top3),
         exists (select 1 from horsegpt.fantasy_teams t where t.user_id = (select auth.uid()) and t.event_id = p_event
                 and n.id = any (t.picks))
  from ev join horsegpt.entries n on n.event_id = ev.id
  join horsegpt.classes c on c.id = n.class_id and c.revoked_at is null
  join form f on f.id = n.id
  left join horsegpt.profiles p on p.id = n.rider_profile_id
  where n.status not in ('scratched', 'cancelled') and horsegpt.is_member()
  order by c.sort, c.name, n.draw_position nulls last, n.horse_name;
$$;

-- Save my picks: at most 5, total cost at most 100, entries of this event, before it starts.
create or replace function horsegpt.fantasy_save(p_event uuid, p_picks uuid[])
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_start date; v_n int; v_cost int; v_ok int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select e.starts_on into v_start from horsegpt.events e where e.id = p_event and horsegpt.can_view_event(e.id);
  if not found then raise exception 'HG_NOT_FOUND: no such event' using errcode = '22023'; end if;
  if v_start <= current_date then raise exception 'HG_LOCKED: picks closed when the event started' using errcode = '22023'; end if;
  select count(distinct x) into v_n from unnest(coalesce(p_picks, '{}')) x;
  if v_n <> cardinality(coalesce(p_picks, '{}')) then raise exception 'HG_DUPLICATE: each pick once' using errcode = '22023'; end if;
  if v_n < 1 or v_n > 5 then raise exception 'HG_PICKS: pick 1 to 5' using errcode = '22023'; end if;
  select count(*), coalesce(sum(f.cost), 0) into v_ok, v_cost
  from horsegpt.fantasy_entries(p_event) f where f.entry_id = any (p_picks);
  if v_ok <> v_n then raise exception 'HG_NOT_FOUND: a pick is not in this event' using errcode = '22023'; end if;
  if v_cost > 100 then raise exception 'HG_BUDGET: over the 100-point budget' using errcode = '22023'; end if;
  insert into horsegpt.fantasy_teams (event_id, picks, cost) values (p_event, p_picks, v_cost)
  on conflict (user_id, event_id) do update set picks = excluded.picks, cost = excluded.cost, updated_at = now();
  return v_cost;
end $$;

-- Teams for the leaderboard: everyone's once the event has started; before that, only mine.
create or replace function horsegpt.fantasy_board(p_event uuid)
returns table (user_id uuid, name text, picks uuid[], mine boolean)
language sql stable security definer set search_path = '' as $$
  select t.user_id, horsegpt.community_name(t.user_id), t.picks, t.user_id = (select auth.uid())
  from horsegpt.fantasy_teams t join horsegpt.events e on e.id = t.event_id
  where t.event_id = p_event and horsegpt.can_view_event(p_event) and horsegpt.is_member()
    and (t.user_id = (select auth.uid()) or (e.starts_on <= current_date and not horsegpt.blocked_either(t.user_id)))
  limit 1000;
$$;

-- Official results of the event's runs (place, no-time code, go-round) that members may see. Points: lib/fantasy.ts.
create or replace function horsegpt.fantasy_results(p_event uuid)
returns table (entry_id uuid, go_round int, place int, no_time_code text)
language sql stable security definer set search_path = '' as $$
  select r.entry_id, r.go_round, r.place, r.no_time_code
  from horsegpt.results r
  where r.event_id = p_event and r.entry_id is not null and r.status in ('official', 'corrected')
    and horsegpt.can_view_event(p_event)
    and horsegpt.result_public_ok(r.id, r.event_id, r.class_id, r.data_source_id, r.rider_profile_id, r.rider_opt_in,
                                  r.rider_name, r.horse_name, r.animal_id, r.registry_horse_id);
$$;

-- ===========================================================================
-- GRANTS: anon gets nothing; row rules still decide rows.
-- ===========================================================================
revoke all on horsegpt.fundraisers, horsegpt.fundraiser_donations, horsegpt.jobs, horsegpt.job_saves,
  horsegpt.job_applications, horsegpt.rehoming_listings, horsegpt.rehoming_enquiries, horsegpt.meet_cards,
  horsegpt.meet_waves, horsegpt.community_fan_scores, horsegpt.fantasy_teams from anon, public;

grant select, insert, update, delete on horsegpt.fundraisers, horsegpt.jobs, horsegpt.rehoming_listings,
  horsegpt.meet_cards, horsegpt.community_fan_scores to authenticated;
grant select on horsegpt.fundraiser_donations to authenticated;
grant select, insert, delete on horsegpt.job_saves to authenticated;
grant select, delete on horsegpt.job_applications, horsegpt.rehoming_enquiries, horsegpt.meet_waves,
  horsegpt.fantasy_teams to authenticated;
grant all on horsegpt.fundraisers, horsegpt.fundraiser_donations, horsegpt.jobs, horsegpt.job_saves,
  horsegpt.job_applications, horsegpt.rehoming_listings, horsegpt.rehoming_enquiries, horsegpt.meet_cards,
  horsegpt.meet_waves, horsegpt.community_fan_scores, horsegpt.fantasy_teams to service_role;

revoke all on function horsegpt.community_name(uuid), horsegpt.fundraiser_progress(uuid[]),
  horsegpt.fundraiser_donors(uuid), horsegpt.donation_start(uuid, int, boolean, text),
  horsegpt.donation_set_session(uuid, text), horsegpt.donation_confirm(uuid, text), horsegpt.job_apply(uuid, text),
  horsegpt.job_applicants(uuid), horsegpt.rehoming_enquire(uuid, text), horsegpt.rehoming_enquiries_for(uuid),
  horsegpt.meet_allowed(uuid, text), horsegpt.meet_browse(text, text, text, text), horsegpt.meet_wave(uuid, text),
  horsegpt.meet_unwave(uuid, text), horsegpt.meet_inbox(text), horsegpt.meet_connections(text),
  horsegpt.fan_entry_ok(uuid, uuid), horsegpt.community_events(), horsegpt.fan_judge_classes(uuid),
  horsegpt.fan_judge_runs(uuid), horsegpt.fantasy_cost(int), horsegpt.fantasy_entries(uuid),
  horsegpt.fantasy_save(uuid, uuid[]), horsegpt.fantasy_board(uuid), horsegpt.fantasy_results(uuid)
  from public, anon;

grant execute on function horsegpt.community_name(uuid), horsegpt.fundraiser_progress(uuid[]),
  horsegpt.fundraiser_donors(uuid), horsegpt.donation_start(uuid, int, boolean, text),
  horsegpt.donation_set_session(uuid, text), horsegpt.donation_confirm(uuid, text), horsegpt.job_apply(uuid, text),
  horsegpt.job_applicants(uuid), horsegpt.rehoming_enquire(uuid, text), horsegpt.rehoming_enquiries_for(uuid),
  horsegpt.meet_allowed(uuid, text), horsegpt.meet_browse(text, text, text, text), horsegpt.meet_wave(uuid, text),
  horsegpt.meet_unwave(uuid, text), horsegpt.meet_inbox(text), horsegpt.meet_connections(text),
  horsegpt.fan_entry_ok(uuid, uuid), horsegpt.community_events(), horsegpt.fan_judge_classes(uuid),
  horsegpt.fan_judge_runs(uuid), horsegpt.fantasy_cost(int), horsegpt.fantasy_entries(uuid),
  horsegpt.fantasy_save(uuid, uuid[]), horsegpt.fantasy_board(uuid), horsegpt.fantasy_results(uuid)
  to authenticated, service_role;
