-- HorseGPT: backend pieces the screen builder (job A) found missing (2026-12-16). Schemas horsegpt and
-- horsegpt_lockbox only. Nothing here touches fleet_ops, mail, public, yalls_id, sign-up (handle_new_user) or the
-- invite functions (invite_preview, invite_email_ok, invite_status are NOT changed).
-- Undo: supabase/undo/UNDO_20261216230000_horsegpt_screen_gaps.sql
--
-- WHAT THIS ADDS, IN PLAIN WORDS
--  1. Uploads and records
--     * uploads.note, uploads.review (the member's review card answers), uploads.member_status ('saved' or
--       'nothing_saved', set by the member) and upload_set_review(upload, review jsonb).
--     * upload_link_record now also works while the file is still queued or being read.
--     * app_runs.run_on may be empty (date not known yet).
--     * care_records.animal_id may be empty when the record is barn-wide (care_records.barn_id); a general
--       "Note" kind (note_<area>) in every area; care_note_add() to write one.
--     * animal_parentage takes any ancestor up to 5 generations ('sire', 'dam', 'sire.dam', 'dam.sire.sire' ...)
--       by registry id or name (animal_ancestor_set), and each parent line has a trust level T1..T5.
--  2. Community records (built on the existing data_fixes = "This is wrong" claims)
--     * trust_levels (T1..T5 with their names), data_fixes + label, current_value, reason, link, evidence
--       (upload ids), trust_level, appeal_of, producer answer columns, status 'withdrawn'.
--     * data_fix_events (append-only claim timeline), record_votes, record_reputation, event_claims.
--     * record_vote, records_audit_queue, records_withdraw_claim, records_appeal_claim, records_producer_respond,
--       records_claim_timeline, my_record_trust, event_claim_submit, admin_decide_event_claim.
--     * Views sire_offspring_results_v and sire_stats_v (security_invoker: they show only rows the reader may see;
--       only T1-T4 parentage and official or corrected results count).
--  3. People on a horse (built on the existing animal_ties)
--     * animal_ties + party_name (people who are not members), share_pct, joint_no_split, is_primary,
--       can_add_records, request_note; roles vet, care, staff and client.
--     * tie_add_by_name (with an optional email kept only as a hash in the lockbox) and ties_claim_by_email.
--     * ownership_changes + ownership_change_lines, ownership_change_propose / ownership_change_answer
--       (7-day cool-down, refused while a dispute is open or, for a sale, while a lien is open).
--     * animal_leases (lease_offer, lease_respond, lease_end), animal_liens, animal_disputes (people_dispute_open,
--       admin_dispute_settle; an open dispute freezes the horse's people lines), people_history (append-only),
--       people_make_primary, page_access_request, tie_set_can_add_records, can_add_animal_records.
--  4. Messages and posts
--     * dm_members.state: a first message from someone you don't follow (and don't share a team with) lands in
--       Requests. dm_inbox('main'|'requests') with last_from_me and the other person's read time (read receipt),
--       dm_requests(), dm_answer_request(thread, accept), dm_thread_seen(thread).
--     * posts audience 'only_me', reactions 'helpful' and 'well_done', post tags on events.
--  5. Support and admin
--     * support ticket topic 'chat', my_reports(), admin_set_ticket_status(), admin_find_members with
--       invited_by_name, invites_made, reports_against, a status filter and paging (dropped and re-made: the old
--       columns come first, in the same order; new columns are added at the end).
--  6. Sign-up page: invite_email_hint(code) for signed-out visitors. It never returns the email, only a masked hint
--     (first letter, ***, @domain), only for a usable code, and is rate limited (30 per IP per 10 minutes).
--
-- CHANGES TO EXISTING OBJECTS (called out)
--   Replaced function bodies (same signatures): upload_link_record, tie_add (roles list only), post_visible.
--   Dropped and re-made: admin_find_members(text) -> admin_find_members(text, text, int, int).
--   Replaced policies: care_records_select/insert/update/delete, post_tags_insert.
--   Replaced check constraints: animal_parentage side, animal_ties role and one-party, data_fixes status,
--   posts audience, post_reactions kind, post_tags tag_kind, support_tickets topic.

-- ===========================================================================
-- 1. UPLOADS AND RECORDS
-- ===========================================================================
alter table horsegpt.uploads
  add column if not exists note text check (note is null or char_length(note) <= 1000),
  add column if not exists review jsonb check (review is null or (jsonb_typeof(review) = 'object' and pg_column_size(review) <= 20000)),
  add column if not exists member_status text check (member_status is null or member_status in ('saved', 'nothing_saved')),
  add column if not exists member_status_at timestamptz;
grant update (note) on horsegpt.uploads to authenticated;

-- The member's own review of a file: any answers as a JSON object; "status": "saved" | "nothing_saved" and
-- "note" are also copied to their columns.
create or replace function horsegpt.upload_set_review(p_upload uuid, p_review jsonb)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_status text;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload
       and u.owner_id = (select auth.uid()) and u.status <> 'undone') then
    raise exception 'HG_NOT_OWNER: only the person who added the file can do that' using errcode = '42501';
  end if;
  if p_review is null or jsonb_typeof(p_review) <> 'object' or pg_column_size(p_review) > 20000 then
    raise exception 'HG_BAD_REVIEW: send the review as an object' using errcode = '22023';
  end if;
  v_status := p_review ->> 'status';
  if v_status is not null and v_status not in ('saved', 'nothing_saved') then
    raise exception 'HG_BAD_STATUS: saved or nothing_saved' using errcode = '22023';
  end if;
  update horsegpt.uploads u
     set review = p_review,
         member_status = coalesce(v_status, u.member_status),
         member_status_at = case when v_status is not null then now() else u.member_status_at end,
         note = case when p_review ? 'note' then nullif(left(btrim(coalesce(p_review ->> 'note', '')), 1000), '') else u.note end
   where u.id = p_upload;
  perform horsegpt.records_log(p_upload, null, 'member_review', null, v_status, null);
end $$;

-- Same as before, but also while the file is queued or being read (the app links the horse it was added from).
create or replace function horsegpt.upload_link_record(p_upload uuid, p_target_kind text, p_target_id uuid,
  p_action text default 'created', p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload
       and u.owner_id = (select auth.uid()) and u.status in ('queued', 'reading', 'needs_review', 'saved')) then
    raise exception 'HG_NOT_OWNER: only the person who added the file can do that' using errcode = '42501';
  end if;
  if p_action not in ('created', 'linked', 'changed') or p_target_id is null then
    raise exception 'HG_BAD_ACTION: created, linked or changed' using errcode = '22023';
  end if;
  if p_target_kind = 'animal' and not exists (
      select 1 from horsegpt.animals a where a.id = p_target_id
        and (a.owner_id = (select auth.uid()) or (p_action = 'linked' and a.visibility = 'members'))) then
    raise exception 'HG_NOT_FOUND: that horse was not found' using errcode = '22023';
  end if;
  if p_target_kind = 'membership' and not exists (
      select 1 from horsegpt.memberships m where m.id = p_target_id and m.owner_id = (select auth.uid())) then
    raise exception 'HG_NOT_FOUND: that membership was not found' using errcode = '22023';
  end if;
  insert into horsegpt.upload_links (upload_id, target_kind, target_id, action, note)
  values (p_upload, p_target_kind, p_target_id, p_action, nullif(left(btrim(coalesce(p_note, '')), 300), ''))
  on conflict (upload_id, target_kind, target_id) do update set action = excluded.action, undone_at = null
  returning id into v_id;
  return v_id;
end $$;

-- A run whose date is not known yet.
alter table horsegpt.app_runs alter column run_on drop not null;

-- Barn-wide care records (no horse) and a general note kind in every area.
alter table horsegpt.care_records add column if not exists barn_id uuid references horsegpt.profiles (id) on delete cascade;
alter table horsegpt.care_records alter column animal_id drop not null;
alter table horsegpt.care_records add constraint care_records_horse_or_barn check (animal_id is not null or barn_id is not null);
create index if not exists care_records_barn_idx on horsegpt.care_records (barn_id, area_code, occurred_on desc);
insert into horsegpt.care_record_kinds (kind, area_code, name)
select 'note_' || m.code, m.code, 'Note' from horsegpt.management_areas m
on conflict do nothing;

-- ===========================================================================
-- 3a. PEOPLE: animal_ties additions (needed by the care rules below)
-- ===========================================================================
alter table horsegpt.animal_ties
  add column if not exists party_name text check (party_name is null or char_length(btrim(party_name)) between 1 and 120),
  add column if not exists share_pct numeric(5, 2) check (share_pct is null or share_pct between 0 and 100),
  add column if not exists joint_no_split boolean not null default false,
  add column if not exists is_primary boolean not null default false,
  add column if not exists can_add_records boolean not null default false,
  add column if not exists request_note text check (request_note is null or char_length(request_note) <= 500);
alter table horsegpt.animal_ties drop constraint if exists animal_ties_one_party;
alter table horsegpt.animal_ties add constraint animal_ties_one_party
  check (num_nonnulls(party_user_id, party_profile_id, party_name) = 1);
alter table horsegpt.animal_ties drop constraint if exists animal_ties_role_check;
alter table horsegpt.animal_ties add constraint animal_ties_role_check check (role in ('owner', 'co_owner', 'breeder', 'rider',
  'trainer', 'lessee', 'lessor', 'nominator', 'stallion_manager', 'standing_location', 'lives_at', 'media_manager',
  'barn_manager', 'agent', 'vet', 'care', 'staff', 'client', 'other'));
alter table horsegpt.animal_ties add constraint animal_ties_share_owners_only
  check ((share_pct is null and not joint_no_split) or role in ('owner', 'co_owner'));
create unique index if not exists animal_ties_one_primary on horsegpt.animal_ties (animal_id) where is_primary and status = 'active';

-- May the signed-in member add (not change) records for this horse in this area? Through an active tie with
-- "can add records"; health and money areas still need the horse's own care access.
create or replace function horsegpt.can_add_animal_records(p_animal uuid, p_area text default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.can_edit_animal(p_animal)
    or (horsegpt._area_sens(p_area) = 'general' and exists (
          select 1 from horsegpt.animal_ties t
          where t.animal_id = p_animal and t.party_user_id = (select auth.uid()) and t.status = 'active'
            and t.can_add_records and (t.end_date is null or t.end_date >= current_date))));
$$;

-- care_records rules: horse records follow the horse (as before); barn-wide records follow the barn and the area's
-- health / money switch; you always see records you added; "can add records" ties may add.
drop policy if exists care_records_select on horsegpt.care_records;
drop policy if exists care_records_insert on horsegpt.care_records;
drop policy if exists care_records_update on horsegpt.care_records;
drop policy if exists care_records_delete on horsegpt.care_records;
create policy care_records_select on horsegpt.care_records for select to authenticated
  using (created_by = (select auth.uid())
         or case when animal_id is not null then horsegpt.can_see_horse(animal_id, area_code)
                 else horsegpt.event_can(created_by, barn_id, null, area_code, null, 'team', false) end);
create policy care_records_insert on horsegpt.care_records for insert to authenticated
  with check (created_by = (select auth.uid())
              and case when animal_id is not null
                       then horsegpt.can_edit_horse(animal_id, area_code) or horsegpt.can_add_animal_records(animal_id, area_code)
                       else horsegpt.event_can(created_by, barn_id, null, area_code, null, 'team', true) end);
create policy care_records_update on horsegpt.care_records for update to authenticated
  using (case when animal_id is not null then horsegpt.can_edit_horse(animal_id, area_code)
              else horsegpt.event_can(created_by, barn_id, null, area_code, null, 'team', true) end)
  with check (case when animal_id is not null then horsegpt.can_edit_horse(animal_id, area_code)
                   else horsegpt.event_can(created_by, barn_id, null, area_code, null, 'team', true) end);
create policy care_records_delete on horsegpt.care_records for delete to authenticated
  using (case when animal_id is not null then horsegpt.can_edit_horse(animal_id, area_code)
              else horsegpt.event_can(created_by, barn_id, null, area_code, null, 'team', true) end);

-- A general note in any area, on a horse or barn-wide. Runs with the member's own rules.
create or replace function horsegpt.care_note_add(p_area text, p_body text, p_animal uuid default null, p_barn uuid default null,
  p_occurred_on date default null, p_title text default null)
returns uuid language plpgsql volatile set search_path = '' as $$
declare v_id uuid;
begin
  if nullif(btrim(coalesce(p_body, '')), '') is null or char_length(p_body) > 4000 then
    raise exception 'HG_BAD_NOTE: write the note (up to 4000 characters)' using errcode = '22023';
  end if;
  if p_animal is null and p_barn is null then
    raise exception 'HG_BAD_TARGET: pick a horse or a barn' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.care_record_kinds k where k.kind = 'note_' || p_area and k.area_code = p_area) then
    raise exception 'HG_BAD_KIND: unknown area' using errcode = '22023';
  end if;
  insert into horsegpt.care_records (animal_id, barn_id, area_code, kind, occurred_on, title, details)
  values (p_animal, p_barn, p_area, 'note_' || p_area, coalesce(p_occurred_on, current_date),
          nullif(left(btrim(coalesce(p_title, '')), 200), ''), jsonb_build_object('body', btrim(p_body)))
  returning id into v_id;
  return v_id;
end $$;

-- Any ancestor, by registry id or name (or a HorseGPT horse), up to 5 generations; with a trust level.
alter table horsegpt.animal_parentage drop constraint if exists animal_parentage_side_check;
alter table horsegpt.animal_parentage add constraint animal_parentage_side_check
  check (side ~ '^(sire|dam)(\.(sire|dam)){0,4}$');
alter table horsegpt.animal_parentage
  add column if not exists trust_level smallint not null default 5 check (trust_level between 1 and 5);

-- T1 registry, T2 admin/producer, T3 published web source, T4 member with proof (upload or link), T5 typed in.
-- Members can only reach T4 (with a source reference) or T5; staff and the server set the higher levels.
create or replace function horsegpt.parentage_trust()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_priv boolean := (select auth.uid()) is null or horsegpt.is_admin();
begin
  if v_priv then
    if (tg_op = 'INSERT' and new.trust_level = 5)
       or (tg_op = 'UPDATE' and new.trust_level = old.trust_level and new.source is distinct from old.source) then
      new.trust_level := case new.source when 'registry' then 1 when 'admin' then 2 when 'web' then 3 when 'upload' then 4 else 5 end;
    end if;
  else
    new.trust_level := case when new.source in ('upload', 'web', 'registry') and nullif(btrim(coalesce(new.source_ref, '')), '') is not null
                            then 4 else 5 end;
  end if;
  return new;
end $$;
create trigger animal_parentage_trust before insert or update on horsegpt.animal_parentage
  for each row execute function horsegpt.parentage_trust();

create or replace function horsegpt.animal_ancestor_set(p_animal uuid, p_path text, p_registry_id text default null,
  p_name text default null, p_parent_animal uuid default null, p_source text default 'user', p_source_ref text default null)
returns void language plpgsql volatile set search_path = '' as $$
begin
  if p_path is null or p_path !~ '^(sire|dam)(\.(sire|dam)){0,4}$' then
    raise exception 'HG_BAD_PATH: sire, dam, sire.dam ... up to 5 generations' using errcode = '22023';
  end if;
  if num_nonnulls(nullif(btrim(coalesce(p_registry_id, '')), ''), nullif(btrim(coalesce(p_name, '')), ''), p_parent_animal) = 0 then
    raise exception 'HG_BAD_INPUT: give a registry id, a name or a horse' using errcode = '22023';
  end if;
  insert into horsegpt.animal_parentage (animal_id, side, parent_animal_id, parent_registry_id, parent_name, source, source_ref)
  values (p_animal, p_path, p_parent_animal, nullif(btrim(coalesce(p_registry_id, '')), ''), nullif(btrim(coalesce(p_name, '')), ''),
          case when p_source in ('user', 'upload', 'web') then p_source else 'user' end, left(p_source_ref, 300))
  on conflict (animal_id, side) do update
    set parent_animal_id = excluded.parent_animal_id, parent_registry_id = excluded.parent_registry_id,
        parent_name = excluded.parent_name, source = excluded.source, source_ref = excluded.source_ref;
end $$;

-- ===========================================================================
-- 2. COMMUNITY RECORDS
-- ===========================================================================
create table horsegpt.trust_levels (
  level smallint primary key check (level between 1 and 5),
  code text not null unique check (code ~ '^T[1-5]$'),
  name text not null,
  what_puts_it_there text not null,
  who_can_overrule text not null
);
insert into horsegpt.trust_levels (level, code, name, what_puts_it_there, who_can_overrule) values
  (1, 'T1', 'Association verified', 'A matching association or registry record, or a DNA report', 'Only another T1 record, plus staff review'),
  (2, 'T2', 'Producer verified', 'Uploaded or confirmed by a verified producer or show secretary', 'T1 only, or an upheld appeal with T1 or T2 evidence'),
  (3, 'T3', 'Published source', 'Copied from a public results page or sheet that has a link', 'T1 or T2, or an upheld appeal'),
  (4, 'T4', 'Community, with proof', 'A member upload with evidence (photo, payout stub, producer email)', 'Anything higher, or an upheld appeal'),
  (5, 'T5', 'Community, unproven', 'Typed in with no evidence; kept out of leaderboards and sire stats', 'Anyone with evidence');

alter table horsegpt.data_fixes
  add column if not exists label text check (label is null or char_length(label) <= 120),
  add column if not exists current_value text check (current_value is null or char_length(current_value) <= 500),
  add column if not exists reason text check (reason is null or char_length(reason) <= 280),
  add column if not exists link text check (link is null or (link ~ '^https?://[^ ]+$' and char_length(link) <= 1000)),
  add column if not exists evidence uuid[] not null default '{}' check (cardinality(evidence) <= 10),
  add column if not exists trust_level smallint not null default 5 check (trust_level between 1 and 5),
  add column if not exists appeal_of uuid references horsegpt.data_fixes (id) on delete set null,
  add column if not exists withdrawn_at timestamptz,
  add column if not exists producer_answer text check (producer_answer is null or producer_answer in ('agree', 'disagree', 'note')),
  add column if not exists producer_note text check (producer_note is null or char_length(producer_note) <= 1000),
  add column if not exists producer_by uuid references auth.users (id) on delete set null,
  add column if not exists producer_at timestamptz;
alter table horsegpt.data_fixes drop constraint if exists data_fixes_status_check;
alter table horsegpt.data_fixes add constraint data_fixes_status_check
  check (status in ('open', 'accepted', 'rejected', 'done', 'withdrawn'));
create unique index if not exists data_fixes_one_appeal on horsegpt.data_fixes (appeal_of) where appeal_of is not null;
create index if not exists data_fixes_producer_by_idx on horsegpt.data_fixes (producer_by);
grant insert (label, current_value, reason, link, evidence) on horsegpt.data_fixes to authenticated;

-- The claim's horse / event, when the target is one (or a result of one).
create or replace function horsegpt.data_fix_animal(p_kind text, p_target text)
returns uuid language sql stable security definer set search_path = '' as $$
  select case
    when p_target !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then null
    when p_kind = 'animal' then p_target::uuid
    when p_kind = 'result' then (select r.animal_id from horsegpt.results r where r.id = p_target::uuid)
    else null end;
$$;
create or replace function horsegpt.data_fix_event(p_kind text, p_target text)
returns uuid language sql stable security definer set search_path = '' as $$
  select case
    when p_target !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then null
    when p_kind = 'event' then p_target::uuid
    when p_kind = 'result' then (select r.event_id from horsegpt.results r where r.id = p_target::uuid)
    when p_kind = 'class' then (select c.event_id from horsegpt.classes c where c.id = p_target::uuid)
    else null end;
$$;

-- Members' claims: evidence must be their own uploads; a claim with evidence or a link is T4, without is T5.
create or replace function horsegpt.guard_data_fix_claim()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then
    if exists (select 1 from unnest(new.evidence) e(id)
               where not exists (select 1 from horsegpt.uploads u where u.id = e.id and u.owner_id = new.reporter)) then
      raise exception 'HG_BAD_EVIDENCE: attach your own uploads' using errcode = '22023';
    end if;
    new.trust_level := case when cardinality(new.evidence) > 0 or new.link is not null then 4 else 5 end;
  end if;
  return new;
end $$;
create trigger data_fixes_claim_guard before insert on horsegpt.data_fixes
  for each row execute function horsegpt.guard_data_fix_claim();

-- Claim timeline: append-only, written by triggers.
create table horsegpt.data_fix_events (
  id bigint generated always as identity primary key,
  fix_id uuid not null,   -- loose link to data_fixes (kept even if the claim goes away)
  action text not null check (action ~ '^[a-z0-9_]{2,40}$'),
  actor uuid,             -- null for votes (voters stay private) and the server
  note text check (note is null or char_length(note) <= 1000),
  at timestamptz not null default now()
);
create index data_fix_events_fix_idx on horsegpt.data_fix_events (fix_id, at);
create trigger data_fix_events_no_update before update or delete on horsegpt.data_fix_events
  for each row execute function horsegpt.research_refuse_change();
create trigger data_fix_events_no_truncate before truncate on horsegpt.data_fix_events
  for each statement execute function horsegpt.research_refuse_change();

-- Votes in audits (one per member per claim; changeable while the claim is open).
create table horsegpt.record_votes (
  fix_id uuid not null references horsegpt.data_fixes (id) on delete cascade,
  voter uuid not null references auth.users (id) on delete cascade,
  vote text not null check (vote in ('agree', 'disagree', 'cant_tell')),
  note text check (note is null or char_length(note) <= 500),
  weight smallint not null default 1 check (weight between 1 and 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (fix_id, voter)
);
create index record_votes_voter_idx on horsegpt.record_votes (voter, created_at desc);

-- Each member's record work: accepted / rejected claims and votes (kept by triggers and record_vote).
create table horsegpt.record_reputation (
  user_id uuid primary key references auth.users (id) on delete cascade,
  accepted int not null default 0 check (accepted >= 0),
  rejected int not null default 0 check (rejected >= 0),
  withdrawn int not null default 0 check (withdrawn >= 0),
  votes int not null default 0 check (votes >= 0),
  appeal_banned_until timestamptz,
  updated_at timestamptz not null default now()
);

-- A producer or show secretary asks to run an event page someone else added.
create table horsegpt.event_claims (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  claimer uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('producer', 'secretary')),
  proof_link text check (proof_link is null or (proof_link ~ '^https://[^ ]+$' and char_length(proof_link) <= 1000)),
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  created_at timestamptz not null default now()
);
create unique index event_claims_one_pending on horsegpt.event_claims (event_id, claimer) where status = 'pending';
create index event_claims_claimer_idx on horsegpt.event_claims (claimer);
create index event_claims_decided_by_idx on horsegpt.event_claims (decided_by);

-- Rights in community records: 1 new, 2 may vote (account 14+ days and 10 accepted), 3 trusted auditor
-- (50 accepted; vote counts double), 4 staff.
create or replace function horsegpt._record_rights(p_user uuid)
returns smallint language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from horsegpt.admins ad where ad.user_id = p_user) then 4
    when coalesce((select r.accepted from horsegpt.record_reputation r where r.user_id = p_user), 0) >= 50 then 3
    when coalesce((select r.accepted from horsegpt.record_reputation r where r.user_id = p_user), 0) >= 10
         and exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.created_at <= now() - interval '14 days') then 2
    else 1 end::smallint;
$$;

create or replace function horsegpt.data_fixes_track()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into horsegpt.data_fix_events (fix_id, action, actor, note)
    values (new.id, case when new.appeal_of is null then 'filed' else 'appeal_filed' end, new.reporter, new.reason);
    if new.appeal_of is not null then
      insert into horsegpt.data_fix_events (fix_id, action, actor, note) values (new.appeal_of, 'appealed', new.reporter, new.id::text);
    end if;
    return null;
  end if;
  if new.status is distinct from old.status then
    insert into horsegpt.data_fix_events (fix_id, action, actor, note) values (new.id, new.status, v_uid, new.review_note);
    insert into horsegpt.record_reputation (user_id) values (new.reporter) on conflict (user_id) do nothing;
    update horsegpt.record_reputation r
       set accepted = r.accepted + case when new.status in ('accepted', 'done') and old.status not in ('accepted', 'done') then 1 else 0 end,
           rejected = r.rejected + case when new.status = 'rejected' then 1 else 0 end,
           withdrawn = r.withdrawn + case when new.status = 'withdrawn' then 1 else 0 end,
           updated_at = now()
     where r.user_id = new.reporter;
  end if;
  if new.producer_answer is distinct from old.producer_answer then
    insert into horsegpt.data_fix_events (fix_id, action, actor, note)
    values (new.id, 'producer_' || new.producer_answer, new.producer_by, new.producer_note);
  end if;
  if new.trust_level is distinct from old.trust_level then
    insert into horsegpt.data_fix_events (fix_id, action, actor) values (new.id, 'trust_t' || new.trust_level, v_uid);
  end if;
  return null;
end $$;
create trigger data_fixes_track after insert or update on horsegpt.data_fixes
  for each row execute function horsegpt.data_fixes_track();

-- Vote on a claim in the audit queue. Not on your own claim, not when you hold a role on the horse (recusal),
-- 30 a day, a note is needed to disagree.
create or replace function horsegpt.record_vote(p_fix uuid, p_vote text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); f horsegpt.data_fixes%rowtype; v_rights smallint; v_animal uuid; v_new boolean;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.data_fixes where id = p_fix;
  if not found or f.status <> 'open' then raise exception 'HG_NOT_OPEN: this claim is not open' using errcode = '22023'; end if;
  if f.reporter = v_me then raise exception 'HG_OWN_CLAIM: you cannot vote on your own claim' using errcode = '42501'; end if;
  v_rights := horsegpt._record_rights(v_me);
  if v_rights < 2 then
    raise exception 'HG_NOT_YET: voting opens after 14 days and 10 accepted uploads or fixes' using errcode = '42501';
  end if;
  v_animal := horsegpt.data_fix_animal(f.target_kind, f.target_id);
  if v_animal is not null and (horsegpt.can_edit_animal(v_animal) or horsegpt.has_animal_tie(v_animal)) then
    raise exception 'HG_RECUSED: you hold a role on this horse' using errcode = '42501';
  end if;
  if v_animal is not null and not horsegpt.can_view_animal(v_animal) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  if p_vote not in ('agree', 'disagree', 'cant_tell') then raise exception 'HG_BAD_VOTE: agree, disagree or cant_tell' using errcode = '22023'; end if;
  if p_vote = 'disagree' and nullif(btrim(coalesce(p_note, '')), '') is null then
    raise exception 'HG_NOTE_NEEDED: say why you disagree' using errcode = '22023';
  end if;
  if v_rights < 4 and (select count(*) from horsegpt.record_votes v where v.voter = v_me and v.updated_at > now() - interval '1 day') >= 30 then
    raise exception 'HG_RATE_LIMIT: 30 votes a day' using errcode = '54000';
  end if;
  v_new := not exists (select 1 from horsegpt.record_votes v where v.fix_id = p_fix and v.voter = v_me);
  insert into horsegpt.record_votes (fix_id, voter, vote, note, weight)
  values (p_fix, v_me, p_vote, nullif(left(btrim(coalesce(p_note, '')), 500), ''), case when v_rights >= 3 then 2 else 1 end)
  on conflict (fix_id, voter) do update set vote = excluded.vote, note = excluded.note, weight = excluded.weight, updated_at = now();
  if v_new then
    insert into horsegpt.data_fix_events (fix_id, action) values (p_fix, 'vote');
    insert into horsegpt.record_reputation (user_id, votes) values (v_me, 1)
    on conflict (user_id) do update set votes = horsegpt.record_reputation.votes + 1, updated_at = now();
  end if;
end $$;

-- The audit queue for members who may vote: open claims by others, on horses they can see, not ones they are
-- recused from; appeals first, then oldest. Vote counts are weighted.
create or replace function horsegpt.records_audit_queue(p_limit int default 50)
returns table (fix_id uuid, target_kind text, target_id text, kind text, field text, label text, current_value text,
               suggested_value text, reason text, link text, has_evidence boolean, trust_level smallint, is_appeal boolean,
               producer_answer text, agree int, disagree int, cant_tell int, my_vote text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() or horsegpt._record_rights(v_me) < 2 then
    raise exception 'HG_NOT_YET: the audit queue opens after 14 days and 10 accepted uploads or fixes' using errcode = '42501';
  end if;
  return query
  select f.id, f.target_kind, f.target_id, f.kind, f.field, f.label, f.current_value, f.suggested_value, f.reason, f.link,
         cardinality(f.evidence) > 0, f.trust_level, f.appeal_of is not null, f.producer_answer,
         coalesce((select sum(v.weight)::int from horsegpt.record_votes v where v.fix_id = f.id and v.vote = 'agree'), 0),
         coalesce((select sum(v.weight)::int from horsegpt.record_votes v where v.fix_id = f.id and v.vote = 'disagree'), 0),
         coalesce((select sum(v.weight)::int from horsegpt.record_votes v where v.fix_id = f.id and v.vote = 'cant_tell'), 0),
         (select v.vote from horsegpt.record_votes v where v.fix_id = f.id and v.voter = v_me),
         f.created_at
  from horsegpt.data_fixes f
  cross join lateral (select horsegpt.data_fix_animal(f.target_kind, f.target_id) aid) x
  where f.status = 'open' and f.reporter <> v_me
    and (x.aid is null or (horsegpt.can_view_animal(x.aid) and not horsegpt.can_edit_animal(x.aid) and not horsegpt.has_animal_tie(x.aid)))
  order by (f.appeal_of is not null) desc, f.created_at
  limit greatest(1, least(coalesce(p_limit, 50), 200));
end $$;

create or replace function horsegpt.records_withdraw_claim(p_fix uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.data_fixes set status = 'withdrawn', withdrawn_at = now()
   where id = p_fix and reporter = (select auth.uid()) and status = 'open' and horsegpt.is_member();
  if not found then raise exception 'HG_NOT_FOUND: no open claim of yours with that id' using errcode = '42501'; end if;
end $$;

-- One appeal, within 10 days of the decision, by the person who filed the claim or the horse's manager.
create or replace function horsegpt.records_appeal_claim(p_fix uuid, p_reason text, p_link text default null,
  p_evidence uuid[] default '{}')
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); f horsegpt.data_fixes%rowtype; v_animal uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.data_fixes where id = p_fix;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  v_animal := horsegpt.data_fix_animal(f.target_kind, f.target_id);
  if not (f.reporter = v_me or (v_animal is not null and horsegpt.can_manage_animal(v_animal))) then
    raise exception 'HG_NOT_ALLOWED: only the person who filed it or the horse''s manager can appeal' using errcode = '42501';
  end if;
  if f.status not in ('accepted', 'rejected', 'done') or f.reviewed_at is null then
    raise exception 'HG_NOT_DECIDED: appeal after the decision' using errcode = '22023';
  end if;
  if f.reviewed_at < now() - interval '10 days' then
    raise exception 'HG_TOO_LATE: appeals are open for 10 days after the decision' using errcode = '22023';
  end if;
  if f.appeal_of is not null or exists (select 1 from horsegpt.data_fixes a where a.appeal_of = p_fix) then
    raise exception 'HG_ONE_APPEAL: this claim was already appealed' using errcode = '23505';
  end if;
  if exists (select 1 from horsegpt.record_reputation r where r.user_id = v_me and r.appeal_banned_until > now()) then
    raise exception 'HG_APPEAL_PAUSED: appeals are paused on your account for now' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'HG_REASON: say what was wrong with the decision' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_evidence, '{}')) e(id)
             where not exists (select 1 from horsegpt.uploads u where u.id = e.id and u.owner_id = v_me)) then
    raise exception 'HG_BAD_EVIDENCE: attach your own uploads' using errcode = '22023';
  end if;
  insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind, field, suggested_value, other_target_id, label,
                                   current_value, reason, link, evidence, appeal_of, trust_level)
  values (v_me, f.target_kind, f.target_id, f.kind, f.field, f.suggested_value, f.other_target_id, f.label, f.current_value,
          left(btrim(p_reason), 280), p_link, coalesce(p_evidence, '{}'), p_fix,
          case when cardinality(coalesce(p_evidence, '{}')) > 0 or p_link is not null then 4 else 5 end)
  returning id into v_id;
  return v_id;
end $$;

-- The producer (or show office) of the event a claim is about answers it. "agree" raises the claim to T2.
create or replace function horsegpt.records_producer_respond(p_fix uuid, p_answer text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare f horsegpt.data_fixes%rowtype; v_event uuid;
begin
  select * into f from horsegpt.data_fixes where id = p_fix;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  v_event := horsegpt.data_fix_event(f.target_kind, f.target_id);
  if v_event is null or not horsegpt.can_run_event(v_event) then
    raise exception 'HG_NOT_PRODUCER: only the event''s producer or show office can answer' using errcode = '42501';
  end if;
  if f.status <> 'open' then raise exception 'HG_NOT_OPEN: this claim is not open' using errcode = '22023'; end if;
  if p_answer not in ('agree', 'disagree', 'note') then raise exception 'HG_BAD_ANSWER: agree, disagree or note' using errcode = '22023'; end if;
  update horsegpt.data_fixes
     set producer_answer = p_answer, producer_note = nullif(left(btrim(coalesce(p_note, '')), 1000), ''),
         producer_by = (select auth.uid()), producer_at = now(),
         trust_level = case when p_answer = 'agree' then least(trust_level, 2) else trust_level end
   where id = p_fix;
end $$;

-- The claim's timeline (Filed -> votes -> producer -> decision -> appeal). Same rows the claim itself shows to.
create or replace function horsegpt.records_claim_timeline(p_fix uuid)
returns table (action text, actor_name text, note text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.action, case when e.actor is null then null else horsegpt.display_name(e.actor) end, e.note, e.at
  from horsegpt.data_fix_events e
  join horsegpt.data_fixes f on f.id = e.fix_id
  where e.fix_id = p_fix and horsegpt.is_member()
    and (f.reporter = (select auth.uid()) or horsegpt.is_admin()
         or (f.target_kind = 'animal' and f.target_id ~ '^[0-9a-f-]{36}$' and horsegpt.can_manage_animal(f.target_id::uuid))
         or (horsegpt.data_fix_event(f.target_kind, f.target_id) is not null
             and horsegpt.can_run_event(horsegpt.data_fix_event(f.target_kind, f.target_id))))
  order by e.at, e.id;
$$;

create or replace function horsegpt.my_record_trust()
returns table (accepted int, rejected int, withdrawn int, votes int, open_claims int, rights_level smallint, rights_name text,
               appeal_banned_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(r.accepted, 0), coalesce(r.rejected, 0), coalesce(r.withdrawn, 0), coalesce(r.votes, 0),
         (select count(*)::int from horsegpt.data_fixes f where f.reporter = (select auth.uid()) and f.status = 'open'),
         x.lvl, case x.lvl when 4 then 'Staff' when 3 then 'Trusted auditor' when 2 then 'Can vote' else 'New' end,
         r.appeal_banned_until
  from (select horsegpt._record_rights((select auth.uid())) lvl) x
  left join horsegpt.record_reputation r on r.user_id = (select auth.uid())
  where horsegpt.is_member();
$$;

create or replace function horsegpt.event_claim_submit(p_event uuid, p_role text default 'producer', p_proof_link text default null,
  p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND: event not found' using errcode = '22023'; end if;
  if horsegpt.can_run_event(p_event) and not horsegpt.is_admin() then
    raise exception 'HG_ALREADY_YOURS: you already run this event' using errcode = '22023';
  end if;
  if p_role not in ('producer', 'secretary') then raise exception 'HG_BAD_ROLE: producer or secretary' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.event_claims c where c.claimer = (select auth.uid()) and c.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_RATE_LIMIT: 10 a day' using errcode = '54000';
  end if;
  insert into horsegpt.event_claims (event_id, claimer, role, proof_link, note)
  values (p_event, (select auth.uid()), p_role, p_proof_link, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  returning id into v_id;
  return v_id;
end $$;

-- Approving adds the claimer to the event's show office (secretary), so they can run it and answer claims.
create or replace function horsegpt.admin_decide_event_claim(p_claim uuid, p_approve boolean, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.event_claims%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide event claims' using errcode = '42501'; end if;
  select * into c from horsegpt.event_claims where id = p_claim for update;
  if not found or c.status <> 'pending' then raise exception 'HG_NOT_PENDING' using errcode = '22023'; end if;
  update horsegpt.event_claims set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = (select auth.uid()), decided_at = now(), decision_note = left(p_note, 500)
   where id = p_claim;
  if p_approve then
    insert into horsegpt.event_staff (event_id, user_id, role, added_by)
    values (c.event_id, c.claimer, 'secretary', (select auth.uid())) on conflict do nothing;
  end if;
end $$;

-- Sire stats (community plan section 10): only T1-T4 parentage and official or corrected results count.
-- security_invoker: every reader sees only the horses, parent lines and results their own rules allow.
create view horsegpt.sire_offspring_results_v with (security_invoker = true) as
select coalesce('animal:' || p.parent_animal_id::text, 'reg:' || p.parent_registry_id, 'name:' || lower(btrim(p.parent_name))) as sire_key,
       p.parent_animal_id as sire_animal_id, p.parent_registry_id as sire_registry_id, p.parent_name as sire_name,
       p.trust_level as parentage_trust, p.animal_id as offspring_id, a.name as offspring_name, a.foal_year as offspring_foal_year,
       r.id as result_id, r.event_id, e.name as event_name, e.starts_on as event_date, r.class_id, c.name as class_name,
       c.discipline, r.division, r.go_round, r.place, r.time_seconds, r.score, r.money_cents, r.status as result_status
from horsegpt.animal_parentage p
join horsegpt.animals a on a.id = p.animal_id
join horsegpt.results r on r.animal_id = p.animal_id and r.status in ('official', 'corrected')
left join horsegpt.events e on e.id = r.event_id
left join horsegpt.classes c on c.id = r.class_id
where p.side = 'sire' and p.trust_level <= 4;

create view horsegpt.sire_stats_v with (security_invoker = true) as
select coalesce('animal:' || p.parent_animal_id::text, 'reg:' || p.parent_registry_id, 'name:' || lower(btrim(p.parent_name))) as sire_key,
       (array_agg(p.parent_animal_id) filter (where p.parent_animal_id is not null))[1] as sire_animal_id,
       max(p.parent_registry_id) as sire_registry_id,
       max(p.parent_name) as sire_name,
       count(distinct p.animal_id)::int as offspring,
       count(distinct p.animal_id) filter (where coalesce(o.money_cents, 0) > 0)::int as earners,
       coalesce(sum(o.results), 0)::int as results,
       coalesce(sum(o.money_cents), 0)::bigint as total_money_cents,
       (coalesce(sum(o.money_cents), 0) / greatest(count(distinct p.animal_id), 1))::bigint as avg_money_cents_per_offspring,
       max(o.best_money_cents) as top_offspring_money_cents
from horsegpt.animal_parentage p
left join lateral (
  select count(*) as results, sum(r.money_cents) as money_cents, max(r.money_cents) as best_money_cents
  from horsegpt.results r where r.animal_id = p.animal_id and r.status in ('official', 'corrected')) o on true
where p.side = 'sire' and p.trust_level <= 4
group by 1;

-- ===========================================================================
-- 3b. PEOPLE ON A HORSE
-- ===========================================================================
-- Email of a non-member tied by name: only its hash, in the lockbox. Used to hand the line over when they join.
create table horsegpt_lockbox.tie_invites (
  tie_id uuid primary key references horsegpt.animal_ties (id) on delete cascade,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index tie_invites_hash_idx on horsegpt_lockbox.tie_invites (email_hash);

create table horsegpt.ownership_changes (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  kind text not null default 'share_sale' check (kind in ('share_sale', 'sale', 'gift', 'estate', 'divorce', 'business_close', 'recovery')),
  date_of_sale date,
  status text not null default 'waiting' check (status in ('waiting', 'done', 'cancelled')),
  note text check (note is null or char_length(note) <= 1000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index ownership_changes_one_waiting on horsegpt.ownership_changes (animal_id) where status = 'waiting';
create index ownership_changes_created_by_idx on horsegpt.ownership_changes (created_by);

create table horsegpt.ownership_change_lines (
  change_id uuid not null references horsegpt.ownership_changes (id) on delete cascade,
  party_user_id uuid not null references auth.users (id) on delete cascade,
  share_pct numeric(5, 2) check (share_pct is null or share_pct between 0 and 100),
  joint_no_split boolean not null default false,
  must_sign boolean not null default true,
  decision text check (decision is null or decision in ('yes', 'no')),
  decided_at timestamptz,
  primary key (change_id, party_user_id),
  constraint ownership_change_lines_share check ((share_pct is null) = joint_no_split)
);
create index ownership_change_lines_party_idx on horsegpt.ownership_change_lines (party_user_id);

create table horsegpt.animal_leases (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  lessee_user_id uuid references auth.users (id) on delete cascade,
  lessee_name text check (lessee_name is null or char_length(btrim(lessee_name)) between 1 and 120),
  kind text not null default 'show' check (kind in ('show', 'breeding', 'racing', 'other')),
  association text check (association is null or char_length(association) <= 40),
  starts_on date not null default current_date,
  ends_on date,
  ended_early_on date,
  points_to text check (points_to is null or points_to in ('lessee', 'owner')),
  money_to text check (money_to is null or money_to in ('lessee', 'owner')),
  status text not null default 'offered' check (status in ('offered', 'active', 'ended', 'declined', 'cancelled')),
  tie_id uuid references horsegpt.animal_ties (id) on delete set null,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint animal_leases_one_lessee check (num_nonnulls(lessee_user_id, lessee_name) = 1),
  constraint animal_leases_dates check (ends_on is null or ends_on >= starts_on)
);
create index animal_leases_animal_idx on horsegpt.animal_leases (animal_id, status);
create index animal_leases_lessee_idx on horsegpt.animal_leases (lessee_user_id);
create index animal_leases_created_by_idx on horsegpt.animal_leases (created_by);
create index animal_leases_tie_idx on horsegpt.animal_leases (tie_id);

create table horsegpt.animal_liens (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  holder_name text not null check (char_length(btrim(holder_name)) between 1 and 120),
  amount_cents bigint check (amount_cents is null or amount_cents >= 0),
  filed_on date,
  released_on date,
  note text check (note is null or char_length(note) <= 1000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index animal_liens_animal_idx on horsegpt.animal_liens (animal_id) where released_on is null;
create index animal_liens_created_by_idx on horsegpt.animal_liens (created_by);

create table horsegpt.animal_disputes (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  opened_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 3 and 1000),
  status text not null default 'open' check (status in ('open', 'settled')),
  settled_how text check (settled_how is null or settled_how in ('parties', 'registry_record', 'court_order', 'staff')),
  settled_by uuid references auth.users (id) on delete set null,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index animal_disputes_one_open on horsegpt.animal_disputes (animal_id) where status = 'open';
create index animal_disputes_opened_by_idx on horsegpt.animal_disputes (opened_by);
create index animal_disputes_settled_by_idx on horsegpt.animal_disputes (settled_by);

-- Everything that happens to the people on a horse. Append-only; written by triggers.
create table horsegpt.people_history (
  id bigint generated always as identity primary key,
  animal_id uuid not null,  -- loose link (history outlives the horse page)
  actor uuid,
  action text not null check (action ~ '^[a-z0-9_]{2,40}$'),
  ref_id uuid,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
create index people_history_animal_idx on horsegpt.people_history (animal_id, at desc);
create index people_history_actor_idx on horsegpt.people_history (actor);
create trigger people_history_no_update before update or delete on horsegpt.people_history
  for each row execute function horsegpt.research_refuse_change();
create trigger people_history_no_truncate before truncate on horsegpt.people_history
  for each statement execute function horsegpt.research_refuse_change();

create or replace function horsegpt.animal_frozen(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animal_disputes d where d.animal_id = p_animal and d.status = 'open');
$$;

-- While a dispute is open the horse's people lines cannot change (staff and the server still can).
create or replace function horsegpt.guard_people_freeze()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() and horsegpt.animal_frozen(new.animal_id) then
    raise exception 'HG_FROZEN: this horse''s people are frozen while a dispute is open' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger animal_ties_freeze before insert or update on horsegpt.animal_ties
  for each row execute function horsegpt.guard_people_freeze();
create trigger animal_leases_freeze before insert or update on horsegpt.animal_leases
  for each row execute function horsegpt.guard_people_freeze();

create or replace function horsegpt.people_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_action text; v_old jsonb; v_new jsonb;
begin
  v_new := to_jsonb(new);
  if tg_op = 'UPDATE' then v_old := to_jsonb(old); end if;
  if tg_table_name = 'animal_ties' then
    v_action := case when tg_op = 'INSERT' then 'tie_added'
                     when new.status is distinct from old.status then 'tie_' || new.status
                     when new.share_pct is distinct from old.share_pct or new.joint_no_split is distinct from old.joint_no_split then 'share_changed'
                     when new.is_primary is distinct from old.is_primary then 'primary_changed'
                     when new.party_user_id is distinct from old.party_user_id then 'tie_claimed'
                     else 'tie_changed' end;
    v_new := v_new - 'created_by'; v_old := v_old - 'created_by';
  elsif tg_table_name = 'ownership_changes' then
    v_action := case when tg_op = 'INSERT' then 'ownership_proposed' else 'ownership_' || new.status end;
  elsif tg_table_name = 'animal_leases' then
    v_action := case when tg_op = 'INSERT' then 'lease_offered' else 'lease_' || new.status end;
  elsif tg_table_name = 'animal_liens' then
    v_action := case when tg_op = 'INSERT' then 'lien_added' when new.released_on is not null and old.released_on is null then 'lien_released' else 'lien_changed' end;
  elsif tg_table_name = 'animal_disputes' then
    v_action := case when tg_op = 'INSERT' then 'dispute_opened' else 'dispute_' || new.status end;
  end if;
  if tg_op = 'UPDATE' and v_old = v_new then return null; end if;
  insert into horsegpt.people_history (animal_id, actor, action, ref_id, before, after)
  values (new.animal_id, (select auth.uid()), v_action, new.id, v_old, v_new);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['animal_ties', 'ownership_changes', 'animal_leases', 'animal_liens', 'animal_disputes'] loop
    execute format('create trigger %I after insert or update on horsegpt.%I for each row execute function horsegpt.people_log()',
                   t || '_people_log', t);
  end loop;
end $$;

-- tie_add: same as before; the role list now includes vet, care, staff and client.
create or replace function horsegpt.tie_add(
  p_animal uuid, p_role text, p_party_user uuid default null, p_party_profile uuid default null,
  p_permission text default 'view', p_start date default null, p_visibility text default 'members',
  p_source text default 'user', p_source_ref text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_mgr boolean; v_owner boolean; v_self boolean; v_perm text := coalesce(p_permission, 'view'); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_role is null or p_role = 'owner' or p_role not in ('co_owner', 'breeder', 'rider', 'trainer', 'lessee', 'lessor', 'nominator',
      'stallion_manager', 'standing_location', 'lives_at', 'media_manager', 'barn_manager', 'agent', 'vet', 'care', 'staff', 'client', 'other') then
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

-- A person who is not a member (a breeder, a vet, a co-owner) by name. With an email, the line is handed to
-- them (as a request they accept) when they join and call ties_claim_by_email. A name line grants nothing.
create or replace function horsegpt.tie_add_by_name(p_animal uuid, p_role text, p_name text, p_email text default null,
  p_share_pct numeric default null, p_visibility text default 'members')
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not horsegpt.can_manage_animal(p_animal) then
    raise exception 'HG_NOT_ALLOWED: only the horse''s owner or managers can add people' using errcode = '42501';
  end if;
  if p_role is null or p_role = 'owner' or p_role not in ('co_owner', 'breeder', 'rider', 'trainer', 'lessee', 'lessor', 'nominator',
      'stallion_manager', 'standing_location', 'lives_at', 'media_manager', 'barn_manager', 'agent', 'vet', 'care', 'staff', 'client', 'other') then
    raise exception 'HG_BAD_ROLE: pick a role' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_name, '')), '') is null or char_length(btrim(p_name)) > 120 then
    raise exception 'HG_BAD_NAME: type their name' using errcode = '22023';
  end if;
  if p_email is not null and (p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 254) then
    raise exception 'HG_BAD_EMAIL' using errcode = '22023';
  end if;
  if p_share_pct is not null and p_role <> 'co_owner' then
    raise exception 'HG_BAD_SHARE: only co-owners hold a share' using errcode = '22023';
  end if;
  insert into horsegpt.animal_ties (animal_id, party_name, role, permission, status, start_date, source, visibility, created_by,
                                    responded_at, share_pct)
  values (p_animal, btrim(p_name), p_role, 'view', 'active', current_date, 'user',
          case when p_visibility = 'private' then 'private' else 'members' end, (select auth.uid()), now(), p_share_pct)
  returning id into v_id;
  if p_email is not null then
    insert into horsegpt_lockbox.tie_invites (tie_id, email_hash) values (v_id, horsegpt.email_hash(p_email));
  end if;
  return v_id;
end $$;

-- After joining: lines added for my email become requests I can accept (tie_respond) or decline.
create or replace function horsegpt.ties_claim_by_email()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_hash text; v_n int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select horsegpt.email_hash(u.email) into v_hash from auth.users u where u.id = v_me;
  if v_hash is null then return 0; end if;
  with c as (
    delete from horsegpt_lockbox.tie_invites i
     using horsegpt.animal_ties t
     where i.tie_id = t.id and i.email_hash = v_hash and t.party_user_id is null and t.status = 'active'
       and not horsegpt.animal_frozen(t.animal_id)
    returning i.tie_id)
  update horsegpt.animal_ties t set party_user_id = v_me, party_name = null, status = 'pending', responded_at = null
    from c where t.id = c.tie_id;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Ask to be tied to a horse page (pending until a manager accepts), with a short note.
create or replace function horsegpt.page_access_request(p_animal uuid, p_role text, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  v_id := horsegpt.tie_add(p_animal, p_role, (select auth.uid()), null, 'view', null, 'members', 'user', null);
  update horsegpt.animal_ties set request_note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where id = v_id;
  return v_id;
end $$;

create or replace function horsegpt.people_make_primary(p_tie uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.animal_ties%rowtype;
begin
  select * into t from horsegpt.animal_ties where id = p_tie;
  if not found or not horsegpt.can_manage_animal(t.animal_id) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if t.status <> 'active' or t.party_user_id is null then
    raise exception 'HG_NOT_ACTIVE: only an active member line can be the primary contact' using errcode = '22023';
  end if;
  update horsegpt.animal_ties set is_primary = false where animal_id = t.animal_id and is_primary and id <> p_tie;
  update horsegpt.animal_ties set is_primary = true where id = p_tie;
end $$;

-- Turn "can add records" on or off for a member's line (the horse's owner or managers).
create or replace function horsegpt.tie_set_can_add_records(p_tie uuid, p_on boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.animal_ties%rowtype;
begin
  select * into t from horsegpt.animal_ties where id = p_tie;
  if not found or not horsegpt.can_manage_animal(t.animal_id) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if t.party_user_id is null then raise exception 'HG_NOT_MEMBER: only a member line can add records' using errcode = '22023'; end if;
  update horsegpt.animal_ties set can_add_records = coalesce(p_on, false) where id = p_tie;
end $$;

-- Change owner shares (or make it "joint, no split"). The owner proposes; everyone on the list says yes.
-- p_lines: [{"user_id": "...", "share_pct": 50} | {"user_id": "...", "joint_no_split": true}, ...]; the owner must
-- stay on the list (to hand the horse over use animal_transfer_offer). Shares add up to 100.
-- Refused: while a dispute is open, within 7 days of the last ownership change, and (for a sale) with an open lien.
create or replace function horsegpt.ownership_change_propose(p_animal uuid, p_lines jsonb, p_kind text default 'share_sale',
  p_date_of_sale date default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_id uuid; v_sum numeric; v_joint int; v_n int; l jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = p_animal;
  if v_owner is null or v_owner <> v_me then raise exception 'HG_OWNER_ONLY: only the owner can change ownership' using errcode = '42501'; end if;
  if horsegpt.animal_frozen(p_animal) then
    raise exception 'HG_FROZEN: ownership cannot change while a dispute is open' using errcode = '42501';
  end if;
  if exists (select 1 from horsegpt.ownership_changes c where c.animal_id = p_animal and c.status = 'done' and c.decided_at > now() - interval '7 days')
     or exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal and x.status in ('accepted', 'approved')
                and x.decided_at > now() - interval '7 days') then
    raise exception 'HG_COOL_DOWN: wait 7 days after the last ownership change' using errcode = '22023';
  end if;
  if p_kind not in ('share_sale', 'sale', 'gift', 'estate', 'divorce', 'business_close', 'recovery') then
    raise exception 'HG_BAD_KIND' using errcode = '22023';
  end if;
  if p_kind = 'sale' and exists (select 1 from horsegpt.animal_liens n where n.animal_id = p_animal and n.released_on is null) then
    raise exception 'HG_LIEN: release the open lien before a sale' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20 then
    raise exception 'HG_BAD_LINES: list 1 to 20 owners' using errcode = '22023';
  end if;
  select count(distinct x ->> 'user_id'), coalesce(sum((x ->> 'share_pct')::numeric), 0),
         count(*) filter (where coalesce((x ->> 'joint_no_split')::boolean, false))
    into v_n, v_sum, v_joint from jsonb_array_elements(p_lines) x;
  if v_n <> jsonb_array_length(p_lines) then raise exception 'HG_BAD_LINES: each person once' using errcode = '22023'; end if;
  if not exists (select 1 from jsonb_array_elements(p_lines) x where x ->> 'user_id' = v_me::text) then
    raise exception 'HG_OWNER_STAYS: keep yourself on the list (use a transfer to hand the horse over)' using errcode = '22023';
  end if;
  if v_joint not in (0, v_n) then raise exception 'HG_BAD_LINES: all shares, or all joint with no split' using errcode = '22023'; end if;
  if v_joint = 0 and v_sum <> 100 then raise exception 'HG_SHARES_100: shares must add up to 100' using errcode = '22023'; end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    if (l ->> 'user_id') is null or (l ->> 'user_id') !~ '^[0-9a-f-]{36}$' or not horsegpt.is_account((l ->> 'user_id')::uuid) then
      raise exception 'HG_NOT_FOUND: every owner must be a member (add others by name)' using errcode = '22023';
    end if;
    if v_joint = 0 and ((l ->> 'share_pct') is null or (l ->> 'share_pct')::numeric <= 0 or (l ->> 'share_pct')::numeric > 100) then
      raise exception 'HG_BAD_SHARE: each share is more than 0 and at most 100' using errcode = '22023';
    end if;
  end loop;
  insert into horsegpt.ownership_changes (animal_id, kind, date_of_sale, note, created_by)
  values (p_animal, p_kind, p_date_of_sale, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), v_me)
  returning id into v_id;
  insert into horsegpt.ownership_change_lines (change_id, party_user_id, share_pct, joint_no_split, decision, decided_at)
  select v_id, (x ->> 'user_id')::uuid, case when v_joint = 0 then (x ->> 'share_pct')::numeric end, v_joint > 0,
         case when (x ->> 'user_id')::uuid = v_me then 'yes' end, case when (x ->> 'user_id')::uuid = v_me then now() end
  from jsonb_array_elements(p_lines) x;
  perform horsegpt.notify(ln.party_user_id, 'horses', 'ownership_change', 'A change to a horse''s owners needs your answer',
                          null, '/horses/' || p_animal, v_me, 'animal', p_animal)
  from horsegpt.ownership_change_lines ln where ln.change_id = v_id and ln.party_user_id <> v_me;
  return v_id;
end $$;

-- Each person on the list answers. All yes: the owner lines (owner tie + co-owner ties) take the new shares and
-- co-owners not on the list end. Any no: the change is cancelled.
create or replace function horsegpt.ownership_change_answer(p_change uuid, p_yes boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.ownership_changes%rowtype; ln record; v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from horsegpt.ownership_changes where id = p_change for update;
  if not found or c.status <> 'waiting'
     or not exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = p_change and l.party_user_id = v_me) then
    raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023';
  end if;
  if horsegpt.animal_frozen(c.animal_id) then raise exception 'HG_FROZEN' using errcode = '42501'; end if;
  update horsegpt.ownership_change_lines set decision = case when p_yes then 'yes' else 'no' end, decided_at = now()
   where change_id = p_change and party_user_id = v_me;
  if not p_yes then
    update horsegpt.ownership_changes set status = 'cancelled', decided_at = now() where id = p_change;
    return 'cancelled';
  end if;
  if exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = p_change and l.must_sign
             and coalesce(l.decision, '') <> 'yes') then
    return 'waiting';
  end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = c.animal_id;
  -- co-owners no longer on the list end today
  update horsegpt.animal_ties t set status = 'ended', end_date = greatest(current_date, coalesce(t.start_date, current_date)),
         share_pct = null, joint_no_split = false
   where t.animal_id = c.animal_id and t.role = 'co_owner' and t.status = 'active' and t.party_user_id is not null
     and not exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = p_change and l.party_user_id = t.party_user_id);
  for ln in select * from horsegpt.ownership_change_lines l where l.change_id = p_change loop
    if ln.party_user_id = v_owner then
      update horsegpt.animal_ties t set share_pct = ln.share_pct, joint_no_split = ln.joint_no_split
       where t.animal_id = c.animal_id and t.role = 'owner' and t.party_user_id = v_owner and t.status = 'active';
    elsif exists (select 1 from horsegpt.animal_ties t where t.animal_id = c.animal_id and t.role = 'co_owner'
                  and t.party_user_id = ln.party_user_id and t.status = 'active') then
      update horsegpt.animal_ties t set share_pct = ln.share_pct, joint_no_split = ln.joint_no_split
       where t.animal_id = c.animal_id and t.role = 'co_owner' and t.party_user_id = ln.party_user_id and t.status = 'active';
    else
      insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, source_ref,
                                        created_by, responded_at, share_pct, joint_no_split)
      values (c.animal_id, ln.party_user_id, 'co_owner', 'edit', 'active', coalesce(c.date_of_sale, current_date), 'transfer',
              p_change::text, c.created_by, now(), ln.share_pct, ln.joint_no_split);
    end if;
  end loop;
  update horsegpt.ownership_changes set status = 'done', decided_at = now() where id = p_change;
  return 'done';
end $$;

create or replace function horsegpt.lease_offer(p_animal uuid, p_lessee uuid default null, p_lessee_name text default null,
  p_kind text default 'show', p_starts_on date default null, p_ends_on date default null, p_association text default null,
  p_points_to text default null, p_money_to text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not horsegpt.can_manage_animal(p_animal) then
    raise exception 'HG_NOT_ALLOWED: only the owner or managers offer a lease' using errcode = '42501';
  end if;
  if num_nonnulls(p_lessee, nullif(btrim(coalesce(p_lessee_name, '')), '')) <> 1 then
    raise exception 'HG_BAD_PARTY: a member or a name' using errcode = '22023';
  end if;
  if p_lessee is not null and not horsegpt.is_account(p_lessee) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.animal_leases l where l.animal_id = p_animal and l.status = 'active'
             and coalesce(l.association, '') = coalesce(p_association, '') and coalesce(l.kind, '') = coalesce(p_kind, 'show')) then
    raise exception 'HG_LEASE_ACTIVE: this horse already has that kind of lease' using errcode = '22023';
  end if;
  insert into horsegpt.animal_leases (animal_id, lessee_user_id, lessee_name, kind, association, starts_on, ends_on, points_to,
                                      money_to, status, created_by)
  values (p_animal, p_lessee, nullif(btrim(coalesce(p_lessee_name, '')), ''), coalesce(p_kind, 'show'), p_association,
          coalesce(p_starts_on, current_date), p_ends_on, p_points_to, p_money_to,
          case when p_lessee is null then 'active' else 'offered' end, (select auth.uid()))
  returning id into v_id;
  if p_lessee is not null then
    perform horsegpt.notify(p_lessee, 'horses', 'lease_offer', 'You were offered a lease', null, '/horses/' || p_animal,
                            (select auth.uid()), 'animal', p_animal);
  end if;
  return v_id;
end $$;

-- The lessee accepts or declines; accepting adds an active lessee line on the horse.
create or replace function horsegpt.lease_respond(p_lease uuid, p_accept boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare l horsegpt.animal_leases%rowtype; v_tie uuid;
begin
  select * into l from horsegpt.animal_leases where id = p_lease for update;
  if not found or l.status <> 'offered' or l.lessee_user_id is distinct from (select auth.uid()) or not horsegpt.is_member() then
    raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023';
  end if;
  if not p_accept then
    update horsegpt.animal_leases set status = 'declined' where id = p_lease;
    return 'declined';
  end if;
  insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, end_date, source, source_ref,
                                    created_by, responded_at)
  values (l.animal_id, l.lessee_user_id, 'lessee', 'view', 'active', l.starts_on, l.ends_on, 'user', 'lease:' || p_lease,
          l.created_by, now())
  returning id into v_tie;
  update horsegpt.animal_leases set status = 'active', tie_id = v_tie where id = p_lease;
  return 'active';
end $$;

-- End (owner, manager or lessee) or cancel an offer (owner, manager).
create or replace function horsegpt.lease_end(p_lease uuid, p_on date default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare l horsegpt.animal_leases%rowtype; v_on date := coalesce(p_on, current_date);
begin
  select * into l from horsegpt.animal_leases where id = p_lease for update;
  if not found or not (horsegpt.can_manage_animal(l.animal_id) or l.lessee_user_id = (select auth.uid())) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  if l.status = 'offered' then
    update horsegpt.animal_leases set status = 'cancelled' where id = p_lease;
  elsif l.status = 'active' then
    update horsegpt.animal_leases set status = 'ended', ended_early_on = case when l.ends_on is null or v_on < l.ends_on then v_on end
     where id = p_lease;
    update horsegpt.animal_ties set status = 'ended', end_date = greatest(v_on, coalesce(start_date, v_on)) where id = l.tie_id and status = 'active';
  else
    raise exception 'HG_NOT_OPEN: this lease is already over' using errcode = '22023';
  end if;
end $$;

-- Anyone with an active line on the horse (or its managers) can open a dispute; it freezes the people lines.
create or replace function horsegpt.people_dispute_open(p_animal uuid, p_reason text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not (horsegpt.can_manage_animal(p_animal) or horsegpt.has_animal_tie(p_animal)) then
    raise exception 'HG_NOT_ALLOWED: only people on this horse''s page can open a dispute' using errcode = '42501';
  end if;
  if horsegpt.animal_frozen(p_animal) then raise exception 'HG_ALREADY_OPEN: a dispute is already open' using errcode = '23505'; end if;
  insert into horsegpt.animal_disputes (animal_id, opened_by, reason) values (p_animal, (select auth.uid()), btrim(p_reason))
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.admin_dispute_settle(p_dispute uuid, p_how text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can settle a dispute' using errcode = '42501'; end if;
  if p_how not in ('parties', 'registry_record', 'court_order', 'staff') then raise exception 'HG_BAD_HOW' using errcode = '22023'; end if;
  update horsegpt.animal_disputes set status = 'settled', settled_how = p_how, settled_by = (select auth.uid()), settled_at = now()
   where id = p_dispute and status = 'open';
  if not found then raise exception 'HG_NOT_OPEN' using errcode = '22023'; end if;
end $$;

-- ===========================================================================
-- 4. MESSAGES AND POSTS
-- ===========================================================================
alter table horsegpt_lockbox.dm_members
  add column if not exists state text not null default 'accepted' check (state in ('accepted', 'request', 'declined')),
  add column if not exists state_at timestamptz;

-- A new thread lands in the other person's Requests unless they follow the sender or share a team.
create or replace function horsegpt.dm_member_request_state()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me_link uuid := horsegpt_lockbox.my_link(); v_other uuid;
begin
  if v_me_link is not null and new.link_id <> v_me_link then
    v_other := horsegpt.user_of_link(new.link_id);
    if not (horsegpt.follows_member(v_other, (select auth.uid())) or horsegpt.share_team(v_other, (select auth.uid()))) then
      new.state := 'request';
      new.state_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger dm_members_request_state before insert on horsegpt_lockbox.dm_members
  for each row execute function horsegpt.dm_member_request_state();

-- Inbox ('main') or Requests ('requests'): last_from_me, and other_read_at = when the other person last read
-- the thread (read receipt).
create or replace function horsegpt.dm_inbox(p_box text default 'main')
returns table (thread_id uuid, other_user uuid, other_name text, last_message_at timestamptz, preview text, unread int,
               last_from_me boolean, other_read_at timestamptz, state text)
language sql stable security definer set search_path = '' as $$
  select t.id, o.uid, horsegpt.display_name(o.uid), t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz)),
         (select d.sender_link = me.link_id from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         o.read_at, me.state
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at read_at from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where me.link_id = horsegpt_lockbox.my_link() and not horsegpt.blocked_by_me(o.uid)
    and me.state = case when p_box = 'requests' then 'request' else 'accepted' end
  order by t.last_message_at desc limit 200;
$$;

create or replace function horsegpt.dm_requests()
returns table (thread_id uuid, other_user uuid, other_name text, last_message_at timestamptz, preview text, unread int,
               last_from_me boolean, other_read_at timestamptz, state text)
language sql stable security definer set search_path = '' as $$
  select * from horsegpt.dm_inbox('requests');
$$;

create or replace function horsegpt.dm_answer_request(p_thread uuid, p_accept boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.dm_members set state = case when p_accept then 'accepted' else 'declined' end, state_at = now()
   where thread_id = p_thread and link_id = horsegpt_lockbox.my_link() and state = 'request';
  if not found then raise exception 'HG_NOT_FOUND: no message request with that id' using errcode = '22023'; end if;
  return case when p_accept then 'accepted' else 'declined' end;
end $$;

-- When the other person last read this thread (null if never or not your thread).
create or replace function horsegpt.dm_thread_seen(p_thread uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select m.last_read_at from horsegpt_lockbox.dm_members m
  where m.thread_id = p_thread and m.link_id <> horsegpt_lockbox.my_link()
    and exists (select 1 from horsegpt_lockbox.dm_members me where me.thread_id = p_thread and me.link_id = horsegpt_lockbox.my_link())
  limit 1;
$$;

alter table horsegpt.posts drop constraint if exists posts_audience_check;
alter table horsegpt.posts add constraint posts_audience_check check (audience in ('everyone', 'followers', 'team', 'only_me'));
alter table horsegpt.post_reactions drop constraint if exists post_reactions_kind_check;
alter table horsegpt.post_reactions add constraint post_reactions_kind_check
  check (kind in ('like', 'love', 'congrats', 'helpful', 'well_done'));
alter table horsegpt.post_tags drop constraint if exists post_tags_tag_kind_check;
alter table horsegpt.post_tags add constraint post_tags_tag_kind_check check (tag_kind in ('member', 'profile', 'animal', 'event'));

-- Same as before plus 'only_me' (the author only; admins still see everything for reports).
create or replace function horsegpt.post_visible(p_author uuid, p_audience text, p_team uuid, p_hidden timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_author = (select auth.uid())
      or (horsegpt.is_member() and (
            horsegpt.is_admin()
            or (p_hidden is null and horsegpt.account_active(p_author) and not horsegpt.blocked_either(p_author)
                and case p_audience
                      when 'everyone' then true
                      when 'followers' then horsegpt.follows_member((select auth.uid()), p_author)
                      when 'only_me' then false
                      else horsegpt.is_team_member(p_team) end)));
$$;

drop policy if exists post_tags_insert on horsegpt.post_tags;
create policy post_tags_insert on horsegpt.post_tags for insert to authenticated
  with check (horsegpt.post_author(post_id) = (select auth.uid())
              and case tag_kind
                when 'member' then horsegpt.account_active(tag_id) and not horsegpt.blocked_either(tag_id)
                                   and (not horsegpt.is_minor_account(tag_id) or horsegpt.is_connected((select auth.uid()), tag_id))
                when 'profile' then exists (select 1 from horsegpt.profiles p where p.id = tag_id)
                when 'event' then horsegpt.can_view_event(tag_id)
                else exists (select 1 from horsegpt.animals an where an.id = tag_id) end);

-- ===========================================================================
-- 5. SUPPORT AND ADMIN
-- ===========================================================================
alter table horsegpt.support_tickets drop constraint if exists support_tickets_topic_check;
alter table horsegpt.support_tickets add constraint support_tickets_topic_check
  check (topic in ('plan', 'invite', 'horses', 'uploads', 'account', 'data', 'problem', 'safety', 'child_account', 'chat', 'other'));

create or replace function horsegpt.my_reports()
returns table (id uuid, target_kind text, target_id uuid, reason text, note text, status text, created_at timestamptz,
               resolved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.target_kind, r.target_id, r.reason, r.note, r.status, r.created_at, r.resolved_at
  from horsegpt.reports r
  where r.reporter = (select auth.uid()) and horsegpt.is_member()
  order by r.created_at desc limit 200;
$$;

create or replace function horsegpt.admin_set_ticket_status(p_ticket uuid, p_status text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change tickets' using errcode = '42501'; end if;
  if p_status not in ('open', 'waiting', 'closed') then raise exception 'Unknown status' using errcode = '22023'; end if;
  update horsegpt.support_tickets t set status = p_status, closed_at = case when p_status = 'closed' then now() end
   where t.id = p_ticket;
  if not found then raise exception 'Ticket not found' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_note, '')), '') is not null then
    insert into horsegpt.support_messages (ticket_id, author_id, from_support, internal, body)
    values (p_ticket, (select auth.uid()), true, true, left(btrim(p_note), 8000));
  end if;
end $$;

drop function if exists horsegpt.admin_find_members(text);
create function horsegpt.admin_find_members(p_q text default null, p_status text default null, p_limit int default 50,
  p_offset int default 0)
returns table (user_id uuid, member_no bigint, first_name text, last_name text, email text, status text,
               plan_slug text, created_at timestamptz, invited_by uuid, invited_by_name text, invites_made int,
               reports_against int, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can look up members' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('active', 'frozen', 'banned') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  return query
    select a.user_id, a.member_no, a.first_name, a.last_name, u.email::text, a.status,
           (select po.plan_slug from horsegpt.billing_plan_of(a.user_id) po), a.created_at,
           a.invited_by, (select ia.first_name || ' ' || ia.last_name from horsegpt.accounts ia where ia.user_id = a.invited_by),
           (select count(*)::int from horsegpt.invite_links i where i.created_by = a.user_id),
           (select count(*)::int from horsegpt.reports r where r.target_owner = a.user_id),
           count(*) over ()
    from horsegpt.accounts a join auth.users u on u.id = a.user_id
    where (p_status is null or a.status = p_status)
      and (v_q is null
       or (v_q ~ '^#?[0-9]{1,18}$' and a.member_no = ltrim(v_q, '#')::bigint)
       or position(v_q in lower(coalesce(u.email, ''))) > 0
       or position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0)
    order by a.created_at desc
    limit greatest(1, least(coalesce(p_limit, 50), 200)) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- ===========================================================================
-- 6. SIGN-UP PAGE: masked email hint (signed out). Never the email itself.
-- ===========================================================================
create or replace function horsegpt.invite_email_hint(p_code text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_email text;
begin
  if not horsegpt_lockbox.rate_ok('invite_email_hint:ip', horsegpt_lockbox.client_ip(), 30, interval '10 minutes') then
    return null;
  end if;
  if horsegpt.invite_status(p_code) <> 'ok' then return null; end if;
  select c.email into v_email from horsegpt.invite_links i join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
   where i.code = p_code;
  if v_email is null or position('@' in v_email) < 2 then return null; end if;
  return left(v_email, 1) || '***@' || split_part(v_email, '@', 2);
end $$;

-- ===========================================================================
-- ROW-LEVEL SECURITY on the new tables (enabled and forced), policies and grants. anon gets nothing.
-- ===========================================================================
do $$ declare t text; begin
  foreach t in array array['trust_levels', 'data_fix_events', 'record_votes', 'record_reputation', 'event_claims',
    'ownership_changes', 'ownership_change_lines', 'animal_leases', 'animal_liens', 'animal_disputes', 'people_history'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
    execute format('revoke all on horsegpt.%I from public, anon, authenticated', t);
    execute format('grant all on horsegpt.%I to service_role', t);
  end loop;
end $$;
alter table horsegpt_lockbox.tie_invites enable row level security;
alter table horsegpt_lockbox.tie_invites force row level security;
revoke all on horsegpt_lockbox.tie_invites from public, anon, authenticated;

create policy trust_levels_select on horsegpt.trust_levels for select to authenticated using (horsegpt.is_member());
grant select on horsegpt.trust_levels to authenticated;

-- timeline rows: whoever can see the claim (data_fixes' own rules apply inside the subquery)
create policy data_fix_events_select on horsegpt.data_fix_events for select to authenticated
  using (exists (select 1 from horsegpt.data_fixes f where f.id = fix_id));
grant select on horsegpt.data_fix_events to authenticated;

create policy record_votes_select on horsegpt.record_votes for select to authenticated
  using (voter = (select auth.uid()) or horsegpt.is_admin());
grant select on horsegpt.record_votes to authenticated;

create policy record_reputation_select on horsegpt.record_reputation for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());
create policy record_reputation_admin_update on horsegpt.record_reputation for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
grant select, update (appeal_banned_until) on horsegpt.record_reputation to authenticated;

create policy event_claims_select on horsegpt.event_claims for select to authenticated
  using (claimer = (select auth.uid()) or horsegpt.is_admin() or horsegpt.can_run_event(event_id));
grant select on horsegpt.event_claims to authenticated;

create policy ownership_changes_select on horsegpt.ownership_changes for select to authenticated
  using (created_by = (select auth.uid()) or horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin()
         or exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = id and l.party_user_id = (select auth.uid())));
grant select on horsegpt.ownership_changes to authenticated;
create or replace function horsegpt.ownership_change_visible(p_change uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.ownership_changes c where c.id = p_change
                 and (c.created_by = (select auth.uid()) or horsegpt.can_manage_animal(c.animal_id) or horsegpt.is_admin()
                      or exists (select 1 from horsegpt.ownership_change_lines l
                                 where l.change_id = c.id and l.party_user_id = (select auth.uid()))));
$$;
create policy ownership_change_lines_select on horsegpt.ownership_change_lines for select to authenticated
  using (party_user_id = (select auth.uid()) or horsegpt.ownership_change_visible(change_id));
grant select on horsegpt.ownership_change_lines to authenticated;

create policy animal_leases_select on horsegpt.animal_leases for select to authenticated
  using (lessee_user_id = (select auth.uid()) or horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin());
grant select on horsegpt.animal_leases to authenticated;

-- liens: the horse's owner and managers keep them (direct writes).
create policy animal_liens_select on horsegpt.animal_liens for select to authenticated
  using (horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin());
create policy animal_liens_insert on horsegpt.animal_liens for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.can_manage_animal(animal_id));
create policy animal_liens_update on horsegpt.animal_liens for update to authenticated
  using (horsegpt.can_manage_animal(animal_id)) with check (horsegpt.can_manage_animal(animal_id));
grant select, insert (animal_id, holder_name, amount_cents, filed_on, released_on, note),
  update (holder_name, amount_cents, filed_on, released_on, note) on horsegpt.animal_liens to authenticated;

create policy animal_disputes_select on horsegpt.animal_disputes for select to authenticated
  using (opened_by = (select auth.uid()) or horsegpt.can_manage_animal(animal_id) or horsegpt.has_animal_tie(animal_id)
         or horsegpt.is_admin());
grant select on horsegpt.animal_disputes to authenticated;

create policy people_history_select on horsegpt.people_history for select to authenticated
  using (actor = (select auth.uid()) or horsegpt.can_manage_animal(animal_id) or horsegpt.is_admin());
grant select on horsegpt.people_history to authenticated;

-- views: signed-in members only (their own read rules apply through security_invoker)
revoke all on horsegpt.sire_offspring_results_v, horsegpt.sire_stats_v from public, anon, authenticated;
grant select on horsegpt.sire_offspring_results_v, horsegpt.sire_stats_v to authenticated, service_role;

-- functions
revoke all on function
  horsegpt.upload_set_review(uuid, jsonb), horsegpt.can_add_animal_records(uuid, text),
  horsegpt.care_note_add(text, text, uuid, uuid, date, text), horsegpt.parentage_trust(),
  horsegpt.animal_ancestor_set(uuid, text, text, text, uuid, text, text),
  horsegpt.data_fix_animal(text, text), horsegpt.data_fix_event(text, text), horsegpt.guard_data_fix_claim(),
  horsegpt._record_rights(uuid), horsegpt.data_fixes_track(), horsegpt.record_vote(uuid, text, text),
  horsegpt.records_audit_queue(int), horsegpt.records_withdraw_claim(uuid), horsegpt.records_appeal_claim(uuid, text, text, uuid[]),
  horsegpt.records_producer_respond(uuid, text, text), horsegpt.records_claim_timeline(uuid), horsegpt.my_record_trust(),
  horsegpt.event_claim_submit(uuid, text, text, text), horsegpt.admin_decide_event_claim(uuid, boolean, text),
  horsegpt.animal_frozen(uuid), horsegpt.guard_people_freeze(), horsegpt.people_log(),
  horsegpt.tie_add_by_name(uuid, text, text, text, numeric, text), horsegpt.ties_claim_by_email(),
  horsegpt.page_access_request(uuid, text, text), horsegpt.people_make_primary(uuid), horsegpt.tie_set_can_add_records(uuid, boolean),
  horsegpt.ownership_change_propose(uuid, jsonb, text, date, text), horsegpt.ownership_change_answer(uuid, boolean),
  horsegpt.ownership_change_visible(uuid),
  horsegpt.lease_offer(uuid, uuid, text, text, date, date, text, text, text), horsegpt.lease_respond(uuid, boolean),
  horsegpt.lease_end(uuid, date), horsegpt.people_dispute_open(uuid, text), horsegpt.admin_dispute_settle(uuid, text),
  horsegpt.dm_member_request_state(), horsegpt.dm_inbox(text), horsegpt.dm_requests(), horsegpt.dm_answer_request(uuid, boolean),
  horsegpt.dm_thread_seen(uuid), horsegpt.my_reports(), horsegpt.admin_set_ticket_status(uuid, text, text),
  horsegpt.admin_find_members(text, text, int, int), horsegpt.invite_email_hint(text)
  from public, anon, authenticated;
grant execute on function
  horsegpt.upload_set_review(uuid, jsonb), horsegpt.can_add_animal_records(uuid, text),
  horsegpt.care_note_add(text, text, uuid, uuid, date, text),
  horsegpt.animal_ancestor_set(uuid, text, text, text, uuid, text, text),
  horsegpt.record_vote(uuid, text, text),
  horsegpt.records_audit_queue(int), horsegpt.records_withdraw_claim(uuid), horsegpt.records_appeal_claim(uuid, text, text, uuid[]),
  horsegpt.records_producer_respond(uuid, text, text), horsegpt.records_claim_timeline(uuid), horsegpt.my_record_trust(),
  horsegpt.event_claim_submit(uuid, text, text, text), horsegpt.admin_decide_event_claim(uuid, boolean, text),
  horsegpt.animal_frozen(uuid),
  horsegpt.tie_add_by_name(uuid, text, text, text, numeric, text), horsegpt.ties_claim_by_email(),
  horsegpt.page_access_request(uuid, text, text), horsegpt.people_make_primary(uuid), horsegpt.tie_set_can_add_records(uuid, boolean),
  horsegpt.ownership_change_propose(uuid, jsonb, text, date, text), horsegpt.ownership_change_answer(uuid, boolean),
  horsegpt.ownership_change_visible(uuid),
  horsegpt.lease_offer(uuid, uuid, text, text, date, date, text, text, text), horsegpt.lease_respond(uuid, boolean),
  horsegpt.lease_end(uuid, date), horsegpt.people_dispute_open(uuid, text), horsegpt.admin_dispute_settle(uuid, text),
  horsegpt.dm_inbox(text), horsegpt.dm_requests(), horsegpt.dm_answer_request(uuid, boolean),
  horsegpt.dm_thread_seen(uuid), horsegpt.my_reports(), horsegpt.admin_set_ticket_status(uuid, text, text),
  horsegpt.admin_find_members(text, text, int, int), horsegpt.invite_email_hint(text)
  to authenticated;
-- the one new signed-out function: a masked hint, rate limited
grant execute on function horsegpt.invite_email_hint(text) to anon;
