-- Community (group b), TRIMMED 2026-12-16 before going live: fundraisers and donations, rescue/adoption/rehoming.
-- The jobs board, meet horse people, fan judging and fantasy stable parts of the original file were NOT applied:
-- the live Wave 5 tables do those jobs (job_posts/job_contacts/job_reports, meet_profiles/meet_choices,
-- fan_scores, fantasy_picks). Original file kept at web/supabase/archive/20261216320000_horsegpt_community.ORIGINAL.sql.
--
-- Sits on top of the backend migrations (horsegpt.is_member, is_minor_account, display_name, blocked_either,
-- blocked_by_me, notify, profiles). Every table: row level security on and forced, rows by auth.uid(), nothing for anon.
--
-- Undo: web/supabase/undo/UNDO_20261216320000_horsegpt_community.sql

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

-- ===========================================================================
-- GRANTS: anon gets nothing; row rules still decide rows.
-- ===========================================================================
revoke all on horsegpt.fundraisers, horsegpt.fundraiser_donations, horsegpt.rehoming_listings,
  horsegpt.rehoming_enquiries from anon, public;

grant select, insert, update, delete on horsegpt.fundraisers, horsegpt.rehoming_listings to authenticated;
grant select on horsegpt.fundraiser_donations to authenticated;
grant select, delete on horsegpt.rehoming_enquiries to authenticated;
grant all on horsegpt.fundraisers, horsegpt.fundraiser_donations, horsegpt.rehoming_listings,
  horsegpt.rehoming_enquiries to service_role;

revoke all on function horsegpt.community_name(uuid), horsegpt.fundraiser_progress(uuid[]),
  horsegpt.fundraiser_donors(uuid), horsegpt.donation_start(uuid, int, boolean, text),
  horsegpt.donation_set_session(uuid, text), horsegpt.donation_confirm(uuid, text),
  horsegpt.rehoming_enquire(uuid, text), horsegpt.rehoming_enquiries_for(uuid)
  from public, anon;

grant execute on function horsegpt.community_name(uuid), horsegpt.fundraiser_progress(uuid[]),
  horsegpt.fundraiser_donors(uuid), horsegpt.donation_start(uuid, int, boolean, text),
  horsegpt.donation_set_session(uuid, text), horsegpt.donation_confirm(uuid, text),
  horsegpt.rehoming_enquire(uuid, text), horsegpt.rehoming_enquiries_for(uuid)
  to authenticated, service_role;
