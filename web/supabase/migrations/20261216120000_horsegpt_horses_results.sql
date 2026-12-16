-- ===========================================================================
-- HorseGPT: Horses and pedigree + Results, events and entries (2026-12-16)
-- Target: Supabase project "HorseGPT APP", schemas horsegpt and horsegpt_lockbox only.
-- Never touches public, fleet_ops, mail, or the registry project (yalls-backend).
--
-- WHAT THIS ADDS (plain English)
--   Horses
--   * More facts on each horse: markings, where it lives, its jobs (broodmare, competing...), for sale
--     or lease, "unnamed" foals, foaling date, and a third visibility choice "my barn team".
--   * Links from a HorseGPT horse to one or more registry horse ids (the registry stays read-only
--     and is never copied).
--   * People tied to a horse (owner, co-owner, rider, trainer, breeder, lessee, stallion manager...)
--     with dates, a source, and what each may do (view, edit, manage). Ties are asked and accepted.
--   * Selling and claiming: the owner offers the horse to a buyer (or gives a one-time code); a buyer
--     can claim with proof. The seller keeps a dated "owned until" tie.
--   * Horse photos (in the existing private "photos" bucket), microchip / tattoo / registration
--     numbers (kept in the lockbox; microchips never shown to other members), sire and dam entered
--     by members for horses the registry lacks, pedigree notes, change history, fix and merge
--     suggestions reviewed by a person, stallion details, breeding and foaling records, planned
--     crosses, bloodline watches, incentive / futurity enrollments and deadlines, sale results and
--     private catalog notes, share links for pedigree and results pages.
--   Events and results
--   * Events (shows, rodeos, races, jackpots, clinics), staff, classes, D lines and payouts, extras
--     (stall, RV, sidepot), schedule, live arena updates, sponsors, volunteer shifts, RSVPs, sanction
--     paperwork, an office cash ledger, producer applications.
--   * Entries (member + horse + class) with status, draw, ride times, check-in and scratch,
--     team roping roles; stall / RV bookings; show-day plans.
--   * Producer results uploads (staged rows, saved column maps, a one-time rights link, preview,
--     payout check, publish, corrections, revoke) and the published results with payee rows,
--     source tags, Unofficial / Official / Corrected status. Data sources each have a release gate
--     and a kill switch; a suppression list hides names everywhere.
--   * Season standings as posted, member-added runs ("Added by rider", private by default) with a
--     verification status, "this is me" rider claims, follows / watches, leaderboards and records
--     as SQL functions.
--   Youth: a rider is a rider profile. Results of a rider profile show only as that profile's
--   own privacy allows (private or hidden = only its owner, i.e. the parent for a child's page).
--   Entries and runs for a rider profile can only be made by that profile's owner (parent-managed).
--   Nothing is readable by signed-out visitors. Public pages are built by the server through
--   service-role-only functions (public_event_page, public_horse_results, share_link_resolve).
--
-- CHANGES TO EXISTING OBJECTS (called out)
--   * horsegpt.animals: new columns; visibility now allows 'team'; select and update policies replaced
--     (barn team and allowed editors); new triggers (owner tie, guard, history).
--   * horsegpt.knowledge_sources: new columns organization, edition, in_force_from, in_force_to.
--   * New private storage bucket "result-files" (folder per member) for results files and proofs.
--   * pg_cron job "horsegpt-publish-due" every 10 minutes (only if pg_cron is installed).
--
-- UNDO (run as the database owner, in this order)
--   do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then
--     perform cron.unschedule('horsegpt-publish-due'); end if; exception when others then null; end $$;
--   drop policy if exists horsegpt_result_files_insert on storage.objects;
--   drop policy if exists horsegpt_result_files_update on storage.objects;
--   drop policy if exists horsegpt_result_files_delete on storage.objects;
--   drop policy if exists horsegpt_result_files_select on storage.objects;
--   delete from storage.objects where bucket_id = 'result-files';
--   delete from storage.buckets where id = 'result-files';
--   drop policy animals_select on horsegpt.animals;
--   drop policy animals_update on horsegpt.animals;
--   create policy animals_select on horsegpt.animals for select to authenticated
--     using (owner_id = (select auth.uid()) or (visibility = 'members' and horsegpt.is_member()
--            and ((hidden_at is null and not horsegpt.blocked_by_me(owner_id)) or horsegpt.is_admin())));
--   create policy animals_update on horsegpt.animals for update to authenticated
--     using (owner_id = (select auth.uid()))
--     with check (owner_id = (select auth.uid()) and (farm_id is null or exists (select 1 from horsegpt.profiles p
--       where p.id = farm_id and p.owner_id = (select auth.uid()) and p.kind in ('farm', 'business'))));
--   drop trigger if exists animals_owner_tie on horsegpt.animals;
--   drop trigger if exists animals_guard_owner on horsegpt.animals;
--   drop trigger if exists animals_history on horsegpt.animals;
--   drop table if exists horsegpt_lockbox.animal_identifiers, horsegpt_lockbox.transfer_codes,
--     horsegpt_lockbox.upload_rights_tokens cascade;
--   drop table if exists horsegpt.show_day_plans, horsegpt.watches, horsegpt.rider_claims, horsegpt.app_runs,
--     horsegpt.standings, horsegpt.result_payouts, horsegpt.results, horsegpt.result_upload_rows,
--     horsegpt.result_uploads, horsegpt.result_column_maps, horsegpt.producer_applications, horsegpt.office_ledger,
--     horsegpt.event_sanctions, horsegpt.event_rsvps, horsegpt.volunteer_shifts, horsegpt.event_sponsors,
--     horsegpt.event_updates, horsegpt.event_schedule, horsegpt.stall_bookings, horsegpt.entry_extras,
--     horsegpt.program_enrollments, horsegpt.entries, horsegpt.event_extras, horsegpt.class_divisions, horsegpt.classes,
--     horsegpt.event_staff, horsegpt.events, horsegpt.suppressions, horsegpt.share_links, horsegpt.sale_notes,
--     horsegpt.sale_results, horsegpt.data_sources, horsegpt.program_deadlines, horsegpt.programs,
--     horsegpt.bloodline_watches, horsegpt.planned_crosses, horsegpt.breedings, horsegpt.stallion_details,
--     horsegpt.data_fixes, horsegpt.horse_revisions, horsegpt.pedigree_notes, horsegpt.animal_parentage,
--     horsegpt.animal_photos, horsegpt.animal_transfers, horsegpt.animal_ties, horsegpt.horse_links cascade;
--   drop function if exists horsegpt._animal_do_transfer(uuid,uuid,date,text);
--   drop function if exists horsegpt._publish_upload(uuid,uuid,boolean);
--   drop function if exists horsegpt.admin_decide_claim(uuid,boolean,text);
--   drop function if exists horsegpt.admin_decide_producer(uuid,boolean,text);
--   drop function if exists horsegpt.admin_decide_rider_claim(uuid,boolean,text);
--   drop function if exists horsegpt.admin_hide_event(uuid,boolean);
--   drop function if exists horsegpt.admin_review_fix(uuid,text,text);
--   drop function if exists horsegpt.admin_set_source(uuid,uuid,uuid);
--   drop function if exists horsegpt.ai_results_search(text,text,integer);
--   drop function if exists horsegpt.animal_claim(uuid,text,uuid,text);
--   drop function if exists horsegpt.animal_claim_with_code(text);
--   drop function if exists horsegpt.animal_find_by_number(text);
--   drop function if exists horsegpt.animal_identifier_add(uuid,text,text,text);
--   drop function if exists horsegpt.animal_identifier_remove(uuid);
--   drop function if exists horsegpt.animal_identifiers(uuid);
--   drop function if exists horsegpt.animal_name_check(text);
--   drop function if exists horsegpt.animal_search(text,integer);
--   drop function if exists horsegpt.animal_tie_level(uuid);
--   drop function if exists horsegpt.animal_transfer_cancel(uuid);
--   drop function if exists horsegpt.animal_transfer_offer(uuid,uuid,date,text);
--   drop function if exists horsegpt.animal_transfer_respond(uuid,boolean,text);
--   drop function if exists horsegpt.animals_add_owner_tie();
--   drop function if exists horsegpt.animals_log_history();
--   drop function if exists horsegpt.app_run_request_verify(uuid);
--   drop function if exists horsegpt.app_run_verify(uuid,boolean);
--   drop function if exists horsegpt.bloodline_watchers(text[],text[],text);
--   drop function if exists horsegpt.can_edit_animal(uuid);
--   drop function if exists horsegpt.can_enter_animal(uuid);
--   drop function if exists horsegpt.can_manage_animal(uuid);
--   drop function if exists horsegpt.can_run_event(uuid);
--   drop function if exists horsegpt.can_staff_event(uuid);
--   drop function if exists horsegpt.can_view_animal(uuid);
--   drop function if exists horsegpt.can_view_event(uuid);
--   drop function if exists horsegpt.can_view_profile(uuid);
--   drop function if exists horsegpt.class_finalize(uuid,boolean);
--   drop function if exists horsegpt.class_purse(uuid);
--   drop function if exists horsegpt.class_results(uuid);
--   drop function if exists horsegpt.competition_record(uuid,uuid);
--   drop function if exists horsegpt.confirm_upload_rights(text,text);
--   drop function if exists horsegpt.d_cutoffs(numeric,integer,numeric);
--   drop function if exists horsegpt.earnings_by_registry_ids(text[]);
--   drop function if exists horsegpt.earnings_summary(uuid,uuid);
--   drop function if exists horsegpt.event_draw_list(uuid);
--   drop function if exists horsegpt.event_search(text,date,date,text,numeric,numeric,numeric,text,integer);
--   drop function if exists horsegpt.event_set_arena_status(uuid,text,text,uuid);
--   drop function if exists horsegpt.guard_animal_owner_fields();
--   drop function if exists horsegpt.guard_data_fixes();
--   drop function if exists horsegpt.guard_entries();
--   drop function if exists horsegpt.guard_entry_extras();
--   drop function if exists horsegpt.guard_events();
--   drop function if exists horsegpt.guard_stall_bookings();
--   drop function if exists horsegpt.has_animal_tie(uuid,text[]);
--   drop function if exists horsegpt.horse_add_from_registry(text,text,text,text,text,text,integer,text);
--   drop function if exists horsegpt.horse_links_sync();
--   drop function if exists horsegpt.is_event_scorer(uuid);
--   drop function if exists horsegpt.is_producer();
--   drop function if exists horsegpt.is_suppressed(text,text);
--   drop function if exists horsegpt.leaderboard(text,text,text,integer,integer);
--   drop function if exists horsegpt.live_class_board(uuid);
--   drop function if exists horsegpt.money_lines(uuid,uuid,integer);
--   drop function if exists horsegpt.my_entries();
--   drop function if exists horsegpt.my_event_dates(date,date);
--   drop function if exists horsegpt.my_event_total(uuid);
--   drop function if exists horsegpt.my_horse_groups();
--   drop function if exists horsegpt.my_horses();
--   drop function if exists horsegpt.my_program_deadlines(integer);
--   drop function if exists horsegpt.office_save_run(uuid,numeric,text,text,numeric,numeric,uuid,text);
--   drop function if exists horsegpt.owns_profile(uuid);
--   drop function if exists horsegpt.payout_calc(integer,bigint,bigint,bigint,numeric);
--   drop function if exists horsegpt.payout_rule_ok_nbha(numeric,numeric,bigint);
--   drop function if exists horsegpt.personal_bests(uuid,uuid);
--   drop function if exists horsegpt.producer_draw_class(uuid,integer,integer,integer,integer);
--   drop function if exists horsegpt.producer_event_report(uuid);
--   drop function if exists horsegpt.producer_season_report(integer);
--   drop function if exists horsegpt.profile_horses(uuid,text[]);
--   drop function if exists horsegpt.public_event_page(text);
--   drop function if exists horsegpt.public_horse_results(uuid);
--   drop function if exists horsegpt.publish_due_uploads();
--   drop function if exists horsegpt.publish_upload(uuid,boolean);
--   drop function if exists horsegpt.registry_link_lookup(text[]);
--   drop function if exists horsegpt.result_correct(uuid,jsonb);
--   drop function if exists horsegpt.result_opt_in(uuid,boolean);
--   drop function if exists horsegpt.result_public_ok(uuid,uuid,uuid,uuid,uuid,boolean,text,text,uuid,text);
--   drop function if exists horsegpt.result_web_ok(uuid);
--   drop function if exists horsegpt.results_alert_targets(uuid);
--   drop function if exists horsegpt.revoke_results(uuid,uuid,text);
--   drop function if exists horsegpt.rider_visible(uuid);
--   drop function if exists horsegpt.share_link_create(text,text,integer);
--   drop function if exists horsegpt.share_link_resolve(text);
--   drop function if exists horsegpt.share_link_revoke(uuid);
--   drop function if exists horsegpt.show_day_steps(timestamp with time zone,integer,integer,integer,numeric);
--   drop function if exists horsegpt.stallion_search(text,text,text,bigint,integer);
--   drop function if exists horsegpt.tie_add(uuid,text,uuid,uuid,text,date,text,text,text);
--   drop function if exists horsegpt.tie_end(uuid,date);
--   drop function if exists horsegpt.tie_respond(uuid,boolean);
--   drop function if exists horsegpt.tie_set_permission(uuid,text);
--   drop function if exists horsegpt.upload_payout_check(uuid);
--   drop function if exists horsegpt.upload_ready(uuid,boolean);
--   drop function if exists horsegpt.upload_rights_link(uuid);
--   drop function if exists horsegpt.volunteer_drop(uuid);
--   drop function if exists horsegpt.volunteer_take(uuid);
--   drop function if exists horsegpt.watchers_for(text,text,text);
--   update horsegpt.animals set visibility = 'private' where visibility = 'team';
--   alter table horsegpt.animals drop constraint animals_visibility_check;
--   alter table horsegpt.animals add constraint animals_visibility_check check (visibility in ('members', 'private'));
--   alter table horsegpt.animals drop column markings, drop column lives_at_profile_id, drop column lives_at_text,
--     drop column jobs, drop column sale_status, drop column unnamed, drop column foaled_on;
--   alter table horsegpt.knowledge_sources drop column organization, drop column edition,
--     drop column in_force_from, drop column in_force_to;
-- ===========================================================================

-- ===========================================================================
-- 0. CHANGES TO EXISTING TABLES
-- ===========================================================================
-- animals.name is the registered name; animals.barn_name is the call name (both kept, HRS-01).
alter table horsegpt.animals
  add column markings text check (markings is null or char_length(markings) <= 500),
  add column lives_at_profile_id uuid references horsegpt.profiles (id) on delete set null,
  add column lives_at_text text check (lives_at_text is null or char_length(lives_at_text) <= 120),
  add column jobs text[] not null default '{}' check (jobs <@ array['broodmare','stallion','in_training','competing',
    'young','retired','for_sale','lesson','ranch','pleasure','other']::text[]),
  add column sale_status text not null default 'not_for_sale'
    check (sale_status in ('not_for_sale', 'for_sale', 'for_lease', 'sold', 'leased')),
  add column unnamed boolean not null default false,
  add column foaled_on date;
create index animals_lives_at_idx on horsegpt.animals (lives_at_profile_id);
create index animals_sale_idx on horsegpt.animals (sale_status) where sale_status in ('for_sale', 'for_lease');
alter table horsegpt.animals drop constraint animals_visibility_check;
alter table horsegpt.animals add constraint animals_visibility_check check (visibility in ('members', 'team', 'private'));

-- Rulebooks by edition with dates in force (RES-73).
alter table horsegpt.knowledge_sources
  add column organization text check (organization is null or char_length(organization) <= 120),
  add column edition text check (edition is null or char_length(edition) <= 60),
  add column in_force_from date,
  add column in_force_to date;

-- ===========================================================================
-- 1. HORSES AND PEDIGREE: tables
-- ===========================================================================

-- Registry links (HRS-06, HRS-48, HRS-49): a HorseGPT horse points at one or more registry ids.
-- One registry horse belongs to at most one HorseGPT horse page.
create table horsegpt.horse_links (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  registry_horse_id text not null check (char_length(btrim(registry_horse_id)) between 1 and 80),
  is_primary boolean not null default false,
  matched_by text not null default 'user' check (matched_by in ('registration_no', 'name_year_parents', 'user', 'admin', 'upload')),
  confirmed_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (registry_horse_id)
);
create index horse_links_animal_idx on horsegpt.horse_links (animal_id);
create index horse_links_created_by_idx on horsegpt.horse_links (created_by);
create index horse_links_confirmed_by_idx on horsegpt.horse_links (confirmed_by);
create unique index horse_links_one_primary on horsegpt.horse_links (animal_id) where is_primary;

-- People and pages tied to a horse (HRS-21, HRS-41, HRS-27). A name alone ties nothing: a tie needs a
-- member (party_user_id) or a page (party_profile_id).
create table horsegpt.animal_ties (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  party_user_id uuid references auth.users (id) on delete cascade,
  party_profile_id uuid references horsegpt.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'co_owner', 'breeder', 'rider', 'trainer', 'lessee', 'lessor', 'nominator',
    'stallion_manager', 'standing_location', 'lives_at', 'media_manager', 'barn_manager', 'agent', 'other')),
  permission text not null default 'view' check (permission in ('view', 'edit', 'manage')),
  status text not null default 'pending' check (status in ('pending', 'active', 'declined', 'ended')),
  start_date date,
  end_date date,
  source text not null default 'user' check (source in ('user', 'registry', 'upload', 'admin', 'transfer')),
  source_ref text check (source_ref is null or char_length(source_ref) <= 200),
  visibility text not null default 'members' check (visibility in ('members', 'private')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint animal_ties_one_party check (num_nonnulls(party_user_id, party_profile_id) = 1),
  constraint animal_ties_dates check (end_date is null or start_date is null or end_date >= start_date)
);
create index animal_ties_animal_idx on horsegpt.animal_ties (animal_id, role);
create index animal_ties_user_idx on horsegpt.animal_ties (party_user_id);
create index animal_ties_profile_idx on horsegpt.animal_ties (party_profile_id);
create index animal_ties_created_by_idx on horsegpt.animal_ties (created_by);

-- Ownership transfers and claims (HRS-22, HRS-23). Append-only; status moves only through functions.
create table horsegpt.animal_transfers (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  kind text not null check (kind in ('offer', 'claim')),
  from_user uuid references auth.users (id) on delete set null,
  to_user uuid references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'approved', 'rejected')),
  proof_path text check (proof_path is null or char_length(proof_path) <= 300),
  proof_upload_id uuid, -- loose link to the Uploads area's upload row (wired later)
  sale_date date,
  note text check (note is null or char_length(note) <= 1000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500)
);
create index animal_transfers_animal_idx on horsegpt.animal_transfers (animal_id);
create index animal_transfers_from_idx on horsegpt.animal_transfers (from_user);
create index animal_transfers_to_idx on horsegpt.animal_transfers (to_user);
create index animal_transfers_created_by_idx on horsegpt.animal_transfers (created_by);
create index animal_transfers_decided_by_idx on horsegpt.animal_transfers (decided_by);
create unique index animal_transfers_one_pending on horsegpt.animal_transfers (animal_id, kind, coalesce(to_user, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'pending';

-- One-time transfer codes (HRS-23 "or a code"): hash only, in the lockbox.
create table horsegpt_lockbox.transfer_codes (
  transfer_id uuid primary key references horsegpt.animal_transfers (id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table horsegpt_lockbox.transfer_codes enable row level security;
alter table horsegpt_lockbox.transfer_codes force row level security;

-- Horse photos (HRS-01 photos, Media tab). Files live in the private "photos" bucket under the uploader's folder.
create table horsegpt.animal_photos (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  path text not null check (char_length(path) <= 300),
  caption text check (caption is null or char_length(caption) <= 300),
  is_cover boolean not null default false,
  taken_on date,
  uploaded_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint animal_photos_own_folder check (path like uploaded_by::text || '/%')
);
create index animal_photos_animal_idx on horsegpt.animal_photos (animal_id, created_at desc);
create index animal_photos_uploader_idx on horsegpt.animal_photos (uploaded_by);
create unique index animal_photos_one_cover on horsegpt.animal_photos (animal_id) where is_cover;

-- Microchip, tattoo, registration and other numbers (HRS-36). Lockbox: never read through the Data API.
create table horsegpt_lockbox.animal_identifiers (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  kind text not null check (kind in ('microchip', 'tattoo', 'registration', 'brand', 'passport', 'ueln', 'other')),
  registry text check (registry is null or char_length(registry) <= 40),
  value text not null check (char_length(btrim(value)) between 1 and 80),
  value_norm text generated always as (upper(regexp_replace(value, '[^A-Za-z0-9]', '', 'g'))) stored,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index animal_identifiers_uniq on horsegpt_lockbox.animal_identifiers (animal_id, kind, coalesce(registry, ''), value_norm);
create index animal_identifiers_lookup on horsegpt_lockbox.animal_identifiers (kind, value_norm);
alter table horsegpt_lockbox.animal_identifiers enable row level security;
alter table horsegpt_lockbox.animal_identifiers force row level security;

-- Sire and dam typed by members when the registry lacks them (HRS-09 gap filling, HRS-07 'Know this? Add it').
create table horsegpt.animal_parentage (
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  side text not null check (side in ('sire', 'dam')),
  parent_animal_id uuid references horsegpt.animals (id) on delete set null,
  parent_registry_id text check (parent_registry_id is null or char_length(parent_registry_id) <= 80),
  parent_name text check (parent_name is null or char_length(btrim(parent_name)) between 1 and 120),
  source text not null default 'user' check (source in ('user', 'registry', 'upload', 'web', 'admin')),
  source_ref text check (source_ref is null or char_length(source_ref) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (animal_id, side),
  constraint animal_parentage_something check (num_nonnulls(parent_animal_id, parent_registry_id, parent_name) >= 1),
  constraint animal_parentage_not_self check (parent_animal_id is null or parent_animal_id <> animal_id)
);
create index animal_parentage_parent_idx on horsegpt.animal_parentage (parent_animal_id);
create index animal_parentage_registry_idx on horsegpt.animal_parentage (parent_registry_id);
create index animal_parentage_created_by_idx on horsegpt.animal_parentage (created_by);

-- Pedigree notes on a HorseGPT horse or a registry horse.
create table horsegpt.pedigree_notes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  registry_horse_id text check (registry_horse_id is null or char_length(registry_horse_id) <= 80),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  visibility text not null default 'private' check (visibility in ('private', 'members')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pedigree_notes_target check (num_nonnulls(animal_id, registry_horse_id) = 1)
);
create index pedigree_notes_author_idx on horsegpt.pedigree_notes (author_id);
create index pedigree_notes_animal_idx on horsegpt.pedigree_notes (animal_id);
create index pedigree_notes_registry_idx on horsegpt.pedigree_notes (registry_horse_id);

-- Page history (HRS-34, HRS-33): every change to a horse's facts with who, when and source. Trigger-written.
create table horsegpt.horse_revisions (
  id bigint primary key generated always as identity,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  field text not null,
  old_value text,
  new_value text,
  source text not null default 'user' check (source in ('user', 'registry', 'upload', 'web', 'producer', 'admin', 'transfer')),
  source_ref text,
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default now()
);
create index horse_revisions_animal_idx on horsegpt.horse_revisions (animal_id, changed_at desc);
create index horse_revisions_by_idx on horsegpt.horse_revisions (changed_by);

-- Fix and merge suggestions, 'Same horse? Report a problem' (HRS-31, HRS-32, HRS-49, RES-14). A person reviews; never auto-merged.
create table horsegpt.data_fixes (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_kind text not null check (target_kind in ('animal', 'registry_horse', 'event', 'class', 'result', 'rider_profile', 'standing')),
  target_id text not null check (char_length(target_id) between 1 and 80),
  kind text not null check (kind in ('fix', 'same_horse', 'merge', 'wrong_pedigree', 'wrong_result', 'hide_name', 'other')),
  field text check (field is null or char_length(field) <= 60),
  suggested_value text check (suggested_value is null or char_length(suggested_value) <= 500),
  other_target_id text check (other_target_id is null or char_length(other_target_id) <= 80),
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected', 'done')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 500),
  created_at timestamptz not null default now()
);
create index data_fixes_reporter_idx on horsegpt.data_fixes (reporter, created_at desc);
create index data_fixes_target_idx on horsegpt.data_fixes (target_kind, target_id);
create index data_fixes_open_idx on horsegpt.data_fixes (created_at) where status = 'open';
create index data_fixes_reviewed_by_idx on horsegpt.data_fixes (reviewed_by);

-- Stallion page facts (HRS-24, HRS-25).
create table horsegpt.stallion_details (
  animal_id uuid primary key references horsegpt.animals (id) on delete cascade,
  fee_cents bigint check (fee_cents is null or fee_cents >= 0),
  fee_year int check (fee_year is null or fee_year between 1950 and 2100),
  fee_note text check (fee_note is null or char_length(fee_note) <= 300),
  standing_at_profile_id uuid references horsegpt.profiles (id) on delete set null,
  station_name text check (station_name is null or char_length(station_name) <= 120),
  booking_contact text check (booking_contact is null or char_length(booking_contact) <= 300),
  methods text[] not null default '{}' check (methods <@ array['live_cover', 'fresh_cooled', 'frozen', 'ai_on_farm', 'embryo_transfer', 'icsi']::text[]),
  season text check (season is null or char_length(season) <= 60),
  incentives text[] not null default '{}' check (cardinality(incentives) <= 30),
  accepting_bookings boolean not null default true,
  updated_at timestamptz not null default now()
);
create index stallion_details_standing_idx on horsegpt.stallion_details (standing_at_profile_id);

-- Breeding and foaling records (HRS-19, HRS-26). Seen by the mare side and the stallion side only.
create table horsegpt.breedings (
  id uuid primary key default gen_random_uuid(),
  season_year int not null check (season_year between 1950 and 2100),
  mare_animal_id uuid references horsegpt.animals (id) on delete set null,
  mare_registry_id text check (mare_registry_id is null or char_length(mare_registry_id) <= 80),
  mare_name text check (mare_name is null or char_length(mare_name) <= 120),
  stallion_animal_id uuid references horsegpt.animals (id) on delete set null,
  stallion_registry_id text check (stallion_registry_id is null or char_length(stallion_registry_id) <= 80),
  stallion_name text check (stallion_name is null or char_length(stallion_name) <= 120),
  method text check (method is null or method in ('live_cover', 'fresh_cooled', 'frozen', 'ai_on_farm', 'embryo_transfer', 'icsi')),
  bred_dates date[] not null default '{}' check (cardinality(bred_dates) <= 20),
  status text not null default 'booked' check (status in ('booked', 'bred', 'in_foal', 'open', 'lost', 'foaled', 'cancelled')),
  checked_on date,
  due_on date,
  foaled_on date,
  foal_animal_id uuid references horsegpt.animals (id) on delete set null,
  foal_sex text check (foal_sex is null or foal_sex in ('filly', 'colt', 'unknown')),
  foal_color text check (foal_color is null or char_length(foal_color) <= 40),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint breedings_one_app_side check (num_nonnulls(mare_animal_id, stallion_animal_id) >= 1)
);
create index breedings_mare_idx on horsegpt.breedings (mare_animal_id, season_year desc);
create index breedings_stallion_idx on horsegpt.breedings (stallion_animal_id, season_year desc);
create index breedings_foal_idx on horsegpt.breedings (foal_animal_id);
create index breedings_created_by_idx on horsegpt.breedings (created_by);

-- Planned crosses (HRS-13): the pedigree itself is drawn by the server from the registry.
create table horsegpt.planned_crosses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mare_animal_id uuid references horsegpt.animals (id) on delete set null,
  mare_registry_id text check (mare_registry_id is null or char_length(mare_registry_id) <= 80),
  stallion_animal_id uuid references horsegpt.animals (id) on delete set null,
  stallion_registry_id text check (stallion_registry_id is null or char_length(stallion_registry_id) <= 80),
  label text check (label is null or char_length(label) <= 120),
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  constraint planned_crosses_sides check (num_nonnulls(mare_animal_id, mare_registry_id) >= 1
    and num_nonnulls(stallion_animal_id, stallion_registry_id) >= 1)
);
create index planned_crosses_owner_idx on horsegpt.planned_crosses (owner_id);
create index planned_crosses_mare_idx on horsegpt.planned_crosses (mare_animal_id);
create index planned_crosses_stallion_idx on horsegpt.planned_crosses (stallion_animal_id);

-- Bloodline watches (HRS-46).
create table horsegpt.bloodline_watches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ancestor_registry_id text check (ancestor_registry_id is null or char_length(ancestor_registry_id) <= 80),
  ancestor_name text check (ancestor_name is null or char_length(btrim(ancestor_name)) between 1 and 120),
  alert_kinds text[] not null default array['for_sale', 'new_results']::text[]
    check (cardinality(alert_kinds) >= 1 and alert_kinds <@ array['for_sale', 'new_results', 'new_foals']::text[]),
  created_at timestamptz not null default now(),
  constraint bloodline_watches_target check (num_nonnulls(ancestor_registry_id, ancestor_name) >= 1)
);
create index bloodline_watches_owner_idx on horsegpt.bloodline_watches (owner_id);
create index bloodline_watches_registry_idx on horsegpt.bloodline_watches (ancestor_registry_id);

-- Incentive, futurity and nomination programs and their deadlines (HRS-44, RES-40). Admins keep the list.
create table horsegpt.programs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 120),
  organization text check (organization is null or char_length(organization) <= 120),
  kind text not null default 'incentive' check (kind in ('incentive', 'futurity', 'derby', 'nomination', 'run_nomination', 'other')),
  website text check (website is null or website ~ '^https://[^ ]+$'),
  created_at timestamptz not null default now()
);
create table horsegpt.program_deadlines (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references horsegpt.programs (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 2 and 120),
  due_on date not null,
  fee_cents bigint check (fee_cents is null or fee_cents >= 0),
  applies_year int check (applies_year is null or applies_year between 1950 and 2100),
  note text check (note is null or char_length(note) <= 500)
);
create index program_deadlines_program_idx on horsegpt.program_deadlines (program_id, due_on);
create table horsegpt.program_enrollments (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  program_id uuid references horsegpt.programs (id) on delete set null,
  program_name text check (program_name is null or char_length(btrim(program_name)) between 2 and 120),
  enrollment_no text check (enrollment_no is null or char_length(enrollment_no) <= 60),
  year int check (year is null or year between 1950 and 2100),
  nominator_name text check (nominator_name is null or char_length(nominator_name) <= 120),
  owner_at_enrollment text check (owner_at_enrollment is null or char_length(owner_at_enrollment) <= 120),
  paid_status text not null default 'unpaid' check (paid_status in ('unpaid', 'partial', 'paid', 'not_needed')),
  paid_through date,
  entry_id uuid, -- set for a run nomination (WCRA style); points at horsegpt.entries (FK added below)
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint program_enrollments_program check (num_nonnulls(program_id, program_name) >= 1)
);
create index program_enrollments_animal_idx on horsegpt.program_enrollments (animal_id);
create index program_enrollments_program_idx on horsegpt.program_enrollments (program_id);
create index program_enrollments_entry_idx on horsegpt.program_enrollments (entry_id);
create index program_enrollments_created_by_idx on horsegpt.program_enrollments (created_by);

-- ===========================================================================
-- 2. EVENTS, ENTRIES AND RESULTS: tables
-- ===========================================================================

-- Every results source has a release gate (public pages), an AI switch and a kill switch (RES-67, RES-70, RES-75).
create table horsegpt.data_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 120),
  kind text not null check (kind in ('producer', 'association', 'equistat', 'platform', 'wpra', 'prca', 'sale_company', 'office', 'other')),
  released boolean not null default false,
  ai_allowed boolean not null default false,
  killed boolean not null default false,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Names and records that must never show (RES-72; rider / parent 'hide my name').
create table horsegpt.suppressions (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('rider_name', 'horse_name', 'rider_profile', 'animal', 'registry_horse', 'result', 'event')),
  value text not null check (char_length(btrim(value)) between 1 and 160),
  reason text check (reason is null or char_length(reason) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index suppressions_uniq on horsegpt.suppressions (target_kind, lower(value));
create index suppressions_created_by_idx on horsegpt.suppressions (created_by);

-- Sale results (RES-17), loaded by admins from a released source.
create table horsegpt.sale_results (
  id uuid primary key default gen_random_uuid(),
  data_source_id uuid references horsegpt.data_sources (id) on delete set null,
  sale_name text not null check (char_length(btrim(sale_name)) between 2 and 160),
  sale_company text check (sale_company is null or char_length(sale_company) <= 120),
  sale_date date,
  lot text check (lot is null or char_length(lot) <= 20),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  registry_horse_id text check (registry_horse_id is null or char_length(registry_horse_id) <= 80),
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  price_cents bigint check (price_cents is null or price_cents >= 0),
  outcome text not null default 'sold' check (outcome in ('sold', 'rno', 'withdrawn', 'private')),
  buyer_name text check (buyer_name is null or char_length(buyer_name) <= 120),
  seller_name text check (seller_name is null or char_length(seller_name) <= 120),
  source_url text check (source_url is null or source_url ~ '^https://[^ ]+$'),
  created_at timestamptz not null default now()
);
create index sale_results_source_idx on horsegpt.sale_results (data_source_id);
create index sale_results_animal_idx on horsegpt.sale_results (animal_id);
create index sale_results_registry_idx on horsegpt.sale_results (registry_horse_id);
create index sale_results_sale_idx on horsegpt.sale_results (sale_name, lot);

-- A member's private catalog notes (RES-17 "sale catalogs with buyer notes").
create table horsegpt.sale_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sale_result_id uuid references horsegpt.sale_results (id) on delete set null,
  sale_name text check (sale_name is null or char_length(sale_name) <= 160),
  lot text check (lot is null or char_length(lot) <= 20),
  horse_name text check (horse_name is null or char_length(horse_name) <= 120),
  rating int check (rating is null or rating between 1 and 5),
  note text not null check (char_length(btrim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index sale_notes_owner_idx on horsegpt.sale_notes (owner_id);
create index sale_notes_result_idx on horsegpt.sale_notes (sale_result_id);

-- Producer applications (RES-43). Approved producers (and admins) can publish events.
create table horsegpt.producer_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  org_name text not null check (char_length(btrim(org_name)) between 2 and 120),
  about text check (about is null or char_length(about) <= 2000),
  website text check (website is null or website ~ '^https://[^ ]+$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 500),
  created_at timestamptz not null default now()
);
create index producer_applications_user_idx on horsegpt.producer_applications (user_id);
create index producer_applications_profile_idx on horsegpt.producer_applications (profile_id);
create index producer_applications_reviewed_by_idx on horsegpt.producer_applications (reviewed_by);
create unique index producer_applications_one_pending on horsegpt.producer_applications (user_id) where status = 'pending';

-- Events (RES-20 to RES-23, RES-44).
create table horsegpt.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  producer_profile_id uuid references horsegpt.profiles (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 90),
  kind text not null default 'show' check (kind in ('show', 'rodeo', 'race', 'jackpot', 'futurity', 'clinic', 'sale', 'series', 'other')),
  disciplines text[] not null default '{}' check (cardinality(disciplines) <= 12),
  starts_on date not null,
  ends_on date,
  venue text check (venue is null or char_length(venue) <= 160),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  lat numeric(8,5) check (lat is null or lat between -90 and 90),
  lng numeric(8,5) check (lng is null or lng between -180 and 180),
  timezone text check (timezone is null or char_length(timezone) <= 60),
  entries_open_at timestamptz,
  entries_close_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'published', 'live', 'results_in', 'final', 'cancelled')),
  data_source_id uuid references horsegpt.data_sources (id) on delete set null,
  terms_cover_publishing boolean not null default true,
  show_public boolean not null default false,
  about text check (about is null or char_length(about) <= 4000),
  flyer_path text check (flyer_path is null or char_length(flyer_path) <= 300),
  venue_map_path text check (venue_map_path is null or char_length(venue_map_path) <= 300),
  payment_link text check (payment_link is null or payment_link ~ '^https://[^ ]+$'),
  contact text check (contact is null or char_length(contact) <= 300),
  added_money_cents bigint not null default 0 check (added_money_cents >= 0),
  arena_status text check (arena_status is null or arena_status in ('on_time', 'running_late', 'drag', 'break', 'done')),
  arena_note text check (arena_note is null or char_length(arena_note) <= 300),
  arena_status_at timestamptz,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_dates check (ends_on is null or ends_on >= starts_on),
  constraint events_entry_window check (entries_close_at is null or entries_open_at is null or entries_close_at >= entries_open_at)
);
create index events_owner_idx on horsegpt.events (owner_id);
create index events_producer_idx on horsegpt.events (producer_profile_id);
create index events_source_idx on horsegpt.events (data_source_id);
create index events_hidden_by_idx on horsegpt.events (hidden_by);
create index events_starts_idx on horsegpt.events (starts_on);
create index events_name_idx on horsegpt.events (lower(name));

create table horsegpt.event_staff (
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('secretary', 'scorer', 'gate', 'announcer', 'volunteer_lead')),
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id, role)
);
create index event_staff_user_idx on horsegpt.event_staff (user_id);
create index event_staff_added_by_idx on horsegpt.event_staff (added_by);

-- Classes / divisions (RES-02, RES-44, RES-59).
create table horsegpt.classes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  discipline text check (discipline is null or char_length(discipline) <= 60),
  kind text not null default 'other' check (kind in ('5d', '4d', '3d', '2d', 'open', 'jackpot', 'youth', 'senior', 'roping',
    'rodeo', 'clinic', 'futurity', 'derby', 'race', 'other')),
  division_count int not null default 1 check (division_count between 1 and 6),
  d_split numeric(5,3) not null default 0.5 check (d_split > 0 and d_split <= 5),
  entry_fee_cents bigint not null default 0 check (entry_fee_cents >= 0),
  office_fee_cents bigint not null default 0 check (office_fee_cents >= 0),
  added_money_cents bigint not null default 0 check (added_money_cents >= 0),
  payback_pct numeric(5,2) check (payback_pct is null or payback_pct between 0 and 100),
  places_paid int check (places_paid is null or places_paid between 0 and 100),
  go_rounds int not null default 1 check (go_rounds between 1 and 10),
  sort int not null default 100,
  starts_at timestamptz,
  status text not null default 'open' check (status in ('open', 'closed', 'drawn', 'running', 'results_in', 'final')),
  team_event boolean not null default false,
  max_horses_per_rider int check (max_horses_per_rider is null or max_horses_per_rider between 1 and 20),
  show_on_horsegpt boolean not null default false,
  let_ai_use boolean not null default false,
  allow_export boolean not null default false,
  revoked_at timestamptz,
  revoked_reason text check (revoked_reason is null or char_length(revoked_reason) <= 500),
  created_at timestamptz not null default now()
);
create index classes_event_idx on horsegpt.classes (event_id, sort);

create table horsegpt.class_divisions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  division text not null check (char_length(division) between 1 and 20),
  sort int not null default 1,
  cutoff_seconds numeric(8,3),
  entries_count int check (entries_count is null or entries_count >= 0),
  purse_cents bigint check (purse_cents is null or purse_cents >= 0),
  payout_pcts numeric(5,2)[] not null default '{}' check (cardinality(payout_pcts) <= 50),
  unique (class_id, division)
);

-- Price list for extras (stall, RV, shavings, sidepot) (RES-30, RES-36).
create table horsegpt.event_extras (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  kind text not null check (kind in ('stall', 'rv', 'shavings', 'sidepot', 'office_fee', 'other')),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  price_cents bigint not null default 0 check (price_cents >= 0),
  per_night boolean not null default false,
  qty_available int check (qty_available is null or qty_available >= 0),
  sort int not null default 100
);
create index event_extras_event_idx on horsegpt.event_extras (event_id);

-- Entries: member + horse + class (RES-30, RES-32, RES-33, RES-35, RES-37).
create table horsegpt.entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  entrant_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rider_profile_id uuid references horsegpt.profiles (id) on delete set null,
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  registry_horse_id text check (registry_horse_id is null or char_length(registry_horse_id) <= 80),
  horse_name text check (horse_name is null or char_length(horse_name) <= 120),
  status text not null default 'pending' check (status in ('pending', 'entered', 'paid', 'checked_in', 'scratched', 'cancelled')),
  fee_cents bigint not null default 0 check (fee_cents >= 0),
  back_number text check (back_number is null or char_length(back_number) <= 10),
  draw_position int check (draw_position is null or draw_position >= 1),
  ride_at timestamptz,
  drag_before boolean not null default false,
  team_role text check (team_role is null or team_role in ('header', 'heeler')),
  partner_entry_id uuid references horsegpt.entries (id) on delete set null,
  start_pref text not null default 'none' check (start_pref in ('none', 'early', 'middle', 'late')),
  division_pick text check (division_pick is null or char_length(division_pick) <= 20),
  notes text check (notes is null or char_length(notes) <= 500),
  checked_in_at timestamptz,
  scratched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index entries_event_idx on horsegpt.entries (event_id);
create index entries_class_idx on horsegpt.entries (class_id, draw_position);
create index entries_entrant_idx on horsegpt.entries (entrant_id);
create index entries_rider_idx on horsegpt.entries (rider_profile_id);
create index entries_animal_idx on horsegpt.entries (animal_id);
create index entries_partner_idx on horsegpt.entries (partner_entry_id);
alter table horsegpt.program_enrollments
  add constraint program_enrollments_entry_fk foreign key (entry_id) references horsegpt.entries (id) on delete set null;

create table horsegpt.entry_extras (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  entrant_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_extra_id uuid not null references horsegpt.event_extras (id) on delete cascade,
  entry_id uuid references horsegpt.entries (id) on delete cascade,
  qty int not null default 1 check (qty between 1 and 50),
  price_cents bigint not null default 0 check (price_cents >= 0),
  created_at timestamptz not null default now()
);
create index entry_extras_event_idx on horsegpt.entry_extras (event_id);
create index entry_extras_entrant_idx on horsegpt.entry_extras (entrant_id);
create index entry_extras_extra_idx on horsegpt.entry_extras (event_extra_id);
create index entry_extras_entry_idx on horsegpt.entry_extras (entry_id);

-- Stall and RV booking (RES-36). Paying online is not built (needs a card processor).
create table horsegpt.stall_bookings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_extra_id uuid references horsegpt.event_extras (id) on delete set null,
  kind text not null check (kind in ('stall', 'rv')),
  arrive_on date not null,
  depart_on date not null,
  qty int not null default 1 check (qty between 1 and 20),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'checked_in', 'cancelled')),
  stall_label text check (stall_label is null or char_length(stall_label) <= 40),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  constraint stall_bookings_dates check (depart_on >= arrive_on)
);
create index stall_bookings_event_idx on horsegpt.stall_bookings (event_id);
create index stall_bookings_owner_idx on horsegpt.stall_bookings (owner_id);
create index stall_bookings_extra_idx on horsegpt.stall_bookings (event_extra_id);
create index stall_bookings_animal_idx on horsegpt.stall_bookings (animal_id);

create table horsegpt.event_schedule (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid references horsegpt.classes (id) on delete set null,
  starts_at timestamptz not null,
  label text not null check (char_length(btrim(label)) between 1 and 160),
  arena text check (arena is null or char_length(arena) <= 60),
  sort int not null default 100
);
create index event_schedule_event_idx on horsegpt.event_schedule (event_id, starts_at);
create index event_schedule_class_idx on horsegpt.event_schedule (class_id);

-- Live arena status posts (RES-34).
create table horsegpt.event_updates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid references horsegpt.classes (id) on delete set null,
  kind text not null check (kind in ('on_time', 'running_late', 'drag', 'break', 'up_next', 'message', 'results_posted', 'done')),
  message text check (message is null or char_length(message) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index event_updates_event_idx on horsegpt.event_updates (event_id, created_at desc);
create index event_updates_class_idx on horsegpt.event_updates (class_id);
create index event_updates_by_idx on horsegpt.event_updates (created_by);

create table horsegpt.event_sponsors (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  website text check (website is null or website ~ '^https://[^ ]+$'),
  logo_path text check (logo_path is null or char_length(logo_path) <= 300),
  level text check (level is null or char_length(level) <= 40),
  thanks_text text check (thanks_text is null or char_length(thanks_text) <= 500),
  sort int not null default 100
);
create index event_sponsors_event_idx on horsegpt.event_sponsors (event_id);

-- Volunteer shifts (RES-28). volunteer_id null = open.
create table horsegpt.volunteer_shifts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  role text not null check (char_length(btrim(role)) between 1 and 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  volunteer_id uuid references auth.users (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'taken', 'done', 'no_show')),
  hours_logged numeric(5,2) check (hours_logged is null or hours_logged between 0 and 48),
  note text check (note is null or char_length(note) <= 300),
  constraint volunteer_shifts_times check (ends_at > starts_at)
);
create index volunteer_shifts_event_idx on horsegpt.volunteer_shifts (event_id, starts_at);
create index volunteer_shifts_volunteer_idx on horsegpt.volunteer_shifts (volunteer_id);

-- RSVP for clinics and simple events (RES-29).
create table horsegpt.event_rsvps (
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null default 'going' check (status in ('going', 'maybe', 'not_going')),
  guests int not null default 0 check (guests between 0 and 20),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_rsvps_user_idx on horsegpt.event_rsvps (user_id);

-- Sanction paperwork (RES-52).
create table horsegpt.event_sanctions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  association text not null check (char_length(btrim(association)) between 2 and 120),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected')),
  document_path text check (document_path is null or char_length(document_path) <= 300),
  submitted_on date,
  decided_on date,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index event_sanctions_event_idx on horsegpt.event_sanctions (event_id);

-- Show office cash and card ledger (RES-50). Append-only; corrections are new lines. client_uuid makes
-- offline re-sends safe (RES-49).
create table horsegpt.office_ledger (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  kind text not null check (kind in ('cash_in', 'check_in', 'card_external', 'payout', 'refund', 'expense', 'correction', 'other')),
  amount_cents bigint not null,
  entry_id uuid references horsegpt.entries (id) on delete set null,
  payer_name text check (payer_name is null or char_length(payer_name) <= 120),
  note text check (note is null or char_length(note) <= 500),
  device_id text check (device_id is null or char_length(device_id) <= 80),
  client_uuid uuid unique,
  recorded_by uuid default auth.uid() references auth.users (id) on delete set null,
  recorded_at timestamptz not null default now()
);
create index office_ledger_event_idx on horsegpt.office_ledger (event_id, recorded_at);
create index office_ledger_entry_idx on horsegpt.office_ledger (entry_id);
create index office_ledger_by_idx on horsegpt.office_ledger (recorded_by);

-- Saved column maps for self-serve uploads (RES-56).
create table horsegpt.result_column_maps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  format text not null check (format in ('equistat17', 'nrha_reinersuite', 'aha_csv', 'bbr_excel', 'nbha_excel', 'ncha', 'apha',
    'charlie_horse', 'saddlebook', 'text_pdf', 'other')),
  column_map jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index result_column_maps_owner_idx on horsegpt.result_column_maps (owner_id);

-- Results uploads (RES-55 to RES-58, RES-62, RES-63). Files sit in the private "result-files" bucket.
create table horsegpt.result_uploads (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references horsegpt.events (id) on delete set null,
  data_source_id uuid references horsegpt.data_sources (id) on delete set null,
  uploaded_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  org_profile_id uuid references horsegpt.profiles (id) on delete set null,
  file_path text check (file_path is null or char_length(file_path) <= 300),
  file_name text check (file_name is null or char_length(file_name) <= 200),
  format text not null default 'equistat17' check (format in ('equistat17', 'nrha_reinersuite', 'aha_csv', 'bbr_excel', 'nbha_excel',
    'ncha', 'apha', 'charlie_horse', 'saddlebook', 'text_pdf', 'other')),
  format_profile_id uuid references horsegpt.result_column_maps (id) on delete set null,
  version int not null default 1 check (version between 1 and 1000),
  replaces_upload_id uuid references horsegpt.result_uploads (id) on delete set null,
  status text not null default 'uploaded' check (status in ('uploaded', 'confirmed', 'published', 'revoked', 'rejected')),
  rights_confirmed_at timestamptz,
  rights_confirmed_name text check (rights_confirmed_name is null or char_length(rights_confirmed_name) <= 120),
  publish_at timestamptz,
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  revoke_reason text check (revoke_reason is null or char_length(revoke_reason) <= 500),
  created_at timestamptz not null default now(),
  constraint result_uploads_own_folder check (file_path is null or file_path like uploaded_by::text || '/%')
);
create index result_uploads_event_idx on horsegpt.result_uploads (event_id);
create index result_uploads_source_idx on horsegpt.result_uploads (data_source_id);
create index result_uploads_by_idx on horsegpt.result_uploads (uploaded_by);
create index result_uploads_org_idx on horsegpt.result_uploads (org_profile_id);
create index result_uploads_format_idx on horsegpt.result_uploads (format_profile_id);
create index result_uploads_replaces_idx on horsegpt.result_uploads (replaces_upload_id);
create index result_uploads_published_by_idx on horsegpt.result_uploads (published_by);
create index result_uploads_due_idx on horsegpt.result_uploads (publish_at) where status = 'confirmed';

-- One-time "Confirm this file" links (RES-57): hash only, lockbox.
create table horsegpt_lockbox.upload_rights_tokens (
  upload_id uuid primary key references horsegpt.result_uploads (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table horsegpt_lockbox.upload_rights_tokens enable row level security;
alter table horsegpt_lockbox.upload_rights_tokens force row level security;

-- Parsed rows waiting for preview and publish (RES-58, RES-61). The parser (server) writes them.
create table horsegpt.result_upload_rows (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references horsegpt.result_uploads (id) on delete cascade,
  row_no int not null check (row_no >= 1),
  raw jsonb not null default '{}'::jsonb,
  class_name text check (class_name is null or char_length(class_name) <= 120),
  class_id uuid references horsegpt.classes (id) on delete set null,
  division text check (division is null or char_length(division) <= 20),
  go_round int check (go_round is null or go_round between 1 and 10),
  place int check (place is null or place >= 1),
  horse_name text check (horse_name is null or char_length(horse_name) <= 120),
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  owner_name text check (owner_name is null or char_length(owner_name) <= 120),
  registration_no text check (registration_no is null or char_length(registration_no) <= 40),
  member_no text check (member_no is null or char_length(member_no) <= 40),
  time_text text check (time_text is null or char_length(time_text) <= 20),
  time_seconds numeric(8,3) check (time_seconds is null or time_seconds >= 0),
  score numeric(8,3),
  points numeric(10,2),
  money_cents bigint check (money_cents is null or money_cents >= 0),
  no_time_code text check (no_time_code is null or no_time_code in ('NT', 'DQ', 'SCR', 'NS', 'RT', 'OT', 'NP', 'OTHER')),
  back_number text check (back_number is null or char_length(back_number) <= 10),
  run_order int check (run_order is null or run_order >= 1),
  payee_role text check (payee_role is null or payee_role in ('rider', 'owner', 'breeder', 'stallion_owner', 'nominator', 'slot_holder')),
  issues text[] not null default '{}',
  match_status text not null default 'provisional' check (match_status in ('matched', 'provisional', 'needs_review')),
  matched_animal_id uuid references horsegpt.animals (id) on delete set null,
  matched_rider_profile_id uuid references horsegpt.profiles (id) on delete set null,
  unique (upload_id, row_no)
);
create index result_upload_rows_class_idx on horsegpt.result_upload_rows (class_id);
create index result_upload_rows_animal_idx on horsegpt.result_upload_rows (matched_animal_id);
create index result_upload_rows_rider_idx on horsegpt.result_upload_rows (matched_rider_profile_id);

-- Published results (RES-01 to RES-03, RES-06, RES-09, RES-60, RES-62, RES-63, RES-66, RES-69).
-- Written only by the publish, office, finalize and correction functions ("one publish door").
create table horsegpt.results (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  upload_id uuid references horsegpt.result_uploads (id) on delete set null,
  data_source_id uuid references horsegpt.data_sources (id) on delete set null,
  entry_id uuid references horsegpt.entries (id) on delete set null,
  division text check (division is null or char_length(division) <= 20),
  go_round int not null default 1 check (go_round between 1 and 10),
  place int check (place is null or place >= 1),
  tie_count int not null default 1 check (tie_count between 1 and 100),
  time_seconds numeric(8,3) check (time_seconds is null or time_seconds >= 0),
  time_text text check (time_text is null or char_length(time_text) <= 20),
  score numeric(8,3),
  points numeric(10,2),
  money_cents bigint not null default 0 check (money_cents >= 0),
  no_time_code text check (no_time_code is null or no_time_code in ('NT', 'DQ', 'SCR', 'NS', 'RT', 'OT', 'NP', 'OTHER')),
  back_number text check (back_number is null or char_length(back_number) <= 10),
  run_order int check (run_order is null or run_order >= 1),
  horse_name text check (horse_name is null or char_length(horse_name) <= 120),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  registry_horse_id text check (registry_horse_id is null or char_length(registry_horse_id) <= 80),
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  rider_profile_id uuid references horsegpt.profiles (id) on delete set null,
  owner_name text check (owner_name is null or char_length(owner_name) <= 120),
  status text not null default 'official' check (status in ('unofficial', 'official', 'corrected', 'superseded', 'revoked')),
  rider_opt_in boolean not null default false,
  corrected_from uuid references horsegpt.results (id) on delete set null,
  recorded_by uuid references auth.users (id) on delete set null,
  recorded_device text check (recorded_device is null or char_length(recorded_device) <= 80),
  recorded_by_scorer boolean not null default false,
  client_uuid uuid unique,
  as_of date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index results_event_idx on horsegpt.results (event_id);
create index results_class_idx on horsegpt.results (class_id, division, place);
create index results_upload_idx on horsegpt.results (upload_id);
create index results_source_idx on horsegpt.results (data_source_id);
create index results_entry_idx on horsegpt.results (entry_id);
create index results_animal_idx on horsegpt.results (animal_id);
create index results_registry_idx on horsegpt.results (registry_horse_id);
create index results_rider_idx on horsegpt.results (rider_profile_id);
create index results_corrected_from_idx on horsegpt.results (corrected_from);
create index results_recorded_by_idx on horsegpt.results (recorded_by);

-- Who each payout row pays (RES-60).
create table horsegpt.result_payouts (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references horsegpt.results (id) on delete cascade,
  payee_role text not null check (payee_role in ('rider', 'owner', 'breeder', 'stallion_owner', 'nominator', 'slot_holder')),
  payee_name text check (payee_name is null or char_length(payee_name) <= 120),
  payee_profile_id uuid references horsegpt.profiles (id) on delete set null,
  amount_cents bigint not null default 0 check (amount_cents >= 0)
);
create index result_payouts_result_idx on horsegpt.result_payouts (result_id);
create index result_payouts_profile_idx on horsegpt.result_payouts (payee_profile_id);

-- Season standings exactly as a director or association posted them (RES-07). Never worked out here.
create table horsegpt.standings (
  id uuid primary key default gen_random_uuid(),
  data_source_id uuid references horsegpt.data_sources (id) on delete set null,
  organization text not null check (char_length(btrim(organization)) between 2 and 120),
  season text not null check (char_length(btrim(season)) between 2 and 20),
  series text check (series is null or char_length(series) <= 120),
  division text check (division is null or char_length(division) <= 40),
  as_of date not null,
  rank int check (rank is null or rank >= 1),
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  rider_profile_id uuid references horsegpt.profiles (id) on delete set null,
  horse_name text check (horse_name is null or char_length(horse_name) <= 120),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  points numeric(10,2),
  money_cents bigint check (money_cents is null or money_cents >= 0),
  created_at timestamptz not null default now()
);
create index standings_source_idx on horsegpt.standings (data_source_id);
create index standings_lookup_idx on horsegpt.standings (organization, season, division, rank);
create index standings_rider_idx on horsegpt.standings (rider_profile_id);
create index standings_animal_idx on horsegpt.standings (animal_id);

-- Runs added by a rider (typed, photo of a results sheet, or rows read from their uploaded report)
-- (RES-15, RES-04, HRS-17). Private by default; labelled 'Added by rider'; verification status.
create table horsegpt.app_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  horse_name text check (horse_name is null or char_length(horse_name) <= 120),
  rider_profile_id uuid references horsegpt.profiles (id) on delete set null,
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  event_id uuid references horsegpt.events (id) on delete set null,
  event_name text check (event_name is null or char_length(event_name) <= 160),
  class_name text check (class_name is null or char_length(class_name) <= 120),
  discipline text check (discipline is null or char_length(discipline) <= 60),
  division text check (division is null or char_length(division) <= 20),
  run_on date not null,
  time_seconds numeric(8,3) check (time_seconds is null or time_seconds >= 0),
  time_text text check (time_text is null or char_length(time_text) <= 20),
  score numeric(8,3),
  place int check (place is null or place >= 1),
  money_cents bigint not null default 0 check (money_cents >= 0),
  points numeric(10,2),
  entry_fee_cents bigint not null default 0 check (entry_fee_cents >= 0),
  source text not null default 'typed' check (source in ('typed', 'photo', 'report_equistat', 'report_nrha', 'report_aqha', 'report_other')),
  report_date date,
  upload_id uuid, -- loose link to the Uploads area's upload row (wired later)
  proof_path text check (proof_path is null or char_length(proof_path) <= 300),
  source_url text check (source_url is null or source_url ~ '^https://[^ ]+$'),
  matched_result_id uuid references horsegpt.results (id) on delete set null,
  verification text not null default 'unverified' check (verification in ('unverified', 'pending', 'verified', 'rejected')),
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  visibility text not null default 'private' check (visibility in ('private', 'team', 'members')),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_runs_proof_own_folder check (proof_path is null or proof_path like owner_id::text || '/%')
);
create index app_runs_owner_idx on horsegpt.app_runs (owner_id, run_on desc);
create index app_runs_animal_idx on horsegpt.app_runs (animal_id);
create index app_runs_rider_idx on horsegpt.app_runs (rider_profile_id);
create index app_runs_event_idx on horsegpt.app_runs (event_id);
create index app_runs_matched_idx on horsegpt.app_runs (matched_result_id);
create index app_runs_verified_by_idx on horsegpt.app_runs (verified_by);

-- 'This is me' / 'These are all me' (RES-13).
create table horsegpt.rider_claims (
  id uuid primary key default gen_random_uuid(),
  claimer uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rider_profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  result_ids uuid[] not null check (cardinality(result_ids) between 1 and 500),
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 500),
  created_at timestamptz not null default now()
);
create index rider_claims_claimer_idx on horsegpt.rider_claims (claimer);
create index rider_claims_profile_idx on horsegpt.rider_claims (rider_profile_id);
create index rider_claims_reviewed_by_idx on horsegpt.rider_claims (reviewed_by);
create index rider_claims_pending_idx on horsegpt.rider_claims (created_at) where status = 'pending';

-- Follows, saved horses, favorite events, subscribed producers (RES-10, RES-22, PRD event_alerts).
create table horsegpt.watches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_kind text not null check (target_kind in ('animal', 'registry_horse', 'event', 'rider_profile', 'producer_profile')),
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  registry_horse_id text check (registry_horse_id is null or char_length(registry_horse_id) <= 80),
  event_id uuid references horsegpt.events (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete cascade,
  alert_kinds text[] not null default array['results']::text[]
    check (alert_kinds <@ array['up_next', 'results', 'entries_close', 'draw', 'for_sale', 'new_results', 'new_events']::text[]),
  channel text not null default 'app' check (channel in ('app', 'email', 'both', 'none')),
  created_at timestamptz not null default now(),
  constraint watches_one_target check (
    (target_kind = 'animal' and animal_id is not null and num_nonnulls(registry_horse_id, event_id, profile_id) = 0)
    or (target_kind = 'registry_horse' and registry_horse_id is not null and num_nonnulls(animal_id, event_id, profile_id) = 0)
    or (target_kind = 'event' and event_id is not null and num_nonnulls(animal_id, registry_horse_id, profile_id) = 0)
    or (target_kind in ('rider_profile', 'producer_profile') and profile_id is not null
        and num_nonnulls(animal_id, registry_horse_id, event_id) = 0))
);
create unique index watches_uniq on horsegpt.watches (owner_id, target_kind,
  coalesce(animal_id::text, registry_horse_id, event_id::text, profile_id::text));
create index watches_animal_idx on horsegpt.watches (animal_id);
create index watches_registry_idx on horsegpt.watches (registry_horse_id);
create index watches_event_idx on horsegpt.watches (event_id);
create index watches_profile_idx on horsegpt.watches (profile_id);

-- Show-day plans worked back from the run time (RES-38).
create table horsegpt.show_day_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_id uuid references horsegpt.entries (id) on delete set null,
  event_id uuid references horsegpt.events (id) on delete set null,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  run_at timestamptz not null,
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index show_day_plans_owner_idx on horsegpt.show_day_plans (owner_id, run_at);
create index show_day_plans_entry_idx on horsegpt.show_day_plans (entry_id);
create index show_day_plans_event_idx on horsegpt.show_day_plans (event_id);
create index show_day_plans_animal_idx on horsegpt.show_day_plans (animal_id);

-- Share links for a pedigree page, a horse page or an event's results (HRS-16, RES-12, RES-64).
-- The server resolves the token (service role only); anon never reads tables.
create table horsegpt.share_links (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pedigree', 'horse', 'event', 'class_results')),
  target_id text not null check (char_length(target_id) between 1 and 80),
  token text not null unique default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_')
    check (token ~ '^[A-Za-z0-9_-]{20,40}$'),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz
);
create index share_links_created_by_idx on horsegpt.share_links (created_by);
create index share_links_target_idx on horsegpt.share_links (kind, target_id);

-- ===========================================================================
-- 3. HELPER FUNCTIONS (security definer, read-only; used by policies and RPCs)
-- ===========================================================================

-- Highest permission the signed-in member holds on a horse through an active tie: 0 none, 1 view, 2 edit, 3 manage.
create or replace function horsegpt.animal_tie_level(p_animal uuid)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(max(case t.permission when 'manage' then 3 when 'edit' then 2 else 1 end), 0)
  from horsegpt.animal_ties t
  left join horsegpt.profiles p on p.id = t.party_profile_id
  where t.animal_id = p_animal and t.status = 'active'
    and (t.end_date is null or t.end_date >= current_date)
    and (t.party_user_id = (select auth.uid()) or p.owner_id = (select auth.uid()))
    and horsegpt.is_member();
$$;

-- Does the signed-in member hold an active tie on this horse (optionally one of these roles)?
create or replace function horsegpt.has_animal_tie(p_animal uuid, p_roles text[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.animal_ties t
    left join horsegpt.profiles p on p.id = t.party_profile_id
    where t.animal_id = p_animal and t.status = 'active'
      and (t.end_date is null or t.end_date >= current_date)
      and (t.party_user_id = (select auth.uid()) or p.owner_id = (select auth.uid()))
      and (p_roles is null or t.role = any (p_roles)));
$$;

-- Who may see a horse: the owner; members for 'members' horses (not hidden, owner not blocked; admins see hidden);
-- tied people (barn team) for 'members' and 'team' horses; 'private' = owner only.
create or replace function horsegpt.can_view_animal(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.animals a
    where a.id = p_animal and (
      a.owner_id = (select auth.uid())
      or (horsegpt.is_member() and (
            (a.visibility = 'members' and ((a.hidden_at is null and not horsegpt.blocked_by_me(a.owner_id)) or horsegpt.is_admin()))
         or (a.visibility in ('members', 'team') and a.hidden_at is null and horsegpt.has_animal_tie(a.id))))));
$$;

create or replace function horsegpt.can_edit_animal(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()))
      or horsegpt.animal_tie_level(p_animal) >= 2;
$$;

create or replace function horsegpt.can_manage_animal(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()))
      or horsegpt.animal_tie_level(p_animal) >= 3;
$$;

-- May the signed-in member enter this horse in a class or log its runs?
create or replace function horsegpt.can_enter_animal(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.can_edit_animal(p_animal)
      or horsegpt.has_animal_tie(p_animal, array['rider', 'trainer', 'lessee', 'co_owner']);
$$;

create or replace function horsegpt.owns_profile(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.profiles p where p.id = p_profile and p.owner_id = (select auth.uid()));
$$;

-- Same rule as the profiles select policy. A youth rider page follows its own privacy setting.
create or replace function horsegpt.can_view_profile(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.profiles p
    where p.id = p_profile and (
      p.owner_id = (select auth.uid())
      or (p.visibility = 'members' and horsegpt.is_member()
          and ((p.hidden_at is null and not horsegpt.blocked_by_me(p.owner_id)) or horsegpt.is_admin()))));
$$;

create or replace function horsegpt.rider_visible(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_profile is null or horsegpt.can_view_profile(p_profile);
$$;

create or replace function horsegpt.is_producer()
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_admin() or (horsegpt.is_member() and exists (
    select 1 from horsegpt.producer_applications pa where pa.user_id = (select auth.uid()) and pa.status = 'approved'));
$$;

-- Owner or any staff role.
create or replace function horsegpt.can_staff_event(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_admin() or (horsegpt.is_member() and (
    exists (select 1 from horsegpt.events e where e.id = p_event and e.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt.event_staff s where s.event_id = p_event and s.user_id = (select auth.uid()))));
$$;

-- Owner, secretary or scorer (runs the show office).
create or replace function horsegpt.can_run_event(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_admin() or (horsegpt.is_member() and (
    exists (select 1 from horsegpt.events e where e.id = p_event and e.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt.event_staff s where s.event_id = p_event and s.user_id = (select auth.uid())
               and s.role in ('secretary', 'scorer'))));
$$;

create or replace function horsegpt.is_event_scorer(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.event_staff s where s.event_id = p_event and s.user_id = (select auth.uid())
                 and s.role = 'scorer');
$$;

create or replace function horsegpt.can_view_event(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.can_staff_event(p_event) or exists (
    select 1 from horsegpt.events e
    where e.id = p_event and e.status <> 'draft' and horsegpt.is_member()
      and ((e.hidden_at is null and not horsegpt.blocked_by_me(e.owner_id)) or horsegpt.is_admin()));
$$;

create or replace function horsegpt.is_suppressed(p_kind text, p_value text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_value is not null and exists (
    select 1 from horsegpt.suppressions s where s.target_kind = p_kind and lower(s.value) = lower(p_value));
$$;

-- May members see this published result? Event visible, class switched on and not revoked, source
-- released and not killed, entry terms cover publishing (or the rider opted in), rider page privacy, suppressions.
create or replace function horsegpt.result_public_ok(
  p_result uuid, p_event uuid, p_class uuid, p_source uuid, p_rider_profile uuid, p_opt_in boolean,
  p_rider_name text, p_horse_name text, p_animal uuid, p_registry text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member()
    and exists (select 1 from horsegpt.events e where e.id = p_event and e.status <> 'draft' and e.hidden_at is null
                and not horsegpt.blocked_by_me(e.owner_id) and (e.terms_cover_publishing or p_opt_in))
    and exists (select 1 from horsegpt.classes c where c.id = p_class and c.show_on_horsegpt and c.revoked_at is null)
    and (p_source is null or exists (select 1 from horsegpt.data_sources d where d.id = p_source and d.released and not d.killed))
    and horsegpt.rider_visible(p_rider_profile)
    and (p_animal is null or horsegpt.can_view_animal(p_animal))
    and not horsegpt.is_suppressed('result', p_result::text)
    and not horsegpt.is_suppressed('event', p_event::text)
    and not horsegpt.is_suppressed('rider_name', p_rider_name)
    and not horsegpt.is_suppressed('horse_name', p_horse_name)
    and not horsegpt.is_suppressed('rider_profile', p_rider_profile::text)
    and not horsegpt.is_suppressed('animal', p_animal::text)
    and not horsegpt.is_suppressed('registry_horse', p_registry);
$$;

-- NBHA-style division cutoffs: 1D starts at the fastest time, each next D starts one split slower (RES-02, RES-46).
create or replace function horsegpt.d_cutoffs(p_fastest numeric, p_divisions int, p_split numeric default 0.5)
returns table (division text, starts_at_seconds numeric)
language sql immutable set search_path = '' as $$
  select g || 'D', p_fastest + p_split * (g - 1)
  from generate_series(1, greatest(1, least(coalesce(p_divisions, 1), 6))) g
  where p_fastest is not null;
$$;

-- NBHA payout rule check: at least 75% to the jackpot and at most 25% office charge, or 70/30 with $1,000+ added.
create or replace function horsegpt.payout_rule_ok_nbha(p_jackpot_pct numeric, p_office_pct numeric, p_added_cents bigint)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_jackpot_pct + p_office_pct <= 100, false) and (
    (p_jackpot_pct >= 75 and p_office_pct <= 25)
    or (coalesce(p_added_cents, 0) >= 100000 and p_jackpot_pct >= 70 and p_office_pct <= 30));
$$;

-- Payback calculator (RES-46): gross, office, purse from entries, fee, office fee and added money.
create or replace function horsegpt.payout_calc(p_entries int, p_fee_cents bigint, p_office_fee_cents bigint,
  p_added_cents bigint default 0, p_payback_pct numeric default 100)
returns table (gross_cents bigint, office_cents bigint, purse_cents bigint)
language sql immutable set search_path = '' as $$
  select (p_entries * p_fee_cents)::bigint,
         (p_entries * least(p_office_fee_cents, p_fee_cents))::bigint,
         (round((p_entries * (p_fee_cents - least(p_office_fee_cents, p_fee_cents)))
                * coalesce(p_payback_pct, 100) / 100.0) + coalesce(p_added_cents, 0))::bigint
  where p_entries >= 0 and p_fee_cents >= 0;
$$;

-- Show-day plan worked back from the run time (RES-38). Returns steps as a JSON array, latest last.
create or replace function horsegpt.show_day_steps(p_run_at timestamptz, p_haul_minutes int default 60,
  p_warmup_minutes int default 30, p_tack_minutes int default 20, p_feed_hours_before numeric default 4)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('step', s.step, 'at', s.at) order by s.at)
  from (values
    ('feed', p_run_at - make_interval(mins => (coalesce(p_feed_hours_before, 4) * 60)::int)),
    ('haul', p_run_at - make_interval(mins => coalesce(p_haul_minutes, 0) + coalesce(p_tack_minutes, 0) + coalesce(p_warmup_minutes, 0) + 30)),
    ('tack_up', p_run_at - make_interval(mins => coalesce(p_tack_minutes, 0) + coalesce(p_warmup_minutes, 0))),
    ('warm_up', p_run_at - make_interval(mins => coalesce(p_warmup_minutes, 0))),
    ('run', p_run_at)) as s(step, at)
  where p_run_at is not null;
$$;

-- ===========================================================================
-- 4. TRIGGERS
-- ===========================================================================
create trigger events_touch before update on horsegpt.events for each row execute function horsegpt.touch_updated_at();
create trigger entries_touch before update on horsegpt.entries for each row execute function horsegpt.touch_updated_at();
create trigger results_touch before update on horsegpt.results for each row execute function horsegpt.touch_updated_at();
create trigger app_runs_touch before update on horsegpt.app_runs for each row execute function horsegpt.touch_updated_at();
create trigger show_day_plans_touch before update on horsegpt.show_day_plans for each row execute function horsegpt.touch_updated_at();
create trigger pedigree_notes_touch before update on horsegpt.pedigree_notes for each row execute function horsegpt.touch_updated_at();
create trigger breedings_touch before update on horsegpt.breedings for each row execute function horsegpt.touch_updated_at();
create trigger stallion_details_touch before update on horsegpt.stallion_details for each row execute function horsegpt.touch_updated_at();
create trigger data_sources_touch before update on horsegpt.data_sources for each row execute function horsegpt.touch_updated_at();

-- A new horse gets a dated owner tie for its owner (ownership history, HRS-19, HRS-21).
create or replace function horsegpt.animals_add_owner_tie()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, created_by, responded_at)
  values (new.id, new.owner_id, 'owner', 'manage', 'active', current_date, 'user', new.owner_id, now());
  return new;
end $$;
create trigger animals_owner_tie after insert on horsegpt.animals
  for each row execute function horsegpt.animals_add_owner_tie();

-- Owner changes only through a transfer; visibility, farm, photo and sale status only by the owner.
create or replace function horsegpt.guard_animal_owner_fields()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_transfer boolean := coalesce(current_setting('horsegpt.allow_transfer', true), 'off') = 'on';
begin
  if new.owner_id is distinct from old.owner_id and not v_transfer then
    raise exception 'HG_USE_TRANSFER: the owner changes only through a transfer or claim' using errcode = '42501';
  end if;
  if v_me is not null and v_me is distinct from old.owner_id and not v_transfer
     and (new.visibility is distinct from old.visibility or new.farm_id is distinct from old.farm_id
          or new.photo_path is distinct from old.photo_path or new.sale_status is distinct from old.sale_status) then
    raise exception 'HG_OWNER_ONLY: only the owner can change visibility, farm, cover photo or sale status' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger animals_guard_owner before update on horsegpt.animals
  for each row execute function horsegpt.guard_animal_owner_fields();

-- Page history: every changed fact, with who, when and source (HRS-34).
create or replace function horsegpt.animals_log_history()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); k text;
  v_src text := coalesce(nullif(current_setting('horsegpt.change_source', true), ''), 'user');
  v_ref text := nullif(current_setting('horsegpt.change_ref', true), '');
begin
  if v_src not in ('user', 'registry', 'upload', 'web', 'producer', 'admin', 'transfer') then v_src := 'user'; end if;
  foreach k in array array['name', 'barn_name', 'species', 'breed', 'sex', 'color', 'foal_year', 'foaled_on', 'sire', 'dam',
    'markings', 'registry_ref', 'lives_at_text', 'lives_at_profile_id', 'jobs', 'sale_status', 'visibility', 'owner_id',
    'unnamed', 'farm_id', 'photo_path', 'hidden_at'] loop
    if o -> k is distinct from n -> k then
      insert into horsegpt.horse_revisions (animal_id, field, old_value, new_value, source, source_ref, changed_by)
      values (new.id, k, o ->> k, n ->> k, v_src, v_ref, (select auth.uid()));
    end if;
  end loop;
  return null;
end $$;
create trigger animals_history after update on horsegpt.animals
  for each row execute function horsegpt.animals_log_history();

-- Keep animals.registry_ref equal to the primary registry link (older code reads it).
create or replace function horsegpt.horse_links_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_animal uuid := coalesce(new.animal_id, old.animal_id);
begin
  perform set_config('horsegpt.change_source', 'registry', true);
  update horsegpt.animals a
     set registry_ref = (select l.registry_horse_id from horsegpt.horse_links l where l.animal_id = v_animal
                         order by l.is_primary desc, l.created_at limit 1)
   where a.id = v_animal
     and a.registry_ref is distinct from (select l.registry_horse_id from horsegpt.horse_links l where l.animal_id = v_animal
                                          order by l.is_primary desc, l.created_at limit 1);
  perform set_config('horsegpt.change_source', '', true);
  return null;
end $$;
create trigger horse_links_sync after insert or update or delete on horsegpt.horse_links
  for each row execute function horsegpt.horse_links_sync();

-- Events: start as drafts unless a producer; only producers publish; owner fixed; hide only by admin.
create or replace function horsegpt.guard_events()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' and not horsegpt.is_producer() then
      raise exception 'HG_NOT_PRODUCER: apply to be a producer before publishing events' using errcode = '42501';
    end if;
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() and (select count(*) from horsegpt.events e
        where e.owner_id = new.owner_id and e.created_at > now() - interval '1 day') >= 20 then
      raise exception 'HG_RATE_LIMIT: 20 a day; try again tomorrow' using errcode = '54000';
    end if;
  else
    if new.owner_id is distinct from old.owner_id then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if old.status = 'draft' and new.status <> 'draft' and not horsegpt.is_producer() then
      raise exception 'HG_NOT_PRODUCER: apply to be a producer before publishing events' using errcode = '42501';
    end if;
    if (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
       and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
      raise exception 'Only an admin can hide or show this' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger events_guard before insert or update on horsegpt.events
  for each row execute function horsegpt.guard_events();

-- Entries: the class must belong to the event and be open (runners may add late entries); fee copied from
-- the class; riders' limits; entrants change only their own notes/preferences or scratch.
create or replace function horsegpt.guard_entries()
returns trigger language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; e horsegpt.events%rowtype; v_runner boolean; v_n int;
begin
  select * into c from horsegpt.classes where id = new.class_id;
  select * into e from horsegpt.events where id = new.event_id;
  if c.event_id is distinct from new.event_id then
    raise exception 'HG_BAD_CLASS: that class is not in this event' using errcode = '22023';
  end if;
  v_runner := horsegpt.can_staff_event(new.event_id);
  if tg_op = 'INSERT' then
    if not v_runner then
      if e.status not in ('published', 'live') or c.status <> 'open'
         or (e.entries_open_at is not null and now() < e.entries_open_at)
         or (e.entries_close_at is not null and now() > e.entries_close_at) then
        raise exception 'HG_ENTRIES_CLOSED: entries are not open for this class' using errcode = '22023';
      end if;
      new.status := 'pending';
      new.back_number := null; new.draw_position := null; new.ride_at := null; new.drag_before := false;
      new.checked_in_at := null; new.scratched_at := null;
    end if;
    new.fee_cents := c.entry_fee_cents;
    if c.max_horses_per_rider is not null then
      select count(*) into v_n from horsegpt.entries x
      where x.class_id = new.class_id and x.status not in ('scratched', 'cancelled')
        and coalesce(x.rider_profile_id::text, x.entrant_id::text) = coalesce(new.rider_profile_id::text, new.entrant_id::text);
      if v_n >= c.max_horses_per_rider then
        raise exception 'HG_MAX_HORSES: % horses per rider in this class', c.max_horses_per_rider using errcode = '22023';
      end if;
    end if;
  else
    if new.event_id is distinct from old.event_id or new.class_id is distinct from old.class_id
       or new.entrant_id is distinct from old.entrant_id or new.fee_cents is distinct from old.fee_cents then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if not v_runner then
      if new.back_number is distinct from old.back_number or new.draw_position is distinct from old.draw_position
         or new.ride_at is distinct from old.ride_at or new.drag_before is distinct from old.drag_before
         or new.checked_in_at is distinct from old.checked_in_at
         or (new.status is distinct from old.status and not (new.status in ('scratched', 'cancelled')
             and old.status in ('pending', 'entered', 'paid'))) then
        raise exception 'HG_OFFICE_ONLY: only the show office can change that' using errcode = '42501';
      end if;
    end if;
    if new.status = 'scratched' and old.status <> 'scratched' then new.scratched_at := now(); end if;
    if new.status = 'checked_in' and old.status <> 'checked_in' then new.checked_in_at := now(); end if;
  end if;
  if new.partner_entry_id is not null and not exists (
      select 1 from horsegpt.entries p where p.id = new.partner_entry_id and p.class_id = new.class_id and p.id <> new.id) then
    raise exception 'HG_BAD_PARTNER: the partner must be entered in the same class' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger entries_guard before insert or update on horsegpt.entries
  for each row execute function horsegpt.guard_entries();

create or replace function horsegpt.guard_entry_extras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare x horsegpt.event_extras%rowtype;
begin
  select * into x from horsegpt.event_extras where id = new.event_extra_id;
  if x.event_id is distinct from new.event_id then
    raise exception 'HG_BAD_EXTRA: that extra is not offered at this event' using errcode = '22023';
  end if;
  if new.entry_id is not null and not exists (select 1 from horsegpt.entries en where en.id = new.entry_id
      and en.event_id = new.event_id and en.entrant_id = new.entrant_id) then
    raise exception 'HG_BAD_ENTRY: that entry is not yours at this event' using errcode = '22023';
  end if;
  new.price_cents := x.price_cents;
  return new;
end $$;
create trigger entry_extras_guard before insert or update on horsegpt.entry_extras
  for each row execute function horsegpt.guard_entry_extras();

create or replace function horsegpt.guard_stall_bookings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.can_staff_event(new.event_id) then return new; end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from horsegpt.events e where e.id = new.event_id and e.status in ('published', 'live')) then
      raise exception 'HG_EVENT_CLOSED: this event is not taking bookings' using errcode = '22023';
    end if;
    new.status := 'requested'; new.stall_label := null;
  elsif new.status is distinct from old.status and new.status <> 'cancelled'
     or new.stall_label is distinct from old.stall_label or new.event_id is distinct from old.event_id then
    raise exception 'HG_OFFICE_ONLY: only the show office can change that' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger stall_bookings_guard before insert or update on horsegpt.stall_bookings
  for each row execute function horsegpt.guard_stall_bookings();

-- Fix suggestions: 20 a day per member (admins: no limit).
create or replace function horsegpt.guard_data_fixes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() and (select count(*) from horsegpt.data_fixes f
      where f.reporter = new.reporter and f.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 a day; try again tomorrow' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger data_fixes_guard before insert on horsegpt.data_fixes
  for each row execute function horsegpt.guard_data_fixes();

-- ===========================================================================
-- 5. ROW-LEVEL SECURITY (enabled and forced on every new table)
-- ===========================================================================
do $$ declare t text; begin
  foreach t in array array['horse_links', 'animal_ties', 'animal_transfers', 'animal_photos', 'animal_parentage', 'pedigree_notes',
    'horse_revisions', 'data_fixes', 'stallion_details', 'breedings', 'planned_crosses', 'bloodline_watches', 'programs',
    'program_deadlines', 'program_enrollments', 'data_sources', 'suppressions', 'sale_results', 'sale_notes',
    'producer_applications', 'events', 'event_staff', 'classes', 'class_divisions', 'event_extras', 'entries', 'entry_extras',
    'stall_bookings', 'event_schedule', 'event_updates', 'event_sponsors', 'volunteer_shifts', 'event_rsvps', 'event_sanctions',
    'office_ledger', 'result_column_maps', 'result_uploads', 'result_upload_rows', 'results', 'result_payouts', 'standings',
    'app_runs', 'rider_claims', 'watches', 'show_day_plans', 'share_links'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
  end loop;
end $$;

-- animals: replaced to add the barn team ('team' visibility, tied people) and allowed editors.
drop policy animals_select on horsegpt.animals;
create policy animals_select on horsegpt.animals for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.can_view_animal(id));
drop policy animals_update on horsegpt.animals;
create policy animals_update on horsegpt.animals for update to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.can_edit_animal(id))
  with check (
    (owner_id = (select auth.uid())
     and (farm_id is null or exists (
       select 1 from horsegpt.profiles p
       where p.id = farm_id and p.owner_id = (select auth.uid()) and p.kind in ('farm', 'business')))
     and (lives_at_profile_id is null or horsegpt.can_view_profile(lives_at_profile_id)))
    or (owner_id <> (select auth.uid()) and horsegpt.can_edit_animal(id)
        and (lives_at_profile_id is null or horsegpt.can_view_profile(lives_at_profile_id))));

-- horse_links
create policy horse_links_select on horsegpt.horse_links for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy horse_links_insert on horsegpt.horse_links for insert to authenticated
  with check (horsegpt.can_edit_animal(animal_id) and created_by = (select auth.uid()));
create policy horse_links_update on horsegpt.horse_links for update to authenticated
  using (horsegpt.can_edit_animal(animal_id)) with check (horsegpt.can_edit_animal(animal_id));
create policy horse_links_delete on horsegpt.horse_links for delete to authenticated using (horsegpt.can_edit_animal(animal_id));

-- animal_ties: read when you can see the horse (private ties: only the two sides and managers), or it is your own tie.
-- Writes only through tie_add / tie_respond / tie_end / tie_set_permission.
create policy animal_ties_select on horsegpt.animal_ties for select to authenticated
  using (
    party_user_id = (select auth.uid()) or created_by = (select auth.uid())
    or (party_profile_id is not null and horsegpt.owns_profile(party_profile_id))
    or horsegpt.can_manage_animal(animal_id)
    or (visibility = 'members' and status in ('active', 'ended') and horsegpt.can_view_animal(animal_id)));

-- animal_transfers: the two sides, the horse's managers, admins.
create policy animal_transfers_select on horsegpt.animal_transfers for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()) or created_by = (select auth.uid())
         or horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin());

-- animal_photos
create policy animal_photos_select on horsegpt.animal_photos for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy animal_photos_insert on horsegpt.animal_photos for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and horsegpt.is_member()
              and (horsegpt.can_edit_animal(animal_id) or horsegpt.has_animal_tie(animal_id, array['media_manager', 'rider', 'trainer'])));
create policy animal_photos_update on horsegpt.animal_photos for update to authenticated
  using (uploaded_by = (select auth.uid()) or horsegpt.can_edit_animal(animal_id))
  with check (uploaded_by = (select auth.uid()) or horsegpt.can_edit_animal(animal_id));
create policy animal_photos_delete on horsegpt.animal_photos for delete to authenticated
  using (uploaded_by = (select auth.uid()) or horsegpt.can_manage_animal(animal_id));

-- animal_parentage
create policy animal_parentage_select on horsegpt.animal_parentage for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy animal_parentage_insert on horsegpt.animal_parentage for insert to authenticated
  with check (horsegpt.can_edit_animal(animal_id) and created_by = (select auth.uid())
              and (parent_animal_id is null or horsegpt.can_view_animal(parent_animal_id)));
create policy animal_parentage_update on horsegpt.animal_parentage for update to authenticated
  using (horsegpt.can_edit_animal(animal_id))
  with check (horsegpt.can_edit_animal(animal_id) and (parent_animal_id is null or horsegpt.can_view_animal(parent_animal_id)));
create policy animal_parentage_delete on horsegpt.animal_parentage for delete to authenticated using (horsegpt.can_edit_animal(animal_id));

-- pedigree_notes: author always; shared notes to members who can see the horse.
create policy pedigree_notes_select on horsegpt.pedigree_notes for select to authenticated
  using (author_id = (select auth.uid())
         or (visibility = 'members' and horsegpt.is_member() and not horsegpt.blocked_by_me(author_id)
             and (animal_id is null or horsegpt.can_view_animal(animal_id))));
create policy pedigree_notes_insert on horsegpt.pedigree_notes for insert to authenticated
  with check (author_id = (select auth.uid()) and horsegpt.is_member() and (animal_id is null or horsegpt.can_view_animal(animal_id)));
create policy pedigree_notes_update on horsegpt.pedigree_notes for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy pedigree_notes_delete on horsegpt.pedigree_notes for delete to authenticated using (author_id = (select auth.uid()));

-- horse_revisions: same as the horse; written by trigger only.
create policy horse_revisions_select on horsegpt.horse_revisions for select to authenticated
  using (horsegpt.can_view_animal(animal_id) or horsegpt.is_admin());

-- data_fixes: reporter, admins, and the horse's managers / event runners for their own targets.
create policy data_fixes_select on horsegpt.data_fixes for select to authenticated
  using (reporter = (select auth.uid()) or horsegpt.is_admin()
         or (target_kind = 'animal' and target_id ~ '^[0-9a-f-]{36}$' and horsegpt.can_manage_animal(target_id::uuid))
         or (target_kind = 'event' and target_id ~ '^[0-9a-f-]{36}$' and horsegpt.can_run_event(target_id::uuid)));
create policy data_fixes_insert on horsegpt.data_fixes for insert to authenticated
  with check (reporter = (select auth.uid()) and horsegpt.is_member());

-- stallion_details: readable with the horse; owner, managers/editors and the stallion manager write.
create policy stallion_details_select on horsegpt.stallion_details for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy stallion_details_insert on horsegpt.stallion_details for insert to authenticated
  with check ((horsegpt.can_edit_animal(animal_id) or horsegpt.has_animal_tie(animal_id, array['stallion_manager']))
              and (standing_at_profile_id is null or horsegpt.can_view_profile(standing_at_profile_id)));
create policy stallion_details_update on horsegpt.stallion_details for update to authenticated
  using (horsegpt.can_edit_animal(animal_id) or horsegpt.has_animal_tie(animal_id, array['stallion_manager']))
  with check ((horsegpt.can_edit_animal(animal_id) or horsegpt.has_animal_tie(animal_id, array['stallion_manager']))
              and (standing_at_profile_id is null or horsegpt.can_view_profile(standing_at_profile_id)));
create policy stallion_details_delete on horsegpt.stallion_details for delete to authenticated using (horsegpt.can_manage_animal(animal_id));

-- breedings: mare side and stallion side only.
create policy breedings_select on horsegpt.breedings for select to authenticated
  using (created_by = (select auth.uid())
         or (mare_animal_id is not null and horsegpt.can_edit_animal(mare_animal_id))
         or (stallion_animal_id is not null and (horsegpt.can_edit_animal(stallion_animal_id)
             or horsegpt.has_animal_tie(stallion_animal_id, array['stallion_manager', 'standing_location']))));
create policy breedings_insert on horsegpt.breedings for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.is_member()
    and ((mare_animal_id is not null and horsegpt.can_edit_animal(mare_animal_id))
      or (stallion_animal_id is not null and (horsegpt.can_edit_animal(stallion_animal_id)
          or horsegpt.has_animal_tie(stallion_animal_id, array['stallion_manager', 'standing_location']))))
    and (foal_animal_id is null or horsegpt.can_view_animal(foal_animal_id)));
create policy breedings_update on horsegpt.breedings for update to authenticated
  using (created_by = (select auth.uid())
         or (mare_animal_id is not null and horsegpt.can_edit_animal(mare_animal_id))
         or (stallion_animal_id is not null and (horsegpt.can_edit_animal(stallion_animal_id)
             or horsegpt.has_animal_tie(stallion_animal_id, array['stallion_manager', 'standing_location']))))
  with check ((foal_animal_id is null or horsegpt.can_view_animal(foal_animal_id))
    and ((mare_animal_id is not null and horsegpt.can_edit_animal(mare_animal_id))
      or (stallion_animal_id is not null and (horsegpt.can_edit_animal(stallion_animal_id)
          or horsegpt.has_animal_tie(stallion_animal_id, array['stallion_manager', 'standing_location'])))));
create policy breedings_delete on horsegpt.breedings for delete to authenticated
  using (created_by = (select auth.uid()) or (mare_animal_id is not null and horsegpt.can_manage_animal(mare_animal_id)));

-- planned_crosses, bloodline_watches, sale_notes, result_column_maps, watches, show_day_plans: owner only (plans: barn team reads).
create policy planned_crosses_all on horsegpt.planned_crosses for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy bloodline_watches_all on horsegpt.bloodline_watches for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy sale_notes_all on horsegpt.sale_notes for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy result_column_maps_select on horsegpt.result_column_maps for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
create policy result_column_maps_write on horsegpt.result_column_maps for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy result_column_maps_update on horsegpt.result_column_maps for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy result_column_maps_delete on horsegpt.result_column_maps for delete to authenticated using (owner_id = (select auth.uid()));
create policy watches_all on horsegpt.watches for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
    and (animal_id is null or horsegpt.can_view_animal(animal_id))
    and (event_id is null or horsegpt.can_view_event(event_id))
    and (profile_id is null or horsegpt.can_view_profile(profile_id)));
create policy show_day_plans_select on horsegpt.show_day_plans for select to authenticated
  using (owner_id = (select auth.uid()) or (animal_id is not null and horsegpt.has_animal_tie(animal_id)));
create policy show_day_plans_insert on horsegpt.show_day_plans for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
    and (animal_id is null or horsegpt.can_enter_animal(animal_id))
    and (entry_id is null or exists (select 1 from horsegpt.entries en where en.id = entry_id)));
create policy show_day_plans_update on horsegpt.show_day_plans for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and (animal_id is null or horsegpt.can_enter_animal(animal_id)));
create policy show_day_plans_delete on horsegpt.show_day_plans for delete to authenticated using (owner_id = (select auth.uid()));
create policy share_links_select on horsegpt.share_links for select to authenticated using (created_by = (select auth.uid()));

-- programs, deadlines, data_sources: members read; admins write.
create policy programs_select on horsegpt.programs for select to authenticated using (horsegpt.is_member());
create policy programs_admin on horsegpt.programs for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy program_deadlines_select on horsegpt.program_deadlines for select to authenticated using (horsegpt.is_member());
create policy program_deadlines_admin on horsegpt.program_deadlines for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy data_sources_select on horsegpt.data_sources for select to authenticated using (horsegpt.is_member());
create policy data_sources_admin on horsegpt.data_sources for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy suppressions_admin on horsegpt.suppressions for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());

-- program_enrollments: with the horse; editors write.
create policy program_enrollments_select on horsegpt.program_enrollments for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy program_enrollments_insert on horsegpt.program_enrollments for insert to authenticated
  with check (horsegpt.can_edit_animal(animal_id) and created_by = (select auth.uid()));
create policy program_enrollments_update on horsegpt.program_enrollments for update to authenticated
  using (horsegpt.can_edit_animal(animal_id)) with check (horsegpt.can_edit_animal(animal_id));
create policy program_enrollments_delete on horsegpt.program_enrollments for delete to authenticated using (horsegpt.can_edit_animal(animal_id));

-- sale_results: members read released sources; admins write.
create policy sale_results_select on horsegpt.sale_results for select to authenticated
  using (horsegpt.is_admin() or (horsegpt.is_member()
    and (data_source_id is null or exists (select 1 from horsegpt.data_sources d where d.id = data_source_id and d.released and not d.killed))
    and not horsegpt.is_suppressed('horse_name', horse_name)
    and (animal_id is null or horsegpt.can_view_animal(animal_id))));
create policy sale_results_admin on horsegpt.sale_results for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());

-- producer_applications
create policy producer_applications_select on horsegpt.producer_applications for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());
create policy producer_applications_insert on horsegpt.producer_applications for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member() and (profile_id is null or horsegpt.owns_profile(profile_id)));

-- events
create policy events_select on horsegpt.events for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.can_view_event(id));
create policy events_insert on horsegpt.events for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
              and (producer_profile_id is null or horsegpt.owns_profile(producer_profile_id)));
create policy events_update on horsegpt.events for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (producer_profile_id is null or horsegpt.owns_profile(producer_profile_id)));
create policy events_delete on horsegpt.events for delete to authenticated using (owner_id = (select auth.uid()) and status = 'draft');

-- event_staff: event owner manages; staff see the list for their events.
create policy event_staff_select on horsegpt.event_staff for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.can_staff_event(event_id));
create policy event_staff_insert on horsegpt.event_staff for insert to authenticated
  with check (exists (select 1 from horsegpt.events e where e.id = event_id and e.owner_id = (select auth.uid()))
              and horsegpt.is_account(user_id));
create policy event_staff_delete on horsegpt.event_staff for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.events e where e.id = event_id and e.owner_id = (select auth.uid())));

-- Event-owned public parts: classes, divisions, extras, schedule, sponsors: viewers read; runners write.
create policy classes_select on horsegpt.classes for select to authenticated using (horsegpt.can_view_event(event_id));
create policy classes_write on horsegpt.classes for insert to authenticated with check (horsegpt.can_run_event(event_id));
create policy classes_update on horsegpt.classes for update to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy classes_delete on horsegpt.classes for delete to authenticated using (horsegpt.can_run_event(event_id));
create policy class_divisions_select on horsegpt.class_divisions for select to authenticated
  using (exists (select 1 from horsegpt.classes c where c.id = class_id and horsegpt.can_view_event(c.event_id)));
create policy class_divisions_write on horsegpt.class_divisions for all to authenticated
  using (exists (select 1 from horsegpt.classes c where c.id = class_id and horsegpt.can_run_event(c.event_id)))
  with check (exists (select 1 from horsegpt.classes c where c.id = class_id and horsegpt.can_run_event(c.event_id)));
create policy event_extras_select on horsegpt.event_extras for select to authenticated using (horsegpt.can_view_event(event_id));
create policy event_extras_write on horsegpt.event_extras for all to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy event_schedule_select on horsegpt.event_schedule for select to authenticated using (horsegpt.can_view_event(event_id));
create policy event_schedule_write on horsegpt.event_schedule for all to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy event_sponsors_select on horsegpt.event_sponsors for select to authenticated using (horsegpt.can_view_event(event_id));
create policy event_sponsors_write on horsegpt.event_sponsors for all to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy event_updates_select on horsegpt.event_updates for select to authenticated using (horsegpt.can_view_event(event_id));
create policy event_updates_insert on horsegpt.event_updates for insert to authenticated
  with check (horsegpt.can_staff_event(event_id) and created_by = (select auth.uid()));
create policy event_sanctions_all on horsegpt.event_sanctions for all to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy office_ledger_select on horsegpt.office_ledger for select to authenticated using (horsegpt.can_run_event(event_id));
create policy office_ledger_insert on horsegpt.office_ledger for insert to authenticated
  with check (horsegpt.can_run_event(event_id) and recorded_by = (select auth.uid()));

-- volunteer_shifts: runners manage; members see open shifts of events they can see; volunteers see their own.
create policy volunteer_shifts_select on horsegpt.volunteer_shifts for select to authenticated
  using (volunteer_id = (select auth.uid()) or horsegpt.can_staff_event(event_id)
         or (volunteer_id is null and horsegpt.can_view_event(event_id)));
create policy volunteer_shifts_write on horsegpt.volunteer_shifts for insert to authenticated with check (horsegpt.can_run_event(event_id));
create policy volunteer_shifts_update on horsegpt.volunteer_shifts for update to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy volunteer_shifts_delete on horsegpt.volunteer_shifts for delete to authenticated using (horsegpt.can_run_event(event_id));

-- event_rsvps: own rows; runners read.
create policy event_rsvps_select on horsegpt.event_rsvps for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.can_staff_event(event_id));
create policy event_rsvps_insert on horsegpt.event_rsvps for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.can_view_event(event_id));
create policy event_rsvps_update on horsegpt.event_rsvps for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy event_rsvps_delete on horsegpt.event_rsvps for delete to authenticated using (user_id = (select auth.uid()));

-- entries: entrant, the rider page owner (parent for a child), the horse's editors, event staff, admins.
create policy entries_select on horsegpt.entries for select to authenticated
  using (entrant_id = (select auth.uid())
         or (rider_profile_id is not null and horsegpt.owns_profile(rider_profile_id))
         or (animal_id is not null and horsegpt.can_edit_animal(animal_id))
         or horsegpt.can_staff_event(event_id));
create policy entries_insert on horsegpt.entries for insert to authenticated
  with check (entrant_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.can_view_event(event_id)
              and (rider_profile_id is null or horsegpt.owns_profile(rider_profile_id))
              and (animal_id is null or horsegpt.can_enter_animal(animal_id)));
create policy entries_update on horsegpt.entries for update to authenticated
  using (entrant_id = (select auth.uid()) or horsegpt.can_staff_event(event_id))
  with check ((entrant_id = (select auth.uid()) or horsegpt.can_staff_event(event_id))
              and (rider_profile_id is null or horsegpt.owns_profile(rider_profile_id) or horsegpt.can_staff_event(event_id)));

create policy entry_extras_select on horsegpt.entry_extras for select to authenticated
  using (entrant_id = (select auth.uid()) or horsegpt.can_staff_event(event_id));
create policy entry_extras_insert on horsegpt.entry_extras for insert to authenticated
  with check (entrant_id = (select auth.uid()) and horsegpt.can_view_event(event_id));
create policy entry_extras_delete on horsegpt.entry_extras for delete to authenticated
  using (entrant_id = (select auth.uid()) or horsegpt.can_run_event(event_id));

create policy stall_bookings_select on horsegpt.stall_bookings for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.can_staff_event(event_id));
create policy stall_bookings_insert on horsegpt.stall_bookings for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.can_view_event(event_id)
              and (animal_id is null or horsegpt.can_enter_animal(animal_id)));
create policy stall_bookings_update on horsegpt.stall_bookings for update to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.can_staff_event(event_id))
  with check (owner_id = (select auth.uid()) or horsegpt.can_staff_event(event_id));

-- result_uploads and rows: uploader, event runners, admins. Status changes only through functions.
create policy result_uploads_select on horsegpt.result_uploads for select to authenticated
  using (uploaded_by = (select auth.uid()) or horsegpt.is_admin() or (event_id is not null and horsegpt.can_run_event(event_id)));
create policy result_uploads_insert on horsegpt.result_uploads for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and horsegpt.is_member()
              and (horsegpt.is_admin() or (event_id is not null and horsegpt.can_run_event(event_id)))
              and (org_profile_id is null or horsegpt.owns_profile(org_profile_id)));
create policy result_uploads_update on horsegpt.result_uploads for update to authenticated
  using (uploaded_by = (select auth.uid()) and status = 'uploaded')
  with check (uploaded_by = (select auth.uid()) and status = 'uploaded');
create policy result_uploads_delete on horsegpt.result_uploads for delete to authenticated
  using (uploaded_by = (select auth.uid()) and status in ('uploaded', 'rejected'));
create policy result_upload_rows_select on horsegpt.result_upload_rows for select to authenticated
  using (exists (select 1 from horsegpt.result_uploads u where u.id = upload_id));
create policy result_upload_rows_write on horsegpt.result_upload_rows for all to authenticated
  using (exists (select 1 from horsegpt.result_uploads u where u.id = upload_id and u.status = 'uploaded'
                 and (u.uploaded_by = (select auth.uid()) or horsegpt.is_admin())))
  with check (exists (select 1 from horsegpt.result_uploads u where u.id = upload_id and u.status = 'uploaded'
                      and (u.uploaded_by = (select auth.uid()) or horsegpt.is_admin())));

-- results: event runners and admins see all (revoked stubs too); members see released, switched-on, unsuppressed
-- results whose rider page privacy allows; the rider page owner and the horse's editors see their own.
create policy results_select on horsegpt.results for select to authenticated
  using (horsegpt.can_run_event(event_id)
         or (status in ('unofficial', 'official', 'corrected')
             and (horsegpt.result_public_ok(id, event_id, class_id, data_source_id, rider_profile_id, rider_opt_in,
                                            rider_name, horse_name, animal_id, registry_horse_id)
                  or (rider_profile_id is not null and horsegpt.owns_profile(rider_profile_id))
                  or (animal_id is not null and horsegpt.can_edit_animal(animal_id)))));
create policy result_payouts_select on horsegpt.result_payouts for select to authenticated
  using (exists (select 1 from horsegpt.results r where r.id = result_id));

-- standings: members read released sources (rider page privacy and suppressions apply); admins write.
create policy standings_select on horsegpt.standings for select to authenticated
  using (horsegpt.is_admin() or (horsegpt.is_member()
    and (data_source_id is null or exists (select 1 from horsegpt.data_sources d where d.id = data_source_id and d.released and not d.killed))
    and horsegpt.rider_visible(rider_profile_id)
    and not horsegpt.is_suppressed('rider_name', rider_name) and not horsegpt.is_suppressed('horse_name', horse_name)
    and not horsegpt.is_suppressed('rider_profile', rider_profile_id::text)));
create policy standings_admin on horsegpt.standings for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());

-- app_runs: private to the rider by default; 'team' = the horse's barn team; 'members' = members (rider page privacy applies).
create policy app_runs_select on horsegpt.app_runs for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin()
         or (rider_profile_id is not null and horsegpt.owns_profile(rider_profile_id))
         or (visibility = 'team' and animal_id is not null and horsegpt.has_animal_tie(animal_id))
         or (visibility = 'members' and horsegpt.is_member() and not horsegpt.blocked_by_me(owner_id)
             and horsegpt.rider_visible(rider_profile_id) and (animal_id is null or horsegpt.can_view_animal(animal_id)))
         or (verification = 'pending' and event_id is not null and horsegpt.can_run_event(event_id)));
create policy app_runs_insert on horsegpt.app_runs for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
              and (rider_profile_id is null or horsegpt.owns_profile(rider_profile_id))
              and (animal_id is null or horsegpt.can_enter_animal(animal_id)));
create policy app_runs_update on horsegpt.app_runs for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (rider_profile_id is null or horsegpt.owns_profile(rider_profile_id))
              and (animal_id is null or horsegpt.can_enter_animal(animal_id)));
create policy app_runs_delete on horsegpt.app_runs for delete to authenticated using (owner_id = (select auth.uid()));

-- rider_claims: claimer and admins.
create policy rider_claims_select on horsegpt.rider_claims for select to authenticated
  using (claimer = (select auth.uid()) or horsegpt.is_admin());
create policy rider_claims_insert on horsegpt.rider_claims for insert to authenticated
  with check (claimer = (select auth.uid()) and horsegpt.is_member() and horsegpt.owns_profile(rider_profile_id));

-- ===========================================================================
-- 6. HORSE FUNCTIONS (RPCs)
-- ===========================================================================

-- Internal: move a horse to a new owner. The seller keeps a dated 'owned until' tie (HRS-22).
create or replace function horsegpt._animal_do_transfer(p_animal uuid, p_to uuid, p_date date, p_ref text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_old uuid; v_date date := coalesce(p_date, current_date);
begin
  select owner_id into v_old from horsegpt.animals where id = p_animal for update;
  if not found then raise exception 'HG_NOT_FOUND: horse not found' using errcode = '22023'; end if;
  if v_old = p_to then return; end if;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_to and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER: the new owner must be an active member' using errcode = '22023';
  end if;
  perform set_config('horsegpt.allow_transfer', 'on', true);
  perform set_config('horsegpt.change_source', 'transfer', true);
  perform set_config('horsegpt.change_ref', coalesce(p_ref, ''), true);
  update horsegpt.animals set owner_id = p_to, farm_id = null, photo_path = null, sale_status = 'not_for_sale' where id = p_animal;
  update horsegpt.animal_ties set status = 'ended', end_date = greatest(coalesce(start_date, v_date), v_date)
   where animal_id = p_animal and role = 'owner' and party_user_id = v_old and status = 'active';
  insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, source_ref, created_by, responded_at)
  values (p_animal, p_to, 'owner', 'manage', 'active', v_date, 'transfer', p_ref, p_to, now());
  perform set_config('horsegpt.allow_transfer', 'off', true);
  perform set_config('horsegpt.change_source', '', true);
  perform set_config('horsegpt.change_ref', '', true);
end $$;

-- 'Add to my horses' from a registry horse (HRS-06): links the registry id, nothing is copied but the name the
-- member typed or picked. If the registry horse already has a page, an owner is told to claim it; other roles
-- get a tie request on the existing page.
create or replace function horsegpt.horse_add_from_registry(
  p_registry_id text, p_name text, p_role text default 'owner', p_breed text default null, p_sex text default null,
  p_color text default null, p_foal_year int default null, p_visibility text default 'members')
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_existing uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_registry_id is null or btrim(p_registry_id) = '' then raise exception 'HG_BAD_INPUT: registry id needed' using errcode = '22023'; end if;
  if p_role not in ('owner', 'co_owner', 'breeder', 'rider', 'trainer', 'lessee', 'nominator', 'stallion_manager', 'media_manager', 'barn_manager', 'agent', 'other') then
    raise exception 'HG_BAD_ROLE: unknown role' using errcode = '22023';
  end if;
  select l.animal_id into v_existing from horsegpt.horse_links l where l.registry_horse_id = btrim(p_registry_id);
  if v_existing is not null then
    if exists (select 1 from horsegpt.animals a where a.id = v_existing and a.owner_id = v_me) then return v_existing; end if;
    if p_role = 'owner' then
      raise exception 'HG_ALREADY_LINKED: this horse already has a HorseGPT page; claim it instead' using errcode = '23505';
    end if;
    perform horsegpt.tie_add(v_existing, p_role, v_me, null, 'view', current_date, 'members', 'registry', btrim(p_registry_id));
    return v_existing;
  end if;
  insert into horsegpt.animals (owner_id, name, breed, sex, color, foal_year, visibility)
  values (v_me, btrim(p_name), p_breed, p_sex, p_color, p_foal_year,
          case when p_visibility in ('members', 'team', 'private') then p_visibility else 'members' end)
  returning id into v_id;
  insert into horsegpt.horse_links (animal_id, registry_horse_id, is_primary, matched_by, created_by)
  values (v_id, btrim(p_registry_id), true, 'user', v_me);
  if p_role <> 'owner' then
    -- the member holds the page until the owner claims it; their own tie shows their real role
    update horsegpt.animal_ties set role = p_role where animal_id = v_id and party_user_id = v_me and role = 'owner';
  end if;
  return v_id;
end $$;

-- Which of these registry horses already have a HorseGPT page the member can see.
create or replace function horsegpt.registry_link_lookup(p_ids text[])
returns table (registry_horse_id text, animal_id uuid)
language sql stable set search_path = '' as $$
  select l.registry_horse_id, l.animal_id from horsegpt.horse_links l where l.registry_horse_id = any (p_ids) limit 500;
$$;

-- Ties (HRS-21): a manager adds a tie (the other side accepts), or a member asks to be tied (a manager accepts).
create or replace function horsegpt.tie_add(
  p_animal uuid, p_role text, p_party_user uuid default null, p_party_profile uuid default null,
  p_permission text default 'view', p_start date default null, p_visibility text default 'members',
  p_source text default 'user', p_source_ref text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_mgr boolean; v_owner boolean; v_self boolean; v_perm text := coalesce(p_permission, 'view'); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_role is null or p_role = 'owner' or p_role not in ('co_owner', 'breeder', 'rider', 'trainer', 'lessee', 'lessor', 'nominator',
      'stallion_manager', 'standing_location', 'lives_at', 'media_manager', 'barn_manager', 'agent', 'other') then
    raise exception 'HG_BAD_ROLE: pick a role (owners change through a transfer)' using errcode = '22023';
  end if;
  if v_perm not in ('view', 'edit', 'manage') then raise exception 'HG_BAD_PERMISSION' using errcode = '22023'; end if;
  if num_nonnulls(p_party_user, p_party_profile) <> 1 then
    raise exception 'HG_BAD_PARTY: tie a member or a page (a name alone ties nothing)' using errcode = '22023';
  end if;
  if p_party_user is not null and not horsegpt.is_account(p_party_user) then
    raise exception 'HG_NOT_FOUND: member not found' using errcode = '22023';
  end if;
  if p_party_profile is not null and not horsegpt.can_view_profile(p_party_profile) then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  v_owner := exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me);
  v_mgr := horsegpt.can_manage_animal(p_animal);
  v_self := p_party_user = v_me or (p_party_profile is not null and horsegpt.owns_profile(p_party_profile));
  if not v_mgr and not (v_self and horsegpt.can_view_animal(p_animal)) then
    raise exception 'HG_NOT_ALLOWED: only the horse''s owner or managers can tie other people' using errcode = '42501';
  end if;
  if not v_mgr then v_perm := 'view'; end if; -- people asking to be tied get view; a manager can raise it later
  if v_perm = 'manage' and not v_owner then raise exception 'HG_OWNER_ONLY: only the owner can give manage rights' using errcode = '42501'; end if;
  insert into horsegpt.animal_ties (animal_id, party_user_id, party_profile_id, role, permission, status, start_date, source, source_ref,
                                    visibility, created_by, responded_at)
  values (p_animal, p_party_user, p_party_profile, p_role, v_perm,
          case when v_mgr and v_self then 'active' else 'pending' end,
          coalesce(p_start, current_date),
          case when p_source in ('user', 'registry', 'upload', 'admin') then p_source else 'user' end,
          left(p_source_ref, 200), case when p_visibility = 'private' then 'private' else 'members' end, v_me,
          case when v_mgr and v_self then now() end)
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.tie_respond(p_tie uuid, p_accept boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.animal_ties%rowtype; v_party_owner uuid; v_self_request boolean; v_ok boolean;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_ties where id = p_tie for update;
  if not found or t.status <> 'pending' then raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023'; end if;
  select p.owner_id into v_party_owner from horsegpt.profiles p where p.id = t.party_profile_id;
  v_self_request := coalesce(t.created_by = coalesce(t.party_user_id, v_party_owner), false);
  if v_self_request then
    v_ok := horsegpt.can_manage_animal(t.animal_id);
  else
    v_ok := coalesce(t.party_user_id = (select auth.uid()), false) or coalesce(v_party_owner = (select auth.uid()), false);
  end if;
  if not v_ok then raise exception 'HG_NOT_ALLOWED: this request is not yours to answer' using errcode = '42501'; end if;
  update horsegpt.animal_ties
     set status = case when p_accept then 'active' else 'declined' end, responded_at = now(),
         start_date = case when p_accept then coalesce(start_date, current_date) else start_date end
   where id = p_tie;
  return case when p_accept then 'active' else 'declined' end;
end $$;

create or replace function horsegpt.tie_end(p_tie uuid, p_end date default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.animal_ties%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_ties where id = p_tie for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if t.role = 'owner' then raise exception 'HG_USE_TRANSFER: the owner tie ends through a transfer' using errcode = '42501'; end if;
  if not (horsegpt.can_manage_animal(t.animal_id) or t.party_user_id = (select auth.uid())
          or (t.party_profile_id is not null and horsegpt.owns_profile(t.party_profile_id))) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  update horsegpt.animal_ties
     set status = case when status = 'pending' then 'declined' else 'ended' end,
         end_date = greatest(coalesce(p_end, current_date), coalesce(start_date, coalesce(p_end, current_date)))
   where id = p_tie;
end $$;

create or replace function horsegpt.tie_set_permission(p_tie uuid, p_permission text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.animal_ties%rowtype;
begin
  select * into t from horsegpt.animal_ties where id = p_tie for update;
  if not found or not horsegpt.can_manage_animal(t.animal_id) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if t.role = 'owner' then raise exception 'HG_NOT_ALLOWED: the owner tie keeps manage rights' using errcode = '42501'; end if;
  if p_permission not in ('view', 'edit', 'manage') then raise exception 'HG_BAD_PERMISSION' using errcode = '22023'; end if;
  if p_permission = 'manage' and not exists (select 1 from horsegpt.animals a where a.id = t.animal_id and a.owner_id = (select auth.uid())) then
    raise exception 'HG_OWNER_ONLY: only the owner can give manage rights' using errcode = '42501';
  end if;
  update horsegpt.animal_ties set permission = p_permission where id = p_tie;
end $$;

-- Sell / hand over (HRS-22): the owner offers the horse to a member, or (no member given) gets a one-time code.
create or replace function horsegpt.animal_transfer_offer(p_animal uuid, p_to_user uuid default null,
  p_sale_date date default null, p_note text default null)
returns table (transfer_id uuid, code text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid; v_code text;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
    raise exception 'HG_OWNER_ONLY: only the owner can hand over a horse' using errcode = '42501';
  end if;
  if p_to_user is not null and (p_to_user = v_me or not horsegpt.is_account(p_to_user)) then
    raise exception 'HG_NOT_FOUND: pick another member' using errcode = '22023';
  end if;
  insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, sale_date, note, created_by)
  values (p_animal, 'offer', v_me, p_to_user, p_sale_date, left(p_note, 1000), v_me)
  returning id into v_id;
  if p_to_user is null then
    v_code := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', '-_');
    insert into horsegpt_lockbox.transfer_codes (transfer_id, code_hash)
    values (v_id, encode(extensions.digest(v_code, 'sha256'), 'hex'));
  end if;
  return query select v_id, v_code;
end $$;

-- 'This is my horse' with proof (HRS-23). Proof is a file in the claimer's folder of the private result-files bucket
-- or an Uploads-area upload id. The current owner accepts, or an admin approves.
create or replace function horsegpt.animal_claim(p_animal uuid, p_proof_path text default null,
  p_proof_upload_id uuid default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = p_animal;
  if v_owner is null then raise exception 'HG_NOT_FOUND: horse not found' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_ALREADY_OWNER: this horse is already yours' using errcode = '22023'; end if;
  if p_proof_path is not null and p_proof_path not like v_me::text || '/%' then
    raise exception 'HG_BAD_PROOF: proof must be your own upload' using errcode = '22023';
  end if;
  if p_proof_path is null and p_proof_upload_id is null then
    raise exception 'HG_PROOF_NEEDED: add papers or another proof' using errcode = '22023';
  end if;
  insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, proof_path, proof_upload_id, note, created_by)
  values (p_animal, 'claim', v_owner, v_me, p_proof_path, p_proof_upload_id, left(p_note, 1000), v_me)
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.animal_claim_with_code(p_code text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); t horsegpt.animal_transfers%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select tr.* into t from horsegpt_lockbox.transfer_codes c join horsegpt.animal_transfers tr on tr.id = c.transfer_id
   where c.code_hash = encode(extensions.digest(coalesce(p_code, ''), 'sha256'), 'hex') and c.used_at is null
   for update of tr;
  if not found or t.status <> 'pending' or t.kind <> 'offer' then
    raise exception 'HG_BAD_CODE: that code is used, cancelled or wrong' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.animals a where a.id = t.animal_id and a.owner_id = t.from_user) then
    raise exception 'HG_BAD_CODE: the horse changed hands since this code was made' using errcode = '22023';
  end if;
  if t.from_user = v_me then raise exception 'HG_ALREADY_OWNER: this horse is already yours' using errcode = '22023'; end if;
  update horsegpt_lockbox.transfer_codes set used_at = now() where transfer_id = t.id;
  update horsegpt.animal_transfers set to_user = v_me, status = 'accepted', decided_by = v_me, decided_at = now() where id = t.id;
  perform horsegpt._animal_do_transfer(t.animal_id, v_me, coalesce(t.sale_date, current_date), 'transfer:' || t.id);
  return t.animal_id;
end $$;

create or replace function horsegpt.animal_transfer_respond(p_transfer uuid, p_accept boolean, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); t horsegpt.animal_transfers%rowtype; v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_transfers where id = p_transfer for update;
  if not found or t.status <> 'pending' then raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = t.animal_id;
  if (t.kind = 'offer' and t.to_user is distinct from v_me) or (t.kind = 'claim' and v_owner is distinct from v_me) then
    raise exception 'HG_NOT_ALLOWED: this request is not yours to answer' using errcode = '42501';
  end if;
  if t.kind = 'offer' and v_owner is distinct from t.from_user then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    raise exception 'HG_STALE: the horse changed hands since this offer' using errcode = '22023';
  end if;
  update horsegpt.animal_transfers
     set status = case when p_accept then 'accepted' else 'declined' end, decided_by = v_me, decided_at = now(),
         decision_note = left(p_note, 500)
   where id = t.id;
  if p_accept then
    perform horsegpt._animal_do_transfer(t.animal_id, t.to_user, coalesce(t.sale_date, current_date), 'transfer:' || t.id);
  end if;
  return case when p_accept then 'accepted' else 'declined' end;
end $$;

create or replace function horsegpt.animal_transfer_cancel(p_transfer uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.animal_transfers set status = 'cancelled', decided_at = now()
   where id = p_transfer and status = 'pending' and created_by = (select auth.uid());
  if not found then raise exception 'HG_NOT_PENDING: nothing to cancel' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.admin_decide_claim(p_transfer uuid, p_approve boolean, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.animal_transfers%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide claims' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_transfers where id = p_transfer for update;
  if not found or t.status <> 'pending' or t.kind <> 'claim' then raise exception 'HG_NOT_PENDING' using errcode = '22023'; end if;
  update horsegpt.animal_transfers
     set status = case when p_approve then 'approved' else 'rejected' end, decided_by = (select auth.uid()), decided_at = now(),
         decision_note = left(p_note, 500)
   where id = t.id;
  if p_approve then
    perform horsegpt._animal_do_transfer(t.animal_id, t.to_user, current_date, 'claim:' || t.id);
  end if;
  return case when p_approve then 'approved' else 'rejected' end;
end $$;

-- Microchip / tattoo / registration numbers (HRS-36): editors add and read them; members see registration
-- numbers only (PRD pick); microchips never leave for anyone but the horse's editors.
create or replace function horsegpt.animal_identifier_add(p_animal uuid, p_kind text, p_value text, p_registry text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.can_edit_animal(p_animal) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.animal_identifiers (animal_id, kind, registry, value, created_by)
  values (p_animal, p_kind, nullif(btrim(p_registry), ''), btrim(p_value), (select auth.uid()))
  on conflict do nothing
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.animal_identifier_remove(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_animal uuid;
begin
  select animal_id into v_animal from horsegpt_lockbox.animal_identifiers where id = p_id;
  if v_animal is null or not horsegpt.can_edit_animal(v_animal) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  delete from horsegpt_lockbox.animal_identifiers where id = p_id;
end $$;

create or replace function horsegpt.animal_identifiers(p_animal uuid)
returns table (id uuid, kind text, registry text, value text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.kind, i.registry, i.value from horsegpt_lockbox.animal_identifiers i
  where i.animal_id = p_animal
    and (horsegpt.can_edit_animal(p_animal) or (i.kind = 'registration' and horsegpt.can_view_animal(p_animal)))
  order by i.kind, i.created_at;
$$;

-- Find a horse in HorseGPT records by microchip or another number; only horses the member can see; the number itself is not returned.
create or replace function horsegpt.animal_find_by_number(p_value text)
returns table (animal_id uuid, name text, kind text)
language sql stable security definer set search_path = '' as $$
  select distinct a.id, a.name, i.kind
  from horsegpt_lockbox.animal_identifiers i join horsegpt.animals a on a.id = i.animal_id
  where i.value_norm = upper(regexp_replace(coalesce(p_value, ''), '[^A-Za-z0-9]', '', 'g'))
    and char_length(coalesce(p_value, '')) >= 4 and horsegpt.can_view_animal(a.id)
  limit 10;
$$;

-- Admin review of fixes and merge suggestions (never auto-merged).
create or replace function horsegpt.admin_review_fix(p_fix uuid, p_status text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can review fixes' using errcode = '42501'; end if;
  if p_status not in ('accepted', 'rejected', 'done') then raise exception 'HG_BAD_STATUS' using errcode = '22023'; end if;
  update horsegpt.data_fixes set status = p_status, reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = left(p_note, 500)
   where id = p_fix;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
end $$;

-- Share links (HRS-16, RES-12, RES-64).
create or replace function horsegpt.share_link_create(p_kind text, p_target text, p_days int default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_ok boolean := false; v_token text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind in ('pedigree', 'horse') then
    v_ok := (p_target ~ '^[0-9a-f-]{36}$' and horsegpt.can_view_animal(p_target::uuid))
         or (p_kind = 'pedigree' and p_target !~ '^[0-9a-f-]{36}$' and char_length(p_target) between 1 and 80);
  elsif p_kind = 'event' then
    v_ok := p_target ~ '^[0-9a-f-]{36}$' and horsegpt.can_view_event(p_target::uuid);
  elsif p_kind = 'class_results' then
    v_ok := p_target ~ '^[0-9a-f-]{36}$' and exists (select 1 from horsegpt.classes c where c.id = p_target::uuid and horsegpt.can_view_event(c.event_id));
  end if;
  if not v_ok then raise exception 'HG_NOT_ALLOWED: nothing to share' using errcode = '42501'; end if;
  insert into horsegpt.share_links (kind, target_id, created_by, expires_at)
  values (p_kind, p_target, (select auth.uid()), case when p_days is not null then now() + make_interval(days => greatest(1, least(p_days, 3650))) end)
  returning token into v_token;
  return v_token;
end $$;

create or replace function horsegpt.share_link_revoke(p_id uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.share_links set revoked_at = now() where id = p_id and created_by = (select auth.uid()) and revoked_at is null;
$$;

-- Server only (service role): what a share token points at.
create or replace function horsegpt.share_link_resolve(p_token text)
returns table (kind text, target_id text)
language sql stable security definer set search_path = '' as $$
  select s.kind, s.target_id from horsegpt.share_links s
  where s.token = p_token and s.revoked_at is null and (s.expires_at is null or s.expires_at > now());
$$;

-- My horses with my role and in-foal status (HRS-28, HRS-29), and counts by job.
create or replace function horsegpt.my_horses()
returns table (id uuid, name text, barn_name text, unnamed boolean, species text, breed text, sex text, color text, foal_year int,
               jobs text[], sale_status text, lives_at_text text, lives_at_profile_id uuid, photo_path text, registry_ref text,
               visibility text, my_role text, in_foal boolean)
language sql stable set search_path = '' as $$
  select a.id, a.name, a.barn_name, a.unnamed, a.species, a.breed, a.sex, a.color, a.foal_year, a.jobs, a.sale_status,
         a.lives_at_text, a.lives_at_profile_id, a.photo_path, a.registry_ref, a.visibility,
         case when a.owner_id = (select auth.uid()) then 'owner' else (
           select string_agg(distinct t.role, ',') from horsegpt.animal_ties t
           where t.animal_id = a.id and t.status = 'active' and t.party_user_id = (select auth.uid())) end,
         exists (select 1 from horsegpt.breedings b where b.mare_animal_id = a.id and b.status = 'in_foal')
  from horsegpt.animals a
  where a.owner_id = (select auth.uid()) or horsegpt.has_animal_tie(a.id)
  order by lower(a.name);
$$;

create or replace function horsegpt.my_horse_groups()
returns table (grp text, horses int)
language sql stable set search_path = '' as $$
  select j, count(*)::int from (select unnest(h.jobs) j from horsegpt.my_horses() h) x group by j
  union all
  select 'in_foal', count(*)::int from horsegpt.my_horses() h where h.in_foal
  union all
  select 'all', count(*)::int from horsegpt.my_horses() h;
$$;

-- HorseGPT-side horse search (HRS-05; registry search runs on the server).
create or replace function horsegpt.animal_search(p_q text, p_limit int default 20)
returns table (id uuid, name text, barn_name text, unnamed boolean, breed text, sex text, color text, foal_year int, sire text, dam text,
               registry_ref text, photo_path text)
language sql stable set search_path = '' as $$
  select a.id, a.name, a.barn_name, a.unnamed, a.breed, a.sex, a.color, a.foal_year, a.sire, a.dam, a.registry_ref, a.photo_path
  from horsegpt.animals a
  where char_length(btrim(coalesce(p_q, ''))) >= 2
    and (position(lower(btrim(p_q)) in lower(a.name)) > 0 or position(lower(btrim(p_q)) in lower(coalesce(a.barn_name, ''))) > 0)
  order by (lower(a.name) = lower(btrim(p_q))) desc, lower(a.name), a.foal_year
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- Foal name check in HorseGPT records (HRS-38): how many horses use the exact name; similar names among horses the member can see.
create or replace function horsegpt.animal_name_check(p_name text)
returns table (exact_count int, similar_names text[])
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from horsegpt.animals a where lower(a.name) = lower(btrim(p_name))),
         (select coalesce(array_agg(distinct a.name), '{}') from (
            select a2.name from horsegpt.animals a2
            where lower(a2.name) <> lower(btrim(p_name)) and left(lower(a2.name), 4) = left(lower(btrim(p_name)), 4)
              and horsegpt.can_view_animal(a2.id) limit 20) a)
  where horsegpt.is_member() and char_length(btrim(coalesce(p_name, ''))) >= 2;
$$;

-- Horses on a farm, breeder or stallion-station page by tie (HRS-27, HRS-41).
create or replace function horsegpt.profile_horses(p_profile uuid, p_roles text[] default null)
returns table (animal_id uuid, name text, role text, start_date date, end_date date)
language sql stable set search_path = '' as $$
  select a.id, a.name, t.role, t.start_date, t.end_date
  from horsegpt.animal_ties t join horsegpt.animals a on a.id = t.animal_id
  where t.party_profile_id = p_profile and t.status in ('active', 'ended') and (p_roles is null or t.role = any (p_roles))
  union
  select a.id, a.name, case when a.farm_id = p_profile then 'farm' else 'lives_at' end, null::date, null::date
  from horsegpt.animals a
  where (a.farm_id = p_profile or a.lives_at_profile_id = p_profile)
    and (p_roles is null or 'lives_at' = any (p_roles) or 'farm' = any (p_roles))
  order by 2;
$$;

-- Stallion directory (HRS-25).
create or replace function horsegpt.stallion_search(p_q text default null, p_state text default null, p_breed text default null,
  p_max_fee_cents bigint default null, p_limit int default 50)
returns table (animal_id uuid, name text, breed text, color text, foal_year int, sire text, dam text, fee_cents bigint, fee_year int,
               station_name text, standing_at_profile_id uuid, standing_state text, methods text[], accepting_bookings boolean)
language sql stable set search_path = '' as $$
  select a.id, a.name, a.breed, a.color, a.foal_year, a.sire, a.dam, s.fee_cents, s.fee_year,
         coalesce(s.station_name, p.name), s.standing_at_profile_id, p.state, s.methods, s.accepting_bookings
  from horsegpt.stallion_details s
  join horsegpt.animals a on a.id = s.animal_id
  left join horsegpt.profiles p on p.id = s.standing_at_profile_id
  where (p_q is null or position(lower(p_q) in lower(a.name || ' ' || coalesce(a.sire, '') || ' ' || coalesce(a.dam, ''))) > 0)
    and (p_state is null or p.state = upper(p_state))
    and (p_breed is null or lower(a.breed) = lower(p_breed))
    and (p_max_fee_cents is null or s.fee_cents <= p_max_fee_cents)
  order by lower(a.name)
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

-- Upcoming program deadlines for horses I own or am tied to (HRS-44, RES-40 reminders; read by the calendar).
create or replace function horsegpt.my_program_deadlines(p_days int default 60)
returns table (animal_id uuid, horse_name text, program text, deadline text, due_on date, fee_cents bigint, paid_status text)
language sql stable set search_path = '' as $$
  select a.id, a.name, pr.name, d.label, d.due_on, d.fee_cents, e.paid_status
  from horsegpt.program_enrollments e
  join horsegpt.animals a on a.id = e.animal_id
  join horsegpt.programs pr on pr.id = e.program_id
  join horsegpt.program_deadlines d on d.program_id = pr.id
  where (a.owner_id = (select auth.uid()) or horsegpt.has_animal_tie(a.id))
    and e.paid_status not in ('paid', 'not_needed')
    and d.due_on between current_date and current_date + greatest(1, least(coalesce(p_days, 60), 730))
    and (d.applies_year is null or e.year is null or d.applies_year = e.year)
  order by d.due_on, a.name;
$$;

-- Server only: members watching any of these bloodlines (for 'for sale' and 'new results' alerts, HRS-46).
create or replace function horsegpt.bloodline_watchers(p_registry_ids text[], p_names text[], p_alert text)
returns table (owner_id uuid, watch_id uuid)
language sql stable security definer set search_path = '' as $$
  select w.owner_id, w.id from horsegpt.bloodline_watches w
  where p_alert = any (w.alert_kinds)
    and (w.ancestor_registry_id = any (coalesce(p_registry_ids, '{}'))
         or lower(w.ancestor_name) = any (select lower(n) from unnest(coalesce(p_names, '{}')) n));
$$;

-- ===========================================================================
-- 7. EVENT, ENTRY AND RESULTS FUNCTIONS (RPCs)
-- ===========================================================================

create or replace function horsegpt.admin_decide_producer(p_app uuid, p_approve boolean, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide producer applications' using errcode = '42501'; end if;
  update horsegpt.producer_applications
     set status = case when p_approve then 'approved' else 'rejected' end, reviewed_by = (select auth.uid()), reviewed_at = now(),
         review_note = left(p_note, 500)
   where id = p_app and status = 'pending';
  if not found then raise exception 'HG_NOT_PENDING' using errcode = '22023'; end if;
end $$;

-- Admin tags an event or an upload with a results source (sources carry the release gate and kill switch);
-- rows already published from it are retagged too.
create or replace function horsegpt.admin_set_source(p_source uuid, p_event uuid default null, p_upload uuid default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can set a results source' using errcode = '42501'; end if;
  if p_event is not null then
    update horsegpt.events set data_source_id = p_source where id = p_event;
    update horsegpt.results set data_source_id = p_source where event_id = p_event and upload_id is null;
  end if;
  if p_upload is not null then
    update horsegpt.result_uploads set data_source_id = p_source where id = p_upload;
    update horsegpt.results set data_source_id = p_source where upload_id = p_upload;
  end if;
end $$;

create or replace function horsegpt.admin_hide_event(p_event uuid, p_hide boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can hide events' using errcode = '42501'; end if;
  perform set_config('horsegpt.allow_hide', 'on', true);
  update horsegpt.events set hidden_at = case when p_hide then now() end, hidden_by = case when p_hide then (select auth.uid()) end
   where id = p_event;
  perform set_config('horsegpt.allow_hide', 'off', true);
end $$;

-- Live arena status pushed to riders (RES-34): any event staff.
create or replace function horsegpt.event_set_arena_status(p_event uuid, p_status text, p_note text default null, p_class uuid default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.can_staff_event(p_event) then raise exception 'HG_NOT_ALLOWED: event staff only' using errcode = '42501'; end if;
  if p_status not in ('on_time', 'running_late', 'drag', 'break', 'done') then raise exception 'HG_BAD_STATUS' using errcode = '22023'; end if;
  update horsegpt.events set arena_status = p_status, arena_note = left(p_note, 300), arena_status_at = now() where id = p_event;
  insert into horsegpt.event_updates (event_id, class_id, kind, message, created_by)
  values (p_event, p_class, p_status, left(p_note, 300), (select auth.uid()));
end $$;

create or replace function horsegpt.volunteer_take(p_shift uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  update horsegpt.volunteer_shifts s set volunteer_id = (select auth.uid()), status = 'taken'
   where s.id = p_shift and s.volunteer_id is null and s.status = 'open' and horsegpt.can_view_event(s.event_id);
  if not found then raise exception 'HG_TAKEN: that shift is no longer open' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.volunteer_drop(p_shift uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.volunteer_shifts s set volunteer_id = null, status = 'open'
   where s.id = p_shift and s.volunteer_id = (select auth.uid()) and s.status = 'taken';
  if not found then raise exception 'HG_NOT_FOUND: not your shift' using errcode = '22023'; end if;
end $$;

-- Draw (RES-33): random order that keeps one rider's horses at least p_min_gap runs apart; optional ride times and drags.
create or replace function horsegpt.producer_draw_class(p_class uuid, p_min_gap int default 3, p_seconds_per_run int default null,
  p_drag_every int default null, p_drag_minutes int default 10)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_ids uuid[]; v_keys text[]; v_out uuid[] := '{}'; v_recent text[] := '{}';
        v_pick int; i int; v_gap int := greatest(1, coalesce(p_min_gap, 1)); v_best int; v_left int;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  select coalesce(array_agg(x.id order by x.r), '{}'), coalesce(array_agg(x.k order by x.r), '{}') into v_ids, v_keys
  from (select en.id, coalesce(en.rider_profile_id::text, en.entrant_id::text) k, random() r
        from horsegpt.entries en where en.class_id = p_class and en.status not in ('scratched', 'cancelled')) x;
  while coalesce(array_length(v_ids, 1), 0) > 0 loop
    -- among entries whose rider has not run in the last (gap - 1) slots, take the rider with the most horses left
    v_pick := null; v_best := -1;
    for i in 1 .. array_length(v_ids, 1) loop
      if not (v_keys[i] = any (v_recent)) then
        v_left := (select count(*) from unnest(v_keys) k where k = v_keys[i]);
        if v_left > v_best then v_pick := i; v_best := v_left; end if;
      end if;
    end loop;
    v_pick := coalesce(v_pick, 1);
    v_out := v_out || v_ids[v_pick];
    v_recent := v_recent || v_keys[v_pick];
    if array_length(v_recent, 1) > v_gap - 1 then v_recent := v_recent[array_length(v_recent, 1) - (v_gap - 1) + 1 :]; end if;
    if v_gap = 1 then v_recent := '{}'; end if;
    v_ids := v_ids[1 : v_pick - 1] || v_ids[v_pick + 1 :];
    v_keys := v_keys[1 : v_pick - 1] || v_keys[v_pick + 1 :];
  end loop;
  update horsegpt.entries en
     set draw_position = o.pos,
         drag_before = coalesce(p_drag_every > 0 and o.pos > 1 and (o.pos - 1) % p_drag_every = 0, false),
         ride_at = case when c.starts_at is not null and p_seconds_per_run is not null then
           c.starts_at + make_interval(secs => (o.pos - 1) * p_seconds_per_run
             + case when coalesce(p_drag_every, 0) > 0 then ((o.pos - 1) / p_drag_every) * coalesce(p_drag_minutes, 10) * 60 else 0 end)
           else en.ride_at end
    from unnest(v_out) with ordinality as o(eid, pos)
   where en.id = o.eid;
  update horsegpt.classes set status = 'drawn' where id = p_class and status in ('open', 'closed');
  return coalesce(array_length(v_out, 1), 0);
end $$;

-- The draw as members see it (names follow rider page privacy and suppressions).
create or replace function horsegpt.event_draw_list(p_class uuid)
returns table (draw_position int, ride_at timestamptz, drag_before boolean, back_number text, rider_name text, horse_name text, entry_status text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c horsegpt.classes%rowtype;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_view_event(c.event_id)
     or (c.status not in ('drawn', 'running', 'results_in', 'final') and not horsegpt.can_staff_event(c.event_id)) then
    raise exception 'HG_NOT_DRAWN: no draw to show' using errcode = '22023';
  end if;
  return query
    select en.draw_position, en.ride_at, en.drag_before, en.back_number,
           case when horsegpt.rider_visible(en.rider_profile_id) and not horsegpt.is_suppressed('rider_name', en.rider_name)
                then coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)) else 'Rider' end,
           case when en.animal_id is null or horsegpt.can_view_animal(en.animal_id)
                then coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)) else 'Horse' end,
           en.status
    from horsegpt.entries en
    where en.class_id = p_class and en.status not in ('scratched', 'cancelled') and en.draw_position is not null
    order by en.draw_position;
end $$;

-- Live results (RES-09): Up now / On deck / In the hole plus saved runs with division and gap to the leader.
create or replace function horsegpt.live_class_board(p_class uuid)
returns table (slot text, draw_position int, rider_name text, horse_name text, division text, place int, place_label text,
               time_seconds numeric, time_text text, no_time_code text, gap_seconds numeric, time_to_beat numeric, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c horsegpt.classes%rowtype;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_view_event(c.event_id) or (not c.show_on_horsegpt and not horsegpt.can_staff_event(c.event_id))
     or c.revoked_at is not null then
    raise exception 'HG_NOT_LIVE: live results are not shown for this class' using errcode = '22023';
  end if;
  return query
  with done as (
    select r.* from horsegpt.results r
    where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected')),
  waiting as (
    select en.*, row_number() over (order by en.draw_position) rn from horsegpt.entries en
    where en.class_id = p_class and en.status not in ('scratched', 'cancelled') and en.draw_position is not null
      and not exists (select 1 from done d where d.entry_id = en.id)),
  best as (select min(d.time_seconds) t from done d where d.no_time_code is null)
  select case w.rn when 1 then 'up_now' when 2 then 'on_deck' else 'in_the_hole' end, w.draw_position,
         case when horsegpt.rider_visible(w.rider_profile_id) and not horsegpt.is_suppressed('rider_name', w.rider_name)
              then coalesce(w.rider_name, (select p.name from horsegpt.profiles p where p.id = w.rider_profile_id)) else 'Rider' end,
         coalesce(w.horse_name, (select a.name from horsegpt.animals a where a.id = w.animal_id and horsegpt.can_view_animal(a.id)), 'Horse'),
         null::text, null::int, null::text, null::numeric, null::text, null::text, null::numeric, (select b.t from best b), w.updated_at
  from waiting w where w.rn <= 3
  union all
  select 'result', d.run_order,
         case when horsegpt.rider_visible(d.rider_profile_id) and not horsegpt.is_suppressed('rider_name', d.rider_name)
              then d.rider_name else 'Rider' end,
         case when not horsegpt.is_suppressed('horse_name', d.horse_name) then d.horse_name else 'Horse' end,
         d.division, d.place, case when d.tie_count > 1 then 'T-' || d.place else d.place::text end,
         d.time_seconds, d.time_text, d.no_time_code,
         d.time_seconds - min(d.time_seconds) filter (where d.no_time_code is null) over (partition by d.division),
         (select b.t from best b), d.updated_at
  from done d
  order by 1 desc, 2;
end $$;

-- Office saves a run (RES-09, RES-49). Safe to resend offline (client_uuid). The official scorer's saved run wins.
create or replace function horsegpt.office_save_run(p_entry uuid, p_time_seconds numeric, p_time_text text default null,
  p_no_time_code text default null, p_score numeric default null, p_points numeric default null,
  p_client_uuid uuid default null, p_device text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare en horsegpt.entries%rowtype; ev horsegpt.events%rowtype; v_id uuid; v_scorer boolean; v_prev horsegpt.results%rowtype;
begin
  select * into en from horsegpt.entries where id = p_entry;
  if not found or not horsegpt.can_run_event(en.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if p_client_uuid is not null then
    select r.id into v_id from horsegpt.results r where r.client_uuid = p_client_uuid;
    if v_id is not null then return v_id; end if;
  end if;
  select * into ev from horsegpt.events where id = en.event_id;
  v_scorer := horsegpt.is_event_scorer(en.event_id);
  select * into v_prev from horsegpt.results r where r.entry_id = p_entry and r.status in ('unofficial', 'official', 'corrected')
   order by r.created_at desc limit 1 for update;
  if v_prev.id is not null then
    if v_prev.recorded_by_scorer and not v_scorer then
      raise exception 'HG_SCORER_WINS: the official scorer already saved this run' using errcode = '40001';
    end if;
    update horsegpt.results
       set time_seconds = p_time_seconds, time_text = coalesce(p_time_text, p_time_seconds::text), no_time_code = p_no_time_code,
           score = p_score, points = p_points, recorded_by = (select auth.uid()), recorded_device = left(p_device, 80),
           recorded_by_scorer = v_scorer, status = 'unofficial'
     where id = v_prev.id;
    return v_prev.id;
  end if;
  insert into horsegpt.results (event_id, class_id, entry_id, data_source_id, back_number, run_order, horse_name, animal_id,
    registry_horse_id, rider_name, rider_profile_id, time_seconds, time_text, no_time_code, score, points, status, recorded_by,
    recorded_device, recorded_by_scorer, client_uuid)
  values (en.event_id, en.class_id, en.id, ev.data_source_id, en.back_number, en.draw_position,
    coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)), en.animal_id, en.registry_horse_id,
    coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)), en.rider_profile_id,
    p_time_seconds, coalesce(p_time_text, p_time_seconds::text), p_no_time_code, p_score, p_points, 'unofficial',
    (select auth.uid()), left(p_device, 80), v_scorer, p_client_uuid)
  returning id into v_id;
  update horsegpt.classes set status = 'running' where id = en.class_id and status in ('open', 'closed', 'drawn');
  update horsegpt.events set status = 'live' where id = en.event_id and status = 'published';
  return v_id;
end $$;

-- Work out divisions (NBHA half-second splits), places with ties, and money from the class's division purses (RES-02, RES-46).
create or replace function horsegpt.class_finalize(p_class uuid, p_official boolean default true)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_fast numeric; v_n int;
begin
  select * into c from horsegpt.classes where id = p_class for update;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  select min(r.time_seconds) into v_fast from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null;
  update horsegpt.results r set division = null, place = null, tie_count = 1
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and (r.time_seconds is null or r.no_time_code is not null);
  if v_fast is not null then
    update horsegpt.results r
       set division = least(c.division_count, 1 + floor((r.time_seconds - v_fast) / c.d_split)::int) || 'D'
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null;
    with ranked as (
      select r.id, rank() over (partition by r.division order by r.time_seconds) pl,
             count(*) over (partition by r.division, r.time_seconds) tc
      from horsegpt.results r
      where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.division is not null)
    update horsegpt.results r set place = ranked.pl, tie_count = ranked.tc from ranked where ranked.id = r.id;
    insert into horsegpt.class_divisions (class_id, division, sort, cutoff_seconds, entries_count)
    select p_class, d.division, row_number() over (order by d.starts_at_seconds), d.starts_at_seconds,
           (select count(*) from horsegpt.results r where r.class_id = p_class and r.division = d.division
              and r.status in ('unofficial', 'official', 'corrected'))
    from horsegpt.d_cutoffs(v_fast, c.division_count, c.d_split) d
    on conflict (class_id, division) do update set cutoff_seconds = excluded.cutoff_seconds, entries_count = excluded.entries_count;
    -- money from the division purse and place percentages; tied places share the combined money
    update horsegpt.results r
       set money_cents = coalesce((
         select round(d.purse_cents * (select coalesce(sum(p), 0) from unnest(d.payout_pcts[r.place : r.place + r.tie_count - 1]) p)
                      / 100.0 / r.tie_count)::bigint
         from horsegpt.class_divisions d
         where d.class_id = r.class_id and d.division = r.division and d.purse_cents is not null), r.money_cents)
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.place is not null;
  end if;
  delete from horsegpt.result_payouts rp using horsegpt.results r
   where rp.result_id = r.id and r.class_id = p_class and rp.payee_role = 'rider' and r.status in ('unofficial', 'official', 'corrected');
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, payee_profile_id, amount_cents)
  select r.id, 'rider', r.rider_name, r.rider_profile_id, r.money_cents from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.money_cents > 0;
  if p_official then
    update horsegpt.results r set status = 'official', as_of = current_date where r.class_id = p_class and r.status = 'unofficial';
  end if;
  update horsegpt.classes set status = case when p_official then 'final' else 'results_in' end where id = p_class;
  select count(*) into v_n from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected');
  return v_n;
end $$;

-- Purse for a class from its live entries (RES-46).
create or replace function horsegpt.class_purse(p_class uuid)
returns table (entries int, gross_cents bigint, office_cents bigint, added_cents bigint, purse_cents bigint, nbha_rule_ok boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare c horsegpt.classes%rowtype; v_n int;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_view_event(c.event_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select count(*)::int into v_n from horsegpt.entries en where en.class_id = p_class and en.status not in ('scratched', 'cancelled');
  return query
    select v_n, p.gross_cents, p.office_cents, c.added_money_cents, p.purse_cents,
           case when c.entry_fee_cents > 0 then horsegpt.payout_rule_ok_nbha(
             100.0 * (c.entry_fee_cents - least(c.office_fee_cents, c.entry_fee_cents)) / c.entry_fee_cents,
             100.0 * least(c.office_fee_cents, c.entry_fee_cents) / c.entry_fee_cents, c.added_money_cents) end
    from horsegpt.payout_calc(v_n, c.entry_fee_cents, c.office_fee_cents, c.added_money_cents, coalesce(c.payback_pct, 100)) p;
end $$;

-- 'Confirm this file' one-time link (RES-57). The show office or uploader asks for a token; the server sends the link;
-- the producer confirms without an account through the server (service role).
create or replace function horsegpt.upload_rights_link(p_upload uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare u horsegpt.result_uploads%rowtype; v_token text;
begin
  select * into u from horsegpt.result_uploads where id = p_upload;
  if not found or not (u.uploaded_by = (select auth.uid()) or horsegpt.is_admin() or (u.event_id is not null and horsegpt.can_run_event(u.event_id))) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  if u.status not in ('uploaded', 'confirmed') then raise exception 'HG_BAD_STATUS: this upload is closed' using errcode = '22023'; end if;
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  insert into horsegpt_lockbox.upload_rights_tokens (upload_id, token_hash)
  values (p_upload, encode(extensions.digest(v_token, 'sha256'), 'hex'))
  on conflict (upload_id) do update set token_hash = excluded.token_hash, created_at = now(), used_at = null;
  return v_token;
end $$;

create or replace function horsegpt.confirm_upload_rights(p_token text, p_name text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_upload uuid;
begin
  if p_name is null or char_length(btrim(p_name)) < 2 then raise exception 'HG_NAME_NEEDED: type your name' using errcode = '22023'; end if;
  update horsegpt_lockbox.upload_rights_tokens t set used_at = now()
   where t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and t.used_at is null
     and t.created_at > now() - interval '30 days'
  returning t.upload_id into v_upload;
  if v_upload is null then raise exception 'HG_BAD_TOKEN: this link is used, expired or wrong' using errcode = '22023'; end if;
  update horsegpt.result_uploads set rights_confirmed_at = now(), rights_confirmed_name = left(btrim(p_name), 120) where id = v_upload;
  return v_upload;
end $$;

-- Mark an upload ready: it goes up at the next publish session (cron) or now.
create or replace function horsegpt.upload_ready(p_upload uuid, p_publish_now boolean default false)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare u horsegpt.result_uploads%rowtype;
begin
  select * into u from horsegpt.result_uploads where id = p_upload for update;
  if not found or not (horsegpt.is_admin() or (u.event_id is not null and horsegpt.can_run_event(u.event_id))) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  if u.status <> 'uploaded' then raise exception 'HG_BAD_STATUS: this upload is not waiting' using errcode = '22023'; end if;
  if u.event_id is null then raise exception 'HG_NO_EVENT: pick the event first' using errcode = '22023'; end if;
  if u.rights_confirmed_at is null and not horsegpt.is_admin() then
    raise exception 'HG_RIGHTS_NEEDED: the producer must confirm the file first' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.result_upload_rows r where r.upload_id = p_upload) then
    raise exception 'HG_EMPTY: no rows in this upload' using errcode = '22023';
  end if;
  if u.replaces_upload_id is not null and not exists (select 1 from horsegpt.result_uploads o
      where o.id = u.replaces_upload_id and o.event_id = u.event_id) then
    raise exception 'HG_BAD_REPLACE: the replaced file must be for the same event' using errcode = '22023';
  end if;
  update horsegpt.result_uploads set status = 'confirmed', publish_at = now() where id = p_upload;
  if p_publish_now then
    perform horsegpt._publish_upload(p_upload, (select auth.uid()), false);
    return 'published';
  end if;
  return 'confirmed';
end $$;

-- The one publish door (RES-69): staged rows become results. Identity match by registration or member number (RES-61).
create or replace function horsegpt._publish_upload(p_upload uuid, p_actor uuid, p_force boolean)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare u horsegpt.result_uploads%rowtype; v_source uuid; v_status text; v_n int;
begin
  select * into u from horsegpt.result_uploads where id = p_upload for update;
  if not found or u.status <> 'confirmed' then raise exception 'HG_NOT_READY: upload is not confirmed' using errcode = '22023'; end if;
  if not p_force and exists (select 1 from horsegpt.result_upload_rows r where r.upload_id = p_upload
                             and (cardinality(r.issues) > 0 or r.match_status = 'needs_review')) then
    raise exception 'HG_ROWS_NEED_REVIEW: fix or clear the flagged rows first' using errcode = '22023';
  end if;
  select coalesce(u.data_source_id, e.data_source_id) into v_source from horsegpt.events e where e.id = u.event_id;
  -- classes named in the file that the event does not have yet (switches start off, RES-59)
  insert into horsegpt.classes (event_id, name)
  select distinct on (lower(r.class_name)) u.event_id, r.class_name from horsegpt.result_upload_rows r
   where r.upload_id = p_upload and r.class_id is null and r.class_name is not null
     and not exists (select 1 from horsegpt.classes c where c.event_id = u.event_id and lower(c.name) = lower(r.class_name));
  update horsegpt.result_upload_rows r
     set class_id = (select c.id from horsegpt.classes c where c.event_id = u.event_id and lower(c.name) = lower(r.class_name)
                     order by c.created_at limit 1)
   where r.upload_id = p_upload and r.class_id is null;
  if exists (select 1 from horsegpt.result_upload_rows r where r.upload_id = p_upload
             and (r.class_id is null or not exists (select 1 from horsegpt.classes c where c.id = r.class_id and c.event_id = u.event_id))) then
    raise exception 'HG_NO_CLASS: every row needs a class of this event' using errcode = '22023';
  end if;
  update horsegpt.result_upload_rows r
     set matched_animal_id = m.animal_id, match_status = 'matched'
    from (select r2.id, min(i.animal_id::text)::uuid animal_id
          from horsegpt.result_upload_rows r2
          join horsegpt_lockbox.animal_identifiers i on i.kind = 'registration'
            and i.value_norm = upper(regexp_replace(r2.registration_no, '[^A-Za-z0-9]', '', 'g'))
          where r2.upload_id = p_upload and r2.matched_animal_id is null and r2.registration_no is not null
          group by r2.id having count(distinct i.animal_id) = 1) m
   where r.id = m.id;
  update horsegpt.result_upload_rows r
     set matched_rider_profile_id = m.pid, match_status = 'matched'
    from (select r2.id, min(p.id::text)::uuid pid
          from horsegpt.result_upload_rows r2
          join horsegpt.accounts a on a.member_no::text = btrim(r2.member_no)
          join horsegpt.profiles p on p.owner_id = a.user_id and p.kind = 'rider' and not p.is_minor
          where r2.upload_id = p_upload and r2.matched_rider_profile_id is null and r2.member_no is not null
          group by r2.id having count(*) = 1) m
   where r.id = m.id;
  v_status := case when u.version > 1 or u.replaces_upload_id is not null then 'corrected' else 'official' end;
  if u.replaces_upload_id is not null then
    update horsegpt.results set status = 'superseded'
     where upload_id = u.replaces_upload_id and status in ('unofficial', 'official', 'corrected');
  end if;
  with ins as (
    insert into horsegpt.results (event_id, class_id, upload_id, data_source_id, division, go_round, place, time_seconds, time_text,
      score, points, money_cents, no_time_code, back_number, run_order, horse_name, animal_id, rider_name, rider_profile_id,
      owner_name, status, recorded_by)
    select u.event_id, r.class_id, u.id, v_source, r.division, coalesce(r.go_round, 1), r.place, r.time_seconds, r.time_text,
           r.score, r.points, coalesce(r.money_cents, 0), r.no_time_code, r.back_number, r.run_order, r.horse_name,
           r.matched_animal_id, r.rider_name, r.matched_rider_profile_id, r.owner_name, v_status, p_actor
    from horsegpt.result_upload_rows r where r.upload_id = p_upload order by r.row_no
    returning id, money_cents, rider_name, owner_name, rider_profile_id, run_order, class_id)
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, payee_profile_id, amount_cents)
  select ins.id, coalesce(src.payee_role, 'rider'),
         case when coalesce(src.payee_role, 'rider') = 'rider' then ins.rider_name else ins.owner_name end,
         case when coalesce(src.payee_role, 'rider') = 'rider' then ins.rider_profile_id end, ins.money_cents
  from ins
  left join lateral (select r.payee_role from horsegpt.result_upload_rows r where r.upload_id = p_upload and r.class_id = ins.class_id
                     and r.run_order is not distinct from ins.run_order and r.rider_name is not distinct from ins.rider_name limit 1) src on true
  where ins.money_cents > 0;
  -- same-place ties in the file
  with t as (select r.id, count(*) over (partition by r.class_id, r.division, r.go_round, r.place) tc
             from horsegpt.results r where r.upload_id = p_upload and r.place is not null)
  update horsegpt.results r set tie_count = t.tc from t where t.id = r.id and t.tc > 1;
  get diagnostics v_n = row_count;
  select count(*) into v_n from horsegpt.results r where r.upload_id = p_upload;
  update horsegpt.result_uploads set status = 'published', published_at = now(), published_by = p_actor where id = p_upload;
  update horsegpt.classes c set status = 'results_in'
   where c.status not in ('final') and c.id in (select r.class_id from horsegpt.results r where r.upload_id = p_upload);
  update horsegpt.events set status = 'results_in' where id = u.event_id and status in ('published', 'live');
  return v_n;
end $$;

create or replace function horsegpt.publish_upload(p_upload uuid, p_force boolean default false)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare u horsegpt.result_uploads%rowtype;
begin
  select * into u from horsegpt.result_uploads where id = p_upload;
  if not found or not (horsegpt.is_admin() or (u.event_id is not null and horsegpt.can_run_event(u.event_id))) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_force and not horsegpt.is_admin() then raise exception 'HG_NOT_ALLOWED: only an admin can publish flagged rows' using errcode = '42501'; end if;
  return horsegpt._publish_upload(p_upload, (select auth.uid()), coalesce(p_force, false));
end $$;

-- Publish session (RES-74): run by pg_cron; publishes every confirmed upload that is due. Not callable by members.
create or replace function horsegpt.publish_due_uploads()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; v_n int := 0;
begin
  for r in select u.id from horsegpt.result_uploads u where u.status = 'confirmed' and u.publish_at <= now() order by u.publish_at limit 200 loop
    begin
      perform horsegpt._publish_upload(r.id, null, false);
      v_n := v_n + 1;
    exception when others then
      null; -- stays confirmed; the show office sees it was not published and why when it publishes by hand
    end;
  end loop;
  return v_n;
end $$;

-- Payout check (RES-47): re-works the D for each timed row of an upload and flags differences.
create or replace function horsegpt.upload_payout_check(p_upload uuid)
returns table (row_no int, class_name text, time_seconds numeric, stated_division text, computed_division text, differs boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not exists (select 1 from horsegpt.result_uploads u where u.id = p_upload
                 and (u.uploaded_by = (select auth.uid()) or horsegpt.is_admin() or (u.event_id is not null and horsegpt.can_run_event(u.event_id)))) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  return query
    with r as (
      select ur.row_no, ur.class_name, ur.class_id, ur.time_seconds, ur.division, coalesce(c.division_count, 4) dc, coalesce(c.d_split, 0.5) sp,
             coalesce(ur.class_id::text, lower(ur.class_name)) k
      from horsegpt.result_upload_rows ur left join horsegpt.classes c on c.id = ur.class_id
      where ur.upload_id = p_upload and ur.time_seconds is not null and ur.no_time_code is null),
    f as (select r.k, min(r.time_seconds) fast from r group by r.k)
    select r.row_no, r.class_name, r.time_seconds, r.division,
           least(r.dc, 1 + floor((r.time_seconds - f.fast) / r.sp)::int) || 'D',
           r.division is not null and upper(r.division) <> least(r.dc, 1 + floor((r.time_seconds - f.fast) / r.sp)::int) || 'D'
    from r join f on f.k = r.k
    order by r.row_no;
end $$;

-- Row-by-row correction (RES-62): a new 'corrected' row replaces the old one, which stays as 'superseded'.
create or replace function horsegpt.result_correct(p_result uuid, p_changes jsonb)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare r horsegpt.results%rowtype; v_id uuid;
begin
  select * into r from horsegpt.results where id = p_result for update;
  if not found or not horsegpt.can_run_event(r.event_id) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if r.status not in ('unofficial', 'official', 'corrected') then raise exception 'HG_BAD_STATUS: this row is closed' using errcode = '22023'; end if;
  update horsegpt.results set status = 'superseded', client_uuid = null where id = p_result;
  insert into horsegpt.results (event_id, class_id, upload_id, data_source_id, entry_id, division, go_round, place, tie_count, time_seconds,
    time_text, score, points, money_cents, no_time_code, back_number, run_order, horse_name, animal_id, registry_horse_id, rider_name,
    rider_profile_id, owner_name, status, rider_opt_in, corrected_from, recorded_by)
  values (r.event_id, r.class_id, r.upload_id, r.data_source_id, r.entry_id,
    case when p_changes ? 'division' then p_changes ->> 'division' else r.division end,
    r.go_round,
    case when p_changes ? 'place' then (p_changes ->> 'place')::int else r.place end,
    case when p_changes ? 'tie_count' then (p_changes ->> 'tie_count')::int else r.tie_count end,
    case when p_changes ? 'time_seconds' then (p_changes ->> 'time_seconds')::numeric else r.time_seconds end,
    case when p_changes ? 'time_text' then p_changes ->> 'time_text' else r.time_text end,
    case when p_changes ? 'score' then (p_changes ->> 'score')::numeric else r.score end,
    case when p_changes ? 'points' then (p_changes ->> 'points')::numeric else r.points end,
    case when p_changes ? 'money_cents' then (p_changes ->> 'money_cents')::bigint else r.money_cents end,
    case when p_changes ? 'no_time_code' then p_changes ->> 'no_time_code' else r.no_time_code end,
    r.back_number, r.run_order,
    case when p_changes ? 'horse_name' then p_changes ->> 'horse_name' else r.horse_name end,
    r.animal_id, r.registry_horse_id,
    case when p_changes ? 'rider_name' then p_changes ->> 'rider_name' else r.rider_name end,
    r.rider_profile_id, r.owner_name, 'corrected', r.rider_opt_in, r.id, (select auth.uid()))
  returning id into v_id;
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, payee_profile_id, amount_cents)
  select v_id, rp.payee_role, rp.payee_name, rp.payee_profile_id,
         case when rp.payee_role = 'rider' and p_changes ? 'money_cents' then (p_changes ->> 'money_cents')::bigint else rp.amount_cents end
  from horsegpt.result_payouts rp where rp.result_id = p_result;
  return v_id;
end $$;

-- Revoke (RES-63): hide from pages and the AI; rows stay as an audit stub.
create or replace function horsegpt.revoke_results(p_upload uuid default null, p_class uuid default null, p_reason text default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_event uuid; v_n int;
begin
  if num_nonnulls(p_upload, p_class) <> 1 then raise exception 'HG_BAD_INPUT: pick an upload or a class' using errcode = '22023'; end if;
  if p_upload is not null then select event_id into v_event from horsegpt.result_uploads where id = p_upload;
  else select event_id into v_event from horsegpt.classes where id = p_class; end if;
  if v_event is null and not horsegpt.is_admin() then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if not (horsegpt.is_admin() or horsegpt.can_run_event(v_event)) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  update horsegpt.results set status = 'revoked'
   where status in ('unofficial', 'official', 'corrected')
     and ((p_upload is not null and upload_id = p_upload) or (p_class is not null and class_id = p_class));
  get diagnostics v_n = row_count;
  if p_upload is not null then
    update horsegpt.result_uploads set status = 'revoked', revoked_at = now(), revoke_reason = left(p_reason, 500) where id = p_upload;
  else
    update horsegpt.classes set revoked_at = now(), revoked_reason = left(p_reason, 500) where id = p_class;
  end if;
  return v_n;
end $$;

-- Rider opt-in for a show whose entry terms do not cover publishing (RES-66).
create or replace function horsegpt.result_opt_in(p_result uuid, p_opt_in boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.results r set rider_opt_in = coalesce(p_opt_in, false)
   where r.id = p_result and r.rider_profile_id is not null and horsegpt.owns_profile(r.rider_profile_id);
  if not found then raise exception 'HG_NOT_ALLOWED: only the rider page owner can do this' using errcode = '42501'; end if;
end $$;

-- 'These are all me' decided by an admin (RES-13): approved rows get the rider page; rows already tied stay as they are.
create or replace function horsegpt.admin_decide_rider_claim(p_claim uuid, p_approve boolean, p_note text default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.rider_claims%rowtype; v_n int := 0;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide rider claims' using errcode = '42501'; end if;
  select * into c from horsegpt.rider_claims where id = p_claim for update;
  if not found or c.status <> 'pending' then raise exception 'HG_NOT_PENDING' using errcode = '22023'; end if;
  update horsegpt.rider_claims set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = left(p_note, 500)
   where id = p_claim;
  if p_approve then
    update horsegpt.results set rider_profile_id = c.rider_profile_id where id = any (c.result_ids) and rider_profile_id is null;
    get diagnostics v_n = row_count;
  end if;
  return v_n;
end $$;

-- Rider-added runs: ask for verification; admin or that event's show office verifies (RES-15).
create or replace function horsegpt.app_run_request_verify(p_run uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.app_runs set verification = 'pending'
   where id = p_run and owner_id = (select auth.uid()) and verification in ('unverified', 'rejected');
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.app_run_verify(p_run uuid, p_approve boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare r horsegpt.app_runs%rowtype;
begin
  select * into r from horsegpt.app_runs where id = p_run for update;
  if not found or r.verification <> 'pending' then raise exception 'HG_NOT_PENDING' using errcode = '22023'; end if;
  if not (horsegpt.is_admin() or (r.event_id is not null and horsegpt.can_run_event(r.event_id))) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  if r.owner_id = (select auth.uid()) and not horsegpt.is_admin() then
    raise exception 'HG_NOT_ALLOWED: you cannot verify your own run' using errcode = '42501';
  end if;
  update horsegpt.app_runs set verification = case when p_approve then 'verified' else 'rejected' end,
         verified_by = (select auth.uid()), verified_at = now()
   where id = p_run;
end $$;

-- ===========================================================================
-- 8. READ FUNCTIONS (security invoker: row-level security decides what is counted)
-- ===========================================================================

-- One class's results with 'T-2' tie labels and source tags (RES-01, RES-02, RES-06).
create or replace function horsegpt.class_results(p_class uuid)
returns table (result_id uuid, division text, place int, place_label text, time_seconds numeric, time_text text, score numeric,
               points numeric, money_cents bigint, no_time_code text, horse_name text, animal_id uuid, rider_name text,
               rider_profile_id uuid, status text, as_of date, source_name text, upload_id uuid)
language sql stable set search_path = '' as $$
  select r.id, r.division, r.place, case when r.tie_count > 1 then 'T-' || r.place else r.place::text end,
         r.time_seconds, r.time_text, r.score, r.points, r.money_cents, r.no_time_code, r.horse_name, r.animal_id, r.rider_name,
         r.rider_profile_id, r.status, r.as_of, coalesce(d.name, 'HorseGPT data'), r.upload_id
  from horsegpt.results r left join horsegpt.data_sources d on d.id = r.data_source_id
  where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected')
  order by r.go_round, r.division nulls last, r.place nulls last, r.time_seconds nulls last;
$$;

-- Year-by-year record with a totals row (year null) per source: our results vs runs added by the rider (RES-11, HRS-18).
create or replace function horsegpt.competition_record(p_animal uuid default null, p_rider_profile uuid default null)
returns table (yr int, source text, runs int, wins int, placings int, money_cents bigint)
language sql stable set search_path = '' as $$
  with runs as (
    select extract(year from e.starts_on)::int y, 'horsegpt'::text src, r.place, r.money_cents
    from horsegpt.results r join horsegpt.events e on e.id = r.event_id
    where r.status in ('unofficial', 'official', 'corrected')
      and ((p_animal is not null and r.animal_id = p_animal) or (p_rider_profile is not null and r.rider_profile_id = p_rider_profile))
    union all
    select extract(year from ar.run_on)::int, 'added_by_rider', ar.place, ar.money_cents
    from horsegpt.app_runs ar
    where ar.matched_result_id is null
      and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile)))
  select y, src, count(*)::int, (count(*) filter (where place = 1))::int, (count(*) filter (where place is not null))::int,
         coalesce(sum(money_cents), 0)::bigint
  from runs group by grouping sets ((y, src), (src))
  order by src, y nulls last;
$$;

-- 'Earnings in HorseGPT data (since date)' and uploaded-report earnings shown separately with report dates (RES-03, RES-04, HRS-17).
create or replace function horsegpt.earnings_summary(p_animal uuid default null, p_rider_profile uuid default null)
returns table (source text, kind text, since date, report_date date, runs int, money_cents bigint)
language sql stable set search_path = '' as $$
  select coalesce(d.name, 'HorseGPT data'), 'results', min(e.starts_on), null::date, count(*)::int, coalesce(sum(r.money_cents), 0)::bigint
  from horsegpt.results r join horsegpt.events e on e.id = r.event_id left join horsegpt.data_sources d on d.id = r.data_source_id
  where r.status in ('official', 'corrected')
    and ((p_animal is not null and r.animal_id = p_animal) or (p_rider_profile is not null and r.rider_profile_id = p_rider_profile))
  group by d.name
  union all
  select ar.source, 'added_by_rider', min(ar.run_on), max(ar.report_date), count(*)::int, coalesce(sum(ar.money_cents), 0)::bigint
  from horsegpt.app_runs ar
  where ar.matched_result_id is null
    and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile))
  group by ar.source;
$$;

-- Entry fees vs winnings, one line each; fees are negative so the sum is the net (RES-05). Nothing stored.
create or replace function horsegpt.money_lines(p_animal uuid default null, p_rider_profile uuid default null, p_year int default null)
returns table (kind text, on_date date, label text, amount_cents bigint, source text)
language sql stable set search_path = '' as $$
  with en as (
    select en.*, ev.starts_on, ev.name ev_name, c.name class_name from horsegpt.entries en
    join horsegpt.events ev on ev.id = en.event_id join horsegpt.classes c on c.id = en.class_id
    where en.status in ('entered', 'paid', 'checked_in')
      and ((p_animal is not null and en.animal_id = p_animal) or (p_rider_profile is not null and en.rider_profile_id = p_rider_profile))
      and (p_year is null or extract(year from ev.starts_on) = p_year))
  select 'fee', en.starts_on, en.ev_name || ' - ' || en.class_name, -en.fee_cents, 'entry' from en where en.fee_cents > 0
  union all
  select 'fee', en.starts_on, en.ev_name || ' - extra', -(x.qty * x.price_cents), 'entry_extra'
  from en join horsegpt.entry_extras x on x.entry_id = en.id
  union all
  select 'fee', ar.run_on, coalesce(ar.event_name, 'Run') || coalesce(' - ' || ar.class_name, ''), -ar.entry_fee_cents, 'added_by_rider'
  from horsegpt.app_runs ar
  where ar.entry_fee_cents > 0 and (p_year is null or extract(year from ar.run_on) = p_year)
    and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile))
  union all
  select 'winning', e.starts_on, e.name || ' - ' || c.name, r.money_cents, coalesce(d.name, 'HorseGPT data')
  from horsegpt.results r join horsegpt.events e on e.id = r.event_id join horsegpt.classes c on c.id = r.class_id
  left join horsegpt.data_sources d on d.id = r.data_source_id
  where r.status in ('official', 'corrected') and r.money_cents > 0 and (p_year is null or extract(year from e.starts_on) = p_year)
    and ((p_animal is not null and r.animal_id = p_animal) or (p_rider_profile is not null and r.rider_profile_id = p_rider_profile))
  union all
  select 'winning', ar.run_on, coalesce(ar.event_name, 'Run') || coalesce(' - ' || ar.class_name, ''), ar.money_cents, 'added_by_rider'
  from horsegpt.app_runs ar
  where ar.money_cents > 0 and ar.matched_result_id is null and (p_year is null or extract(year from ar.run_on) = p_year)
    and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile))
  order by 2, 1;
$$;

-- Personal records: fastest clean time per discipline (timed events).
create or replace function horsegpt.personal_bests(p_animal uuid default null, p_rider_profile uuid default null)
returns table (discipline text, time_seconds numeric, time_text text, on_date date, event_name text, source text)
language sql stable set search_path = '' as $$
  with t as (
    select coalesce(c.discipline, c.kind) disc, r.time_seconds, r.time_text, e.starts_on d, e.name ev, 'horsegpt'::text src
    from horsegpt.results r join horsegpt.classes c on c.id = r.class_id join horsegpt.events e on e.id = r.event_id
    where r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null
      and ((p_animal is not null and r.animal_id = p_animal) or (p_rider_profile is not null and r.rider_profile_id = p_rider_profile))
    union all
    select coalesce(ar.discipline, ar.class_name, 'other'), ar.time_seconds, ar.time_text, ar.run_on, ar.event_name, 'added_by_rider'
    from horsegpt.app_runs ar
    where ar.time_seconds is not null
      and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile)))
  select distinct on (disc) disc, time_seconds, time_text, d, ev, src from t order by disc, time_seconds, d;
$$;

-- Leaderboards: top riders or horses in our data by discipline, division and season (RES-08). Only rows the member can see.
create or replace function horsegpt.leaderboard(p_kind text default 'rider', p_discipline text default null, p_division text default null,
  p_season int default null, p_limit int default 25)
returns table (rank int, name text, rider_profile_id uuid, animal_id uuid, runs int, wins int, money_cents bigint, points numeric)
language sql stable set search_path = '' as $$
  with x as (
    select case when p_kind = 'horse' then coalesce(r.animal_id::text, r.registry_horse_id, lower(r.horse_name))
                else coalesce(r.rider_profile_id::text, lower(r.rider_name)) end k,
           r.*
    from horsegpt.results r join horsegpt.classes c on c.id = r.class_id join horsegpt.events e on e.id = r.event_id
    where r.status in ('official', 'corrected')
      and (p_discipline is null or lower(c.discipline) = lower(p_discipline))
      and (p_division is null or upper(r.division) = upper(p_division))
      and (p_season is null or extract(year from e.starts_on) = p_season)),
  g as (
    select x.k, max(case when p_kind = 'horse' then x.horse_name else x.rider_name end) nm,
           (array_agg(x.rider_profile_id) filter (where x.rider_profile_id is not null))[1] rp,
           (array_agg(x.animal_id) filter (where x.animal_id is not null))[1] an,
           count(*)::int runs, (count(*) filter (where x.place = 1))::int wins,
           coalesce(sum(x.money_cents), 0)::bigint money, coalesce(sum(x.points), 0) pts
    from x where x.k is not null group by x.k)
  select (rank() over (order by g.money desc, g.wins desc))::int, g.nm,
         case when p_kind = 'horse' then null else g.rp end, case when p_kind = 'horse' then g.an else null end,
         g.runs, g.wins, g.money, g.pts
  from g order by g.money desc, g.wins desc, g.nm
  limit greatest(1, least(coalesce(p_limit, 25), 200));
$$;

-- Results and earnings by registry horse id (offspring earnings, nick / cross check, breeder pages, prospect scoring:
-- HRS-10, HRS-14, HRS-27, RES-18). The server pairs this with registry pedigree. Counts only rows the member can see.
create or replace function horsegpt.earnings_by_registry_ids(p_ids text[])
returns table (registry_horse_id text, runs int, wins int, money_cents bigint, first_year int, last_year int)
language sql stable set search_path = '' as $$
  with x as (
    select coalesce(r.registry_horse_id,
             (select l.registry_horse_id from horsegpt.horse_links l where l.animal_id = r.animal_id
              order by l.is_primary desc, l.created_at limit 1)) rid,
           r.place, r.money_cents, extract(year from e.starts_on)::int y
    from horsegpt.results r join horsegpt.events e on e.id = r.event_id
    where r.status in ('official', 'corrected'))
  select x.rid, count(*)::int, (count(*) filter (where x.place = 1))::int, coalesce(sum(x.money_cents), 0)::bigint, min(x.y), max(x.y)
  from x where x.rid = any (p_ids) group by x.rid;
$$;

-- Event calendar search with status tags (RES-20, RES-21).
create or replace function horsegpt.event_search(p_q text default null, p_from date default null, p_to date default null,
  p_state text default null, p_lat numeric default null, p_lng numeric default null, p_radius_km numeric default null,
  p_kind text default null, p_limit int default 50)
returns table (id uuid, slug text, name text, kind text, starts_on date, ends_on date, venue text, city text, state text,
               lat numeric, lng numeric, entries_close_at timestamptz, status text, status_tag text, distance_km numeric)
language sql stable set search_path = '' as $$
  select * from (
    select e.id, e.slug, e.name, e.kind, e.starts_on, e.ends_on, e.venue, e.city, e.state, e.lat, e.lng, e.entries_close_at, e.status,
           case when e.status = 'cancelled' then 'cancelled' when e.status = 'live' then 'live_now'
                when e.status = 'final' then 'final' when e.status = 'results_in' then 'results_in'
                when e.entries_close_at > now() and e.entries_close_at <= now() + interval '7 days'
                  then 'closes_in_' || ceil(extract(epoch from (e.entries_close_at - now())) / 86400)::int || 'd'
                when coalesce(e.ends_on, e.starts_on) >= current_date then 'upcoming' else 'past' end,
           case when p_lat is not null and p_lng is not null and e.lat is not null and e.lng is not null then
             round((6371 * 2 * asin(sqrt(power(sin(radians(e.lat - p_lat) / 2), 2)
               + cos(radians(p_lat)) * cos(radians(e.lat)) * power(sin(radians(e.lng - p_lng) / 2), 2))))::numeric, 1) end dist
    from horsegpt.events e left join horsegpt.profiles p on p.id = e.producer_profile_id
    where e.status <> 'draft'
      and (p_q is null or position(lower(btrim(p_q)) in lower(e.name || ' ' || coalesce(e.venue, '') || ' ' || coalesce(e.city, '')
                                                               || ' ' || coalesce(p.name, ''))) > 0)
      and (p_from is null or coalesce(e.ends_on, e.starts_on) >= p_from)
      and (p_to is null or e.starts_on <= p_to)
      and (p_state is null or e.state = upper(p_state))
      and (p_kind is null or e.kind = p_kind)) s
  where p_radius_km is null or s.dist <= p_radius_km
  order by s.starts_on, s.name
  limit greatest(1, least(coalesce(p_limit, 50), 500));
$$;

-- My entries with draw and run times (RES-32).
create or replace function horsegpt.my_entries()
returns table (entry_id uuid, event_id uuid, event_name text, starts_on date, class_id uuid, class_name text, horse_name text,
               rider_name text, status text, fee_cents bigint, back_number text, draw_position int, ride_at timestamptz,
               entries_close_at timestamptz, payment_link text)
language sql stable set search_path = '' as $$
  select en.id, e.id, e.name, e.starts_on, c.id, c.name,
         coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)),
         coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)),
         en.status, en.fee_cents, en.back_number, en.draw_position, en.ride_at, e.entries_close_at, e.payment_link
  from horsegpt.entries en join horsegpt.events e on e.id = en.event_id join horsegpt.classes c on c.id = en.class_id
  where en.entrant_id = (select auth.uid()) or (en.rider_profile_id is not null and horsegpt.owns_profile(en.rider_profile_id))
  order by e.starts_on, c.sort, en.draw_position nulls last;
$$;

-- My running total for an event (RES-30): entries + extras + stalls. Paying happens on the producer's own link.
create or replace function horsegpt.my_event_total(p_event uuid)
returns table (entries_cents bigint, extras_cents bigint, stalls_cents bigint, total_cents bigint)
language sql stable set search_path = '' as $$
  with a as (
    select coalesce((select sum(en.fee_cents) from horsegpt.entries en where en.event_id = p_event
                      and en.entrant_id = (select auth.uid()) and en.status not in ('scratched', 'cancelled')), 0)::bigint ent,
           coalesce((select sum(x.qty * x.price_cents) from horsegpt.entry_extras x where x.event_id = p_event
                      and x.entrant_id = (select auth.uid())), 0)::bigint ext,
           coalesce((select sum(b.qty * x.price_cents * case when x.per_night then greatest(1, b.depart_on - b.arrive_on) else 1 end)
                     from horsegpt.stall_bookings b join horsegpt.event_extras x on x.id = b.event_extra_id
                     where b.event_id = p_event and b.owner_id = (select auth.uid()) and b.status <> 'cancelled'), 0)::bigint st)
  select a.ent, a.ext, a.st, a.ent + a.ext + a.st from a;
$$;

-- Dates for the one calendar (RES-22, section 7): entry closings, ride times, event days, stall check-in, nomination deadlines.
create or replace function horsegpt.my_event_dates(p_from date default null, p_to date default null)
returns table (at timestamptz, kind text, label text, event_id uuid, entry_id uuid, animal_id uuid)
language sql stable set search_path = '' as $$
  with mine as (
    select distinct e.* from horsegpt.events e
    where exists (select 1 from horsegpt.entries en where en.event_id = e.id and en.entrant_id = (select auth.uid()))
       or exists (select 1 from horsegpt.event_rsvps rv where rv.event_id = e.id and rv.user_id = (select auth.uid()) and rv.status <> 'not_going')
       or exists (select 1 from horsegpt.watches w where w.event_id = e.id and w.owner_id = (select auth.uid())))
  select x.* from (
    select m.entries_close_at, 'entries_close', m.name || ': entries close', m.id, null::uuid, null::uuid from mine m where m.entries_close_at is not null
    union all
    select m.starts_on::timestamptz, 'event_day', m.name, m.id, null, null from mine m
    union all
    select en.ride_at, 'ride_time', e.name || ': ' || c.name, e.id, en.id, en.animal_id
    from horsegpt.entries en join horsegpt.events e on e.id = en.event_id join horsegpt.classes c on c.id = en.class_id
    where en.entrant_id = (select auth.uid()) and en.ride_at is not null and en.status not in ('scratched', 'cancelled')
    union all
    select b.arrive_on::timestamptz, 'stall_check_in', e.name || ': ' || b.kind || ' check-in', e.id, null, b.animal_id
    from horsegpt.stall_bookings b join horsegpt.events e on e.id = b.event_id
    where b.owner_id = (select auth.uid()) and b.status <> 'cancelled'
    union all
    select d.due_on::timestamptz, 'nomination_deadline', d.horse_name || ': ' || d.program || ' ' || d.deadline, null, null, d.animal_id
    from horsegpt.my_program_deadlines(730) d) x(at, kind, label, event_id, entry_id, animal_id)
  where (p_from is null or x.at >= p_from) and (p_to is null or x.at < p_to + 1)
  order by x.at;
$$;

-- Producer reports (RES-53): per class for one event, and per event for a season.
create or replace function horsegpt.producer_event_report(p_event uuid)
returns table (class_id uuid, class_name text, entries int, scratched int, riders int, fees_cents bigint, purse_cents bigint, paid_out_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  return query
    select c.id, c.name,
           (select count(*)::int from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           (select count(*)::int from horsegpt.entries en where en.class_id = c.id and en.status = 'scratched'),
           (select count(distinct coalesce(en.rider_profile_id::text, en.entrant_id::text))::int from horsegpt.entries en
             where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           (select coalesce(sum(en.fee_cents), 0)::bigint from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           (select p.purse_cents from horsegpt.payout_calc(
              (select count(*)::int from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
              c.entry_fee_cents, c.office_fee_cents, c.added_money_cents, coalesce(c.payback_pct, 100)) p),
           (select coalesce(sum(r.money_cents), 0)::bigint from horsegpt.results r where r.class_id = c.id and r.status in ('official', 'corrected'))
    from horsegpt.classes c where c.event_id = p_event order by c.sort, c.name;
end $$;

create or replace function horsegpt.producer_season_report(p_year int)
returns table (event_id uuid, event_name text, starts_on date, entries int, riders int, fees_cents bigint, paid_out_cents bigint)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.starts_on,
         (select count(*)::int from horsegpt.entries en where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select count(distinct coalesce(en.rider_profile_id::text, en.entrant_id::text))::int from horsegpt.entries en
           where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select coalesce(sum(en.fee_cents), 0)::bigint from horsegpt.entries en where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select coalesce(sum(r.money_cents), 0)::bigint from horsegpt.results r where r.event_id = e.id and r.status in ('official', 'corrected'))
  from horsegpt.events e
  where extract(year from e.starts_on) = p_year and horsegpt.can_run_event(e.id)
  order by e.starts_on;
$$;

-- Results the AI may use (RES-59 'Let the AI use it', RES-70 per-source AI switch, RES-72 suppressions): only rows the member can see.
create or replace function horsegpt.ai_results_search(p_horse text default null, p_rider text default null, p_limit int default 50)
returns table (result_id uuid, event_name text, event_date date, class_name text, division text, place_label text, time_text text,
               money_cents bigint, horse_name text, rider_name text, source_name text, status text, as_of date)
language sql stable set search_path = '' as $$
  select r.id, e.name, e.starts_on, c.name, r.division, case when r.tie_count > 1 then 'T-' || r.place else r.place::text end,
         r.time_text, r.money_cents, r.horse_name, r.rider_name, coalesce(d.name, 'HorseGPT data'), r.status, r.as_of
  from horsegpt.results r join horsegpt.classes c on c.id = r.class_id join horsegpt.events e on e.id = r.event_id
  left join horsegpt.data_sources d on d.id = r.data_source_id
  where c.let_ai_use and (d.id is null or (d.ai_allowed and not d.killed))
    and r.status in ('unofficial', 'official', 'corrected')
    and (p_horse is null or position(lower(p_horse) in lower(coalesce(r.horse_name, ''))) > 0)
    and (p_rider is null or position(lower(p_rider) in lower(coalesce(r.rider_name, ''))) > 0)
  order by e.starts_on desc, c.name, r.place nulls last
  limit greatest(1, least(coalesce(p_limit, 50), 500));
$$;

-- ===========================================================================
-- 9. SERVER-ONLY FUNCTIONS (service role): alerts and public pages. Signed-out visitors never reach tables.
-- ===========================================================================

-- Who to tell that results are up (RES-65, RES-10): watchers of the event, horses and riders, rider page owners, horse owners.
create or replace function horsegpt.results_alert_targets(p_upload uuid)
returns table (user_id uuid, reason text)
language sql stable security definer set search_path = '' as $$
  with r as (select * from horsegpt.results x where x.upload_id = p_upload and x.status in ('official', 'corrected')),
       u as (select * from horsegpt.result_uploads y where y.id = p_upload)
  select distinct w.owner_id, 'watch_event' from horsegpt.watches w join u on w.event_id = u.event_id
   where w.channel <> 'none' and w.alert_kinds && array['results', 'new_results']
  union
  select w.owner_id, 'watch_horse' from horsegpt.watches w join r on w.animal_id = r.animal_id
   where w.channel <> 'none' and w.alert_kinds && array['results', 'new_results']
  union
  select w.owner_id, 'watch_rider' from horsegpt.watches w join r on w.profile_id = r.rider_profile_id
   where w.channel <> 'none' and w.alert_kinds && array['results', 'new_results']
  union
  select p.owner_id, 'rider_page' from horsegpt.profiles p join r on p.id = r.rider_profile_id
  union
  select a.owner_id, 'horse_owner' from horsegpt.animals a join r on a.id = r.animal_id;
$$;

-- Who watches a target for one alert kind (up_next, draw, entries_close...).
create or replace function horsegpt.watchers_for(p_kind text, p_target text, p_alert text)
returns table (user_id uuid, channel text)
language sql stable security definer set search_path = '' as $$
  select w.owner_id, w.channel from horsegpt.watches w
  where w.target_kind = p_kind and w.channel <> 'none' and p_alert = any (w.alert_kinds)
    and coalesce(w.animal_id::text, w.registry_horse_id, w.event_id::text, w.profile_id::text) = p_target;
$$;

-- Is this result fit for a public web page? Event switched to public, class switched on, source released,
-- rider and horse pages not private or hidden, nothing suppressed.
create or replace function horsegpt.result_web_ok(p_result uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.results r
    join horsegpt.events e on e.id = r.event_id
    join horsegpt.classes c on c.id = r.class_id
    left join horsegpt.data_sources d on d.id = r.data_source_id
    left join horsegpt.profiles p on p.id = r.rider_profile_id
    left join horsegpt.animals a on a.id = r.animal_id
    where r.id = p_result and r.status in ('unofficial', 'official', 'corrected')
      and e.status <> 'draft' and e.hidden_at is null and e.show_public and (e.terms_cover_publishing or r.rider_opt_in)
      and c.show_on_horsegpt and c.revoked_at is null
      and (d.id is null or (d.released and not d.killed))
      and (p.id is null or (p.visibility = 'members' and p.hidden_at is null))
      and (a.id is null or (a.visibility = 'members' and a.hidden_at is null))
      and not exists (select 1 from horsegpt.suppressions s where
            (s.target_kind = 'result' and s.value = r.id::text) or (s.target_kind = 'event' and s.value = r.event_id::text)
         or (s.target_kind = 'rider_name' and lower(s.value) = lower(r.rider_name))
         or (s.target_kind = 'horse_name' and lower(s.value) = lower(r.horse_name))
         or (s.target_kind = 'rider_profile' and s.value = r.rider_profile_id::text)
         or (s.target_kind = 'animal' and s.value = r.animal_id::text)
         or (s.target_kind = 'registry_horse' and lower(s.value) = lower(r.registry_horse_id))));
$$;

-- Public event results page (RES-12, RES-64, RES-09 public view). Youth rider pages show their initials-only page name.
create or replace function horsegpt.public_event_page(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'event', jsonb_build_object('name', e.name, 'slug', e.slug, 'kind', e.kind, 'starts_on', e.starts_on, 'ends_on', e.ends_on,
                                'venue', e.venue, 'city', e.city, 'state', e.state, 'status', e.status),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'discipline', c.discipline, 'results', coalesce((
        select jsonb_agg(jsonb_build_object(
          'division', r.division, 'place', case when r.tie_count > 1 then 'T-' || r.place else r.place::text end,
          'time', r.time_text, 'no_time', r.no_time_code, 'money_cents', r.money_cents, 'horse', r.horse_name,
          'rider', case when p.is_minor then p.name else r.rider_name end,
          'status', r.status, 'as_of', r.as_of, 'source', coalesce(d.name, 'HorseGPT data'))
          order by r.division nulls last, r.place nulls last, r.time_seconds)
        from horsegpt.results r left join horsegpt.profiles p on p.id = r.rider_profile_id
        left join horsegpt.data_sources d on d.id = r.data_source_id
        where r.class_id = c.id and horsegpt.result_web_ok(r.id)), '[]'::jsonb)) order by c.sort, c.name)
      from horsegpt.classes c where c.event_id = e.id and c.show_on_horsegpt and c.revoked_at is null), '[]'::jsonb))
  from horsegpt.events e
  where e.slug = p_slug and e.show_public and e.status <> 'draft' and e.hidden_at is null
    and not exists (select 1 from horsegpt.suppressions s where s.target_kind = 'event' and s.value = e.id::text);
$$;

-- Public horse page for a horse in released results (HRS-50).
create or replace function horsegpt.public_horse_results(p_animal uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'horse', jsonb_build_object('name', a.name, 'breed', a.breed, 'sex', a.sex, 'color', a.color, 'foal_year', a.foal_year,
                                'sire', a.sire, 'dam', a.dam),
    'results', (select jsonb_agg(jsonb_build_object('event', e.name, 'date', e.starts_on, 'class', c.name, 'division', r.division,
                  'place', case when r.tie_count > 1 then 'T-' || r.place else r.place::text end, 'time', r.time_text,
                  'money_cents', r.money_cents, 'status', r.status, 'source', coalesce(d.name, 'HorseGPT data')) order by e.starts_on desc)
                from horsegpt.results r join horsegpt.events e on e.id = r.event_id join horsegpt.classes c on c.id = r.class_id
                left join horsegpt.data_sources d on d.id = r.data_source_id
                where r.animal_id = a.id and horsegpt.result_web_ok(r.id)))
  from horsegpt.animals a
  where a.id = p_animal and a.visibility = 'members' and a.hidden_at is null
    and not exists (select 1 from horsegpt.suppressions s where s.target_kind = 'animal' and s.value = a.id::text)
    and exists (select 1 from horsegpt.results r where r.animal_id = a.id and horsegpt.result_web_ok(r.id));
$$;

-- ===========================================================================
-- 10. STORAGE: private bucket "result-files" for results files and claim proofs (folder per member; read by
--     the member and admins only). Horse photos reuse the existing "photos" bucket.
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('result-files', 'result-files', false, 20971520,
        array['text/csv', 'text/plain', 'application/pdf', 'application/vnd.ms-excel',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy horsegpt_result_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'result-files' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_result_files_update on storage.objects for update to authenticated
  using (bucket_id = 'result-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'result-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_result_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'result-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_result_files_select on storage.objects for select to authenticated
  using (bucket_id = 'result-files' and ((storage.foldername(name))[1] = (select auth.uid())::text or horsegpt.is_admin()));

-- ===========================================================================
-- 11. GRANTS (row-level security still decides rows). anon gets nothing.
-- ===========================================================================
revoke all on all tables in schema horsegpt from anon;
do $$ declare t text; begin
  foreach t in array array['horse_links', 'animal_ties', 'animal_transfers', 'animal_photos', 'animal_parentage', 'pedigree_notes',
    'horse_revisions', 'data_fixes', 'stallion_details', 'breedings', 'planned_crosses', 'bloodline_watches', 'programs',
    'program_deadlines', 'program_enrollments', 'data_sources', 'suppressions', 'sale_results', 'sale_notes',
    'producer_applications', 'events', 'event_staff', 'classes', 'class_divisions', 'event_extras', 'entries', 'entry_extras',
    'stall_bookings', 'event_schedule', 'event_updates', 'event_sponsors', 'volunteer_shifts', 'event_rsvps', 'event_sanctions',
    'office_ledger', 'result_column_maps', 'result_uploads', 'result_upload_rows', 'results', 'result_payouts', 'standings',
    'app_runs', 'rider_claims', 'watches', 'show_day_plans', 'share_links'] loop
    execute format('revoke all on horsegpt.%I from anon, authenticated', t);
    execute format('grant all on horsegpt.%I to service_role', t);
    execute format('grant select on horsegpt.%I to authenticated', t);
  end loop;
end $$;
revoke all on horsegpt_lockbox.transfer_codes, horsegpt_lockbox.animal_identifiers, horsegpt_lockbox.upload_rights_tokens
  from public, anon, authenticated;
grant usage on sequence horsegpt.horse_revisions_id_seq to service_role;

grant update (markings, lives_at_profile_id, lives_at_text, jobs, sale_status, unnamed, foaled_on) on horsegpt.animals to authenticated;
grant insert (markings, lives_at_profile_id, lives_at_text, jobs, sale_status, unnamed, foaled_on) on horsegpt.animals to authenticated;
grant insert (animal_id, registry_horse_id, is_primary, matched_by), update (is_primary), delete on horsegpt.horse_links to authenticated;
grant insert (animal_id, path, caption, is_cover, taken_on), update (caption, is_cover, taken_on), delete on horsegpt.animal_photos to authenticated;
grant insert (animal_id, side, parent_animal_id, parent_registry_id, parent_name, source, source_ref),
  update (parent_animal_id, parent_registry_id, parent_name, source, source_ref), delete on horsegpt.animal_parentage to authenticated;
grant insert (animal_id, registry_horse_id, body, visibility), update (body, visibility), delete on horsegpt.pedigree_notes to authenticated;
grant insert (target_kind, target_id, kind, field, suggested_value, other_target_id, note) on horsegpt.data_fixes to authenticated;
grant insert, update (fee_cents, fee_year, fee_note, standing_at_profile_id, station_name, booking_contact, methods, season, incentives,
  accepting_bookings), delete on horsegpt.stallion_details to authenticated;
grant insert (season_year, mare_animal_id, mare_registry_id, mare_name, stallion_animal_id, stallion_registry_id, stallion_name, method,
  bred_dates, status, checked_on, due_on, foaled_on, foal_animal_id, foal_sex, foal_color, notes),
  update (season_year, mare_registry_id, mare_name, stallion_registry_id, stallion_name, method, bred_dates, status, checked_on, due_on,
  foaled_on, foal_animal_id, foal_sex, foal_color, notes), delete on horsegpt.breedings to authenticated;
grant insert, update, delete on horsegpt.planned_crosses, horsegpt.bloodline_watches, horsegpt.sale_notes, horsegpt.result_column_maps,
  horsegpt.watches, horsegpt.show_day_plans to authenticated;
grant insert, update, delete on horsegpt.programs, horsegpt.program_deadlines, horsegpt.data_sources, horsegpt.suppressions,
  horsegpt.sale_results, horsegpt.standings to authenticated; -- admin-only by policy
grant insert (animal_id, program_id, program_name, enrollment_no, year, nominator_name, owner_at_enrollment, paid_status, paid_through,
  entry_id, notes), update (program_id, program_name, enrollment_no, year, nominator_name, owner_at_enrollment, paid_status, paid_through,
  entry_id, notes), delete on horsegpt.program_enrollments to authenticated;
grant insert (profile_id, org_name, about, website) on horsegpt.producer_applications to authenticated;
grant insert (producer_profile_id, name, slug, kind, disciplines, starts_on, ends_on, venue, city, state, lat, lng, timezone,
  entries_open_at, entries_close_at, status, terms_cover_publishing, show_public, about, flyer_path, venue_map_path, payment_link, contact,
  added_money_cents),
  update (producer_profile_id, name, slug, kind, disciplines, starts_on, ends_on, venue, city, state, lat, lng, timezone,
  entries_open_at, entries_close_at, status, terms_cover_publishing, show_public, about, flyer_path, venue_map_path, payment_link, contact,
  added_money_cents), delete on horsegpt.events to authenticated;
grant insert (event_id, user_id, role), delete on horsegpt.event_staff to authenticated;
grant insert, update, delete on horsegpt.classes, horsegpt.class_divisions, horsegpt.event_extras, horsegpt.event_schedule,
  horsegpt.event_sponsors, horsegpt.event_sanctions, horsegpt.volunteer_shifts to authenticated;
grant insert (event_id, class_id, kind, message) on horsegpt.event_updates to authenticated;
grant insert (event_id, status, guests), update (status, guests), delete on horsegpt.event_rsvps to authenticated;
grant insert (event_id, kind, amount_cents, entry_id, payer_name, note, device_id, client_uuid) on horsegpt.office_ledger to authenticated;
grant insert (event_id, class_id, rider_profile_id, rider_name, animal_id, registry_horse_id, horse_name, team_role, partner_entry_id,
  start_pref, division_pick, notes),
  update (rider_profile_id, rider_name, horse_name, status, back_number, draw_position, ride_at, drag_before, team_role, partner_entry_id,
  start_pref, division_pick, notes) on horsegpt.entries to authenticated;
grant insert (event_id, event_extra_id, entry_id, qty), delete on horsegpt.entry_extras to authenticated;
grant insert (event_id, event_extra_id, kind, arrive_on, depart_on, qty, animal_id, note),
  update (status, stall_label, note, arrive_on, depart_on, qty) on horsegpt.stall_bookings to authenticated;
grant insert (event_id, org_profile_id, file_path, file_name, format, format_profile_id, version, replaces_upload_id),
  update (file_path, file_name, format, format_profile_id), delete on horsegpt.result_uploads to authenticated;
grant insert (upload_id, row_no, raw, class_name, class_id, division, go_round, place, horse_name, rider_name, owner_name, registration_no,
  member_no, time_text, time_seconds, score, points, money_cents, no_time_code, back_number, run_order, payee_role, issues, match_status,
  matched_animal_id, matched_rider_profile_id),
  update (raw, class_name, class_id, division, go_round, place, horse_name, rider_name, owner_name, registration_no, member_no, time_text,
  time_seconds, score, points, money_cents, no_time_code, back_number, run_order, payee_role, issues, match_status, matched_animal_id,
  matched_rider_profile_id), delete on horsegpt.result_upload_rows to authenticated;
grant insert (animal_id, horse_name, rider_profile_id, rider_name, event_id, event_name, class_name, discipline, division, run_on,
  time_seconds, time_text, score, place, money_cents, points, entry_fee_cents, source, report_date, upload_id, proof_path, source_url,
  matched_result_id, visibility, notes),
  update (animal_id, horse_name, rider_profile_id, rider_name, event_id, event_name, class_name, discipline, division, run_on,
  time_seconds, time_text, score, place, money_cents, points, entry_fee_cents, source, report_date, upload_id, proof_path, source_url,
  matched_result_id, visibility, notes), delete on horsegpt.app_runs to authenticated;
grant insert (rider_profile_id, result_ids, rider_name, note) on horsegpt.rider_claims to authenticated;

-- Functions: nothing for PUBLIC or anon. Members get the RPCs; the server (service role) gets the public-page,
-- token and alert functions; internal and trigger functions are callable by nobody.
do $$
declare
  v_user_fns text[] := array['animal_tie_level', 'has_animal_tie', 'can_view_animal', 'can_edit_animal', 'can_manage_animal',
    'can_enter_animal', 'owns_profile', 'can_view_profile', 'rider_visible', 'is_producer', 'can_staff_event', 'can_run_event',
    'is_event_scorer', 'can_view_event', 'd_cutoffs', 'payout_rule_ok_nbha', 'payout_calc', 'show_day_steps',
    'horse_add_from_registry', 'registry_link_lookup', 'tie_add', 'tie_respond', 'tie_end', 'tie_set_permission',
    'animal_transfer_offer', 'animal_claim', 'animal_claim_with_code', 'animal_transfer_respond', 'animal_transfer_cancel',
    'admin_decide_claim', 'animal_identifier_add', 'animal_identifier_remove', 'animal_identifiers', 'animal_find_by_number',
    'admin_review_fix', 'share_link_create', 'share_link_revoke', 'my_horses', 'my_horse_groups', 'animal_search',
    'animal_name_check', 'profile_horses', 'stallion_search', 'my_program_deadlines', 'admin_decide_producer', 'admin_set_source',
    'admin_hide_event', 'event_set_arena_status', 'volunteer_take', 'volunteer_drop', 'producer_draw_class', 'event_draw_list',
    'live_class_board', 'office_save_run', 'class_finalize', 'class_purse', 'upload_rights_link', 'upload_ready', 'publish_upload',
    'upload_payout_check', 'result_correct', 'revoke_results', 'result_opt_in', 'admin_decide_rider_claim', 'app_run_request_verify',
    'app_run_verify', 'class_results', 'competition_record', 'earnings_summary', 'money_lines', 'personal_bests', 'leaderboard',
    'earnings_by_registry_ids', 'event_search', 'my_entries', 'my_event_total', 'my_event_dates', 'producer_event_report',
    'producer_season_report', 'ai_results_search'];
  v_service_fns text[] := array['share_link_resolve', 'confirm_upload_rights', 'publish_due_uploads', 'results_alert_targets',
    'watchers_for', 'public_event_page', 'public_horse_results', 'bloodline_watchers', 'result_web_ok'];
  v_internal_fns text[] := array['_animal_do_transfer', '_publish_upload', 'is_suppressed', 'result_public_ok',
    'animals_add_owner_tie', 'guard_animal_owner_fields', 'animals_log_history', 'horse_links_sync', 'guard_events', 'guard_entries',
    'guard_entry_extras', 'guard_stall_bookings', 'guard_data_fixes'];
  r record;
begin
  for r in select p.oid::regprocedure f, p.proname from pg_proc p
           where p.pronamespace = 'horsegpt'::regnamespace
             and p.proname = any (v_user_fns || v_service_fns || v_internal_fns) loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    execute format('grant execute on function %s to service_role', r.f);
    if r.proname = any (v_user_fns) then
      execute format('grant execute on function %s to authenticated', r.f);
    end if;
  end loop;
end $$;
-- is_suppressed and result_public_ok run inside policies as their definer; members call them only through policies.
grant execute on function horsegpt.is_suppressed(text, text) to authenticated;
grant execute on function horsegpt.result_public_ok(uuid, uuid, uuid, uuid, uuid, boolean, text, text, uuid, text) to authenticated;

-- ===========================================================================
-- 12. PUBLISH SESSION: every 10 minutes (only where pg_cron is installed; live HorseGPT APP has it).
-- ===========================================================================
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-publish-due', '*/10 * * * *', 'select horsegpt.publish_due_uploads()');
  end if;
end $$;
