-- HorseGPT uploads and records (2026-12-16). Target: Supabase project "HorseGPT APP", schema horsegpt
-- and the private storage bucket "records". Nothing here touches fleet_ops, mail or public.
--
-- WHAT THIS ADDS, IN PLAIN WORDS
--   * A private file store called "records" for papers, photos and videos. Each member can only put
--     files in their own folder. Papers up to 25 MB, videos up to 500 MB. Nothing in it is public.
--   * uploads: one row per file a member adds (what kind of paper it is, which horse, who may see it,
--     and where it is: Reading, Needs your review, Saved, Couldn't read). The same file twice is caught
--     by its fingerprint ("You added this on Dec 3").
--   * extraction_jobs: the reading queue. A background worker (the extract-upload edge function) takes
--     the next file, has the AI read it, and writes what it found. Failed reads retry, then go to an
--     admin list.
--   * upload_fields: every field the AI read, with how sure it was, the page and spot on the page, and the
--     exact words. The member confirms, fixes or skips each line. Nothing is saved before they tap Save.
--     Card and bank numbers are blanked out before they are stored.
--   * record_types and format_profiles: the list of paper kinds (registration paper, Coggins, vet record,
--     earnings report, show results, receipt, farrier note, photo, video ...) and a reading template for each.
--   * facts: every saved fact keeps its source (which file, page, words, how sure, who confirmed). When two
--     sources disagree, both are kept and the member picks.
--   * upload_links: everything an upload created or linked, so it can be opened from each record and undone.
--   * upload_tags: which horse, rider page, event or date a photo or video is about (AI suggests, member confirms).
--   * upload_shares: share one record with another member, or with a vet by a link, for a set number of days.
--   * memberships: association memberships read from membership cards (member numbers private to the owner).
--   * field_corrections and upload_log: fixes members make (so admins can improve templates) and a log of
--     every step, readable by admins only.
--   * A once-a-minute schedule (only if pg_cron is installed) that wakes the reading worker when files wait.
--
-- UNDO (run as the database owner to remove everything this file adds):
--   do $$ begin
--     if exists (select 1 from pg_extension where extname = 'pg_cron') then
--       execute $c$select cron.unschedule(jobid) from cron.job where jobname = 'horsegpt-extract-upload'$c$;
--     end if;
--   end $$;
--   drop policy if exists horsegpt_records_insert on storage.objects;
--   drop policy if exists horsegpt_records_update on storage.objects;
--   drop policy if exists horsegpt_records_delete on storage.objects;
--   drop policy if exists horsegpt_records_select on storage.objects;
--   delete from storage.objects where bucket_id = 'records';
--   delete from storage.buckets where id = 'records';
--   drop function if exists horsegpt.extraction_kick(), horsegpt.extraction_claim_next(text),
--     horsegpt.extraction_complete(uuid, jsonb), horsegpt.extraction_fail(uuid, text, boolean),
--     horsegpt.record_share_resolve(text), horsegpt.upload_create(text, text, bigint, text, text, text, uuid, text, uuid, text),
--     horsegpt.upload_find_duplicate(text), horsegpt.my_uploads(text, uuid), horsegpt.upload_field_decide(uuid, text, text),
--     horsegpt.upload_field_match(uuid, text, uuid, numeric), horsegpt.upload_save(uuid, boolean),
--     horsegpt.upload_link_record(uuid, text, uuid, text, text), horsegpt.upload_undo(uuid),
--     horsegpt.upload_reread(uuid, text), horsegpt.upload_share_member(uuid, uuid, int),
--     horsegpt.upload_share_link(uuid, int, text), horsegpt.upload_unshare(uuid), horsegpt.shared_with_me(),
--     horsegpt.fact_add(text, uuid, text, text, text, text, text, numeric), horsegpt.fact_pick(uuid),
--     horsegpt.fact_sources(text, uuid, text), horsegpt.admin_failed_uploads(int),
--     horsegpt.can_see_upload(uuid), horsegpt.can_see_record_file(text), horsegpt.records_team_can_see(uuid),
--     horsegpt.records_log(uuid, uuid, text, text, text, int), horsegpt.luhn_ok(text),
--     horsegpt.redact_card_numbers(text), horsegpt.records_redact_row(), horsegpt.records_guard_upload(),
--     horsegpt.records_guard_tag(), horsegpt.records_fact_disputes() cascade;
--   drop table if exists horsegpt.upload_log, horsegpt.field_corrections, horsegpt.memberships, horsegpt.facts,
--     horsegpt.upload_shares, horsegpt.upload_tags, horsegpt.upload_links, horsegpt.upload_fields,
--     horsegpt.extraction_jobs, horsegpt.uploads, horsegpt.format_profiles, horsegpt.record_types cascade;
--
-- No existing table or function is changed by this file.

-- ===========================================================================
-- helpers: card-number redaction (UPL-40)
-- ===========================================================================
create or replace function horsegpt.luhn_ok(p_digits text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare v_sum int := 0; v_d int; v_alt boolean := false; i int;
begin
  if p_digits is null or p_digits !~ '^[0-9]+$' then return false; end if;
  for i in reverse length(p_digits)..1 loop
    v_d := substr(p_digits, i, 1)::int;
    if v_alt then v_d := v_d * 2; if v_d > 9 then v_d := v_d - 9; end if; end if;
    v_sum := v_sum + v_d;
    v_alt := not v_alt;
  end loop;
  return v_sum % 10 = 0;
end $$;

-- Blanks any 13-19 digit run (spaces or dashes allowed) that passes the card checksum.
create or replace function horsegpt.redact_card_numbers(p_text text)
returns text language plpgsql immutable set search_path = '' as $$
declare v_out text := p_text; m text[]; v_digits text;
begin
  if p_text is null then return null; end if;
  for m in select regexp_matches(p_text, '(?<![0-9])[0-9](?:[ -]?[0-9]){12,18}(?![0-9])', 'g') loop
    v_digits := regexp_replace(m[1], '[^0-9]', '', 'g');
    if length(v_digits) between 13 and 19 and horsegpt.luhn_ok(v_digits) then
      v_out := replace(v_out, m[1], '[number removed]');
    end if;
  end loop;
  return v_out;
end $$;

-- ===========================================================================
-- record types and reading templates (UPL-03, UPL-05, UPL-29)
-- ===========================================================================
create table horsegpt.record_types (
  code text primary key check (code ~ '^[a-z_]{2,40}$'),
  label text not null check (char_length(btrim(label)) between 2 and 80),
  grp text not null check (grp in ('papers', 'results', 'care', 'money', 'membership', 'event', 'media', 'import', 'other')),
  sort int not null default 100
);
insert into horsegpt.record_types (code, label, grp, sort) values
  ('registration_certificate', 'Registration certificate', 'papers', 10),
  ('earnings_report', 'Earnings report (Equi-Stat and others)', 'results', 20),
  ('show_record', 'Show record', 'results', 30),
  ('results_sheet', 'Results sheet', 'results', 40),
  ('draw_sheet', 'Draw sheet', 'results', 50),
  ('standings', 'Standings', 'results', 60),
  ('coggins', 'Coggins test', 'care', 70),
  ('health_certificate', 'Health certificate', 'care', 80),
  ('vaccine_record', 'Vaccine record', 'care', 90),
  ('vet_record', 'Vet record', 'care', 100),
  ('vet_bill', 'Vet bill', 'money', 110),
  ('farrier_note', 'Farrier note or bill', 'care', 120),
  ('receipt_invoice', 'Receipt or invoice', 'money', 130),
  ('membership_card', 'Membership card', 'membership', 140),
  ('dna_report', 'DNA report', 'papers', 150),
  ('nomination_receipt', 'Nomination receipt', 'papers', 160),
  ('breeding_certificate', 'Breeding certificate', 'papers', 170),
  ('bill_of_sale', 'Bill of sale', 'papers', 180),
  ('event_flyer', 'Event flyer', 'event', 190),
  ('horse_photo', 'Horse photo', 'media', 200),
  ('run_video', 'Run video', 'media', 210),
  ('riding_video', 'Riding video', 'media', 220),
  ('barn_app_export', 'Export from another barn app (CSV or Excel)', 'import', 230),
  ('other', 'Other', 'other', 900),
  ('unknown', 'Not sure yet', 'other', 999);

create table horsegpt.format_profiles (
  id uuid primary key default gen_random_uuid(),
  record_type text not null references horsegpt.record_types (code) on update cascade,
  name text not null unique check (char_length(btrim(name)) between 2 and 120),
  issuer text check (issuer is null or char_length(issuer) <= 120),
  version int not null default 1 check (version >= 1),
  fields jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array'),
  instructions text check (instructions is null or char_length(instructions) <= 8000),
  active boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index format_profiles_type_idx on horsegpt.format_profiles (record_type) where active;
create index format_profiles_updated_by_idx on horsegpt.format_profiles (updated_by);
create trigger format_profiles_touch before update on horsegpt.format_profiles
  for each row execute function horsegpt.touch_updated_at();

-- Field names follow the example AQHA paper and Equi-Stat report read on Dec 15 (uploads/extracted.json).
insert into horsegpt.format_profiles (record_type, name, issuer, fields, instructions) values
('registration_certificate', 'AQHA Certificate of Registration', 'AQHA',
 '[{"field":"document_type","grp":"document"},{"field":"horse.registered_name","grp":"horse"},{"field":"horse.reg_no","grp":"horse"},
   {"field":"horse.breed","grp":"horse"},{"field":"horse.foal_date","grp":"horse"},{"field":"horse.color","grp":"horse"},
   {"field":"horse.sex","grp":"horse"},{"field":"horse.state_foaled","grp":"horse"},{"field":"horse.conception","grp":"horse"},
   {"field":"horse.parentage_verified","grp":"horse"},{"field":"horse.microchip","grp":"horse"},
   {"field":"sire","grp":"pedigree"},{"field":"sire.sire","grp":"pedigree"},{"field":"sire.dam","grp":"pedigree"},
   {"field":"sire.sire.sire","grp":"pedigree"},{"field":"sire.sire.dam","grp":"pedigree"},{"field":"sire.dam.sire","grp":"pedigree"},
   {"field":"sire.dam.dam","grp":"pedigree"},{"field":"dam","grp":"pedigree"},{"field":"dam.sire","grp":"pedigree"},
   {"field":"dam.dam","grp":"pedigree"},{"field":"dam.sire.sire","grp":"pedigree"},{"field":"dam.sire.dam","grp":"pedigree"},
   {"field":"dam.dam.sire","grp":"pedigree"},{"field":"dam.dam.dam","grp":"pedigree"},
   {"field":"breeder","grp":"people"},{"field":"breeder.location","grp":"people"},{"field":"current_owner","grp":"people"},
   {"field":"current_owner.location","grp":"people"},{"field":"date_acquired","grp":"dates"}]'::jsonb,
 'Each pedigree ancestor: name, foal year and registration number in value_json {"name","year","reg_no"}. AQHA numbers have up to 7 digits. A year printed as (1901) is a placeholder: report it as UNKNOWN with the quote.'),
('earnings_report', 'Equi-Stat Individual Horse Report', 'Quarter Horse News / Equi-Stat',
 '[{"field":"document_type","grp":"document"},{"field":"report_date","grp":"dates"},{"field":"horse","grp":"horse"},
   {"field":"sire","grp":"pedigree"},{"field":"dam","grp":"pedigree"},{"field":"mgs","grp":"pedigree"},
   {"field":"owners","grp":"people"},{"field":"riders","grp":"people"},{"field":"legend","grp":"document"},
   {"field":"earnings_by_year","grp":"results"},{"field":"earnings_lifetime","grp":"results"},{"field":"placings_count","grp":"results"},
   {"field":"results[]","grp":"results"}]'::jsonb,
 'One results[n] field per run with value_json {"owner","exhibitor","money","round","place","tie","date","show","code","restricts","asn"}. Decode event codes with the legend printed on the report. earnings_by_year value_json is {"2015": 13027.00, ...}.'),
('coggins', 'Coggins (EIA) test, any lab incl. GlobalVetLink', null,
 '[{"field":"document_type","grp":"document"},{"field":"horse.registered_name","grp":"horse"},{"field":"horse.microchip","grp":"horse"},
   {"field":"care.test_date","grp":"dates"},{"field":"care.result","grp":"care"},{"field":"care.expires_on","grp":"dates"},
   {"field":"care.vet_name","grp":"people"},{"field":"care.lab","grp":"care"},{"field":"care.accession_no","grp":"care"}]'::jsonb, null),
('vaccine_record', 'Vaccine record', null,
 '[{"field":"document_type","grp":"document"},{"field":"horse.registered_name","grp":"horse"},
   {"field":"care.shots[]","grp":"care"},{"field":"care.next_due","grp":"dates"},{"field":"care.vet_name","grp":"people"}]'::jsonb,
 'One care.shots[n] per shot with value_json {"vaccine","date","lot","next_due"}.'),
('vet_bill', 'Vet or farrier bill', null,
 '[{"field":"document_type","grp":"document"},{"field":"horse.registered_name","grp":"horse"},{"field":"care.visit_date","grp":"dates"},
   {"field":"care.treatments[]","grp":"care"},{"field":"money.total","grp":"money"},{"field":"care.vet_name","grp":"people"}]'::jsonb,
 'Never read card or bank numbers.'),
('membership_card', 'Association membership card', null,
 '[{"field":"document_type","grp":"document"},{"field":"membership.association","grp":"membership"},{"field":"membership.member_no","grp":"membership"},
   {"field":"membership.level","grp":"membership"},{"field":"membership.expires_on","grp":"dates"},{"field":"membership.member_name","grp":"people"}]'::jsonb,
 'Associations include NBHA, WPRA, AQHA, APHA, NRHA, NSBA, USEF.'),
('event_flyer', 'Event flyer', null,
 '[{"field":"event.name","grp":"event"},{"field":"event.start","grp":"dates"},{"field":"event.end","grp":"dates"},
   {"field":"event.place","grp":"event"},{"field":"event.classes[]","grp":"event"},{"field":"event.fees","grp":"money"},
   {"field":"event.added_money","grp":"money"},{"field":"event.producer","grp":"people"}]'::jsonb, null),
('results_sheet', 'Results, draw sheet or standings', null,
 '[{"field":"event.name","grp":"event"},{"field":"event.start","grp":"dates"},{"field":"results[]","grp":"results"}]'::jsonb,
 'Runs read from a rider''s sheet are labelled Added by rider, never Official.');

-- ===========================================================================
-- private storage bucket "records" (folder per member; size and file-kind limits) (UPL-02)
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('records', 'records', false, 524288000, array[
  'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp',
  'video/mp4', 'video/quicktime',
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv'])
on conflict (id) do nothing;

-- ===========================================================================
-- uploads (UPL-01, 02, 03, 34, 36, 39, 41, 46)
-- ===========================================================================
create table horsegpt.uploads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file_path text not null unique check (char_length(file_path) <= 400 and file_path like owner_id::text || '/%'),
  file_name text check (file_name is null or char_length(file_name) <= 200),
  mime_type text not null check (mime_type in (
    'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp', 'video/mp4', 'video/quicktime',
    'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv')),
  size_bytes bigint not null check (size_bytes > 0),
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  source text not null default 'other' check (source in ('chat', 'horse_page', 'area', 'camera', 'share_sheet', 'drop', 'import', 'other')),
  batch_id uuid, -- set by the app when several files are added together (one review list)
  title text check (title is null or char_length(title) <= 120),
  kind_hint text references horsegpt.record_types (code) on update cascade,
  kind_detected text references horsegpt.record_types (code) on update cascade,
  kind_confidence numeric(4, 3) check (kind_confidence is null or kind_confidence between 0 and 1),
  template_id uuid references horsegpt.format_profiles (id) on delete set null,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  barn_id uuid, -- loose link to the barn/team table (another area); used when visibility = 'team'
  visibility text not null default 'private' check (visibility in ('private', 'team', 'members')),
  status text not null default 'queued'
    check (status in ('queued', 'reading', 'needs_review', 'needs_retake', 'saved', 'failed', 'undone')),
  retake_tip text check (retake_tip is null or char_length(retake_tip) <= 300),
  report_date date,
  checks jsonb not null default '{}'::jsonb check (jsonb_typeof(checks) = 'object'),
  saved_at timestamptz,
  undone_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uploads_size_by_kind check (
    size_bytes <= case when mime_type like 'video/%' then 524288000 else 26214400 end),
  constraint uploads_one_per_file unique (owner_id, file_sha256)
);
create index uploads_owner_created_idx on horsegpt.uploads (owner_id, created_at desc);
create index uploads_animal_idx on horsegpt.uploads (animal_id);
create index uploads_batch_idx on horsegpt.uploads (batch_id);
create index uploads_barn_idx on horsegpt.uploads (barn_id);
create index uploads_template_idx on horsegpt.uploads (template_id);
create index uploads_kind_hint_idx on horsegpt.uploads (kind_hint);
create index uploads_kind_detected_idx on horsegpt.uploads (kind_detected);
create index uploads_visibility_idx on horsegpt.uploads (visibility);
create trigger uploads_touch before update on horsegpt.uploads
  for each row execute function horsegpt.touch_updated_at();

-- ===========================================================================
-- reading queue (UPL-36, 37, 43, 45)
-- ===========================================================================
create table horsegpt.extraction_jobs (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references horsegpt.uploads (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'needs_review')),
  model text check (model is null or model ~ '^[A-Za-z0-9._:/-]{1,80}$'),
  attempts int not null default 0 check (attempts >= 0),
  max_attempts int not null default 3 check (max_attempts between 1 and 10),
  run_after timestamptz not null default now(),
  worker text check (worker is null or char_length(worker) <= 80),
  started_at timestamptz,
  finished_at timestamptz,
  error text check (error is null or char_length(error) <= 2000),
  created_at timestamptz not null default now()
);
create index extraction_jobs_upload_idx on horsegpt.extraction_jobs (upload_id);
create index extraction_jobs_owner_idx on horsegpt.extraction_jobs (owner_id, created_at desc);
create index extraction_jobs_queue_idx on horsegpt.extraction_jobs (run_after, created_at) where status = 'queued';
create index extraction_jobs_running_idx on horsegpt.extraction_jobs (started_at) where status = 'running';
create index extraction_jobs_failed_idx on horsegpt.extraction_jobs (finished_at desc) where status = 'failed';
create unique index extraction_jobs_one_active on horsegpt.extraction_jobs (upload_id) where status in ('queued', 'running');

-- ===========================================================================
-- extracted fields (UPL-05, 06, 12, 13, 18) and the review decisions
-- ===========================================================================
create table horsegpt.upload_fields (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references horsegpt.uploads (id) on delete cascade,
  job_id uuid references horsegpt.extraction_jobs (id) on delete set null,
  seq int not null default 0,
  grp text not null default 'other'
    check (grp in ('document', 'horse', 'pedigree', 'people', 'results', 'dates', 'care', 'money', 'membership', 'event', 'other')),
  field text not null check (field ~ '^[a-z0-9_.\[\]-]{1,120}$'),
  label text check (label is null or char_length(label) <= 120),
  value text check (value is null or char_length(value) <= 4000),
  value_json jsonb,
  is_unknown boolean not null default false,
  confidence numeric(4, 3) check (confidence is null or confidence between 0 and 1),
  page int check (page is null or page between 1 and 10000),
  box jsonb check (box is null or jsonb_typeof(box) = 'object'),
  region text check (region is null or char_length(region) <= 200),
  quote text check (quote is null or char_length(quote) <= 1000),
  candidates jsonb not null default '[]'::jsonb check (jsonb_typeof(candidates) = 'array'),
  target_kind text check (target_kind is null or target_kind in
    ('animal', 'profile', 'person', 'event', 'run', 'membership', 'care_record', 'other')),
  target_id uuid,
  match_confidence numeric(4, 3) check (match_confidence is null or match_confidence between 0 and 1),
  decision text not null default 'pending' check (decision in ('pending', 'confirmed', 'fixed', 'skipped', 'replaced')),
  fixed_value text check (fixed_value is null or char_length(fixed_value) <= 4000),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  redacted boolean not null default false,
  created_at timestamptz not null default now(),
  constraint upload_fields_fixed_has_value check (decision <> 'fixed' or fixed_value is not null)
);
create index upload_fields_upload_idx on horsegpt.upload_fields (upload_id, seq);
create index upload_fields_job_idx on horsegpt.upload_fields (job_id);
create index upload_fields_decided_by_idx on horsegpt.upload_fields (decided_by);
create index upload_fields_target_idx on horsegpt.upload_fields (target_kind, target_id);

-- ===========================================================================
-- what each upload created or linked (UPL-17, 35)
-- ===========================================================================
create table horsegpt.upload_links (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references horsegpt.uploads (id) on delete cascade,
  target_kind text not null check (target_kind in
    ('animal', 'profile', 'person', 'event', 'run', 'membership', 'care_record', 'calendar_item', 'other')),
  target_id uuid not null,
  action text not null default 'created' check (action in ('created', 'linked', 'changed')),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  unique (upload_id, target_kind, target_id)
);
create index upload_links_target_idx on horsegpt.upload_links (target_kind, target_id);

-- ===========================================================================
-- photo and video tags (UPL-22, 23, 24, 41)
-- ===========================================================================
create table horsegpt.upload_tags (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references horsegpt.uploads (id) on delete cascade,
  target_kind text not null check (target_kind in ('animal', 'profile', 'event', 'run', 'ride', 'date', 'place')),
  target_id uuid,
  tag_date date,
  place text check (place is null or char_length(place) <= 120),
  label text check (label is null or char_length(label) <= 120),
  is_main_photo boolean not null default false,
  suggested_by_ai boolean not null default false,
  confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint upload_tags_shape check (
    (target_kind in ('animal', 'profile', 'event', 'run', 'ride') and target_id is not null)
    or (target_kind = 'date' and tag_date is not null)
    or (target_kind = 'place' and place is not null))
);
create index upload_tags_upload_idx on horsegpt.upload_tags (upload_id);
create index upload_tags_target_idx on horsegpt.upload_tags (target_kind, target_id);
create unique index upload_tags_one_main_photo on horsegpt.upload_tags (target_id)
  where is_main_photo and target_kind = 'animal' and confirmed;

-- ===========================================================================
-- sharing one record with a member, or with a vet by link, for a set time
-- ===========================================================================
create table horsegpt.upload_shares (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references horsegpt.uploads (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  shared_with uuid references auth.users (id) on delete cascade,
  token_hash text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  label text check (label is null or char_length(label) <= 80),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  open_count int not null default 0 check (open_count >= 0),
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  constraint upload_shares_one_way check ((shared_with is null) <> (token_hash is null))
);
create index upload_shares_upload_idx on horsegpt.upload_shares (upload_id);
create index upload_shares_owner_idx on horsegpt.upload_shares (owner_id);
create index upload_shares_with_idx on horsegpt.upload_shares (shared_with, expires_at);

-- ===========================================================================
-- facts with provenance (UPL-18, 20, 21)
-- ===========================================================================
create table horsegpt.facts (
  id uuid primary key default gen_random_uuid(),
  subject_kind text not null check (subject_kind in ('animal', 'profile', 'person', 'event', 'run', 'membership', 'care_record', 'other')),
  subject_id uuid not null,
  field text not null check (field ~ '^[a-z0-9_.\[\]-]{1,120}$'),
  value text not null check (char_length(value) <= 4000),
  source_kind text not null check (source_kind in ('upload', 'registry', 'web', 'producer', 'user')),
  upload_id uuid references horsegpt.uploads (id) on delete cascade,
  field_id uuid references horsegpt.upload_fields (id) on delete set null,
  source_ref text check (source_ref is null or char_length(source_ref) <= 500),
  page int check (page is null or page between 1 and 10000),
  quote text check (quote is null or char_length(quote) <= 1000),
  confidence numeric(4, 3) check (confidence is null or confidence between 0 and 1),
  read_at timestamptz not null default now(),
  report_date date,
  created_by uuid default auth.uid() references auth.users (id) on delete cascade,
  confirmed_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  status text not null default 'current' check (status in ('current', 'disputed', 'not_chosen', 'replaced')),
  visibility text not null default 'private' check (visibility in ('private', 'team', 'members')),
  created_at timestamptz not null default now(),
  constraint facts_upload_source check ((source_kind = 'upload') = (upload_id is not null)),
  constraint facts_web_has_link check (source_kind <> 'web' or (source_ref is not null and source_ref ~ '^https?://'))
);
create index facts_subject_idx on horsegpt.facts (subject_kind, subject_id, field);
create index facts_upload_idx on horsegpt.facts (upload_id);
create index facts_field_idx on horsegpt.facts (field_id);
create index facts_created_by_idx on horsegpt.facts (created_by);
create index facts_confirmed_by_idx on horsegpt.facts (confirmed_by);
create unique index facts_one_per_field on horsegpt.facts (field_id) where field_id is not null;

-- ===========================================================================
-- memberships read from cards (UPL-27). Owner only.
-- ===========================================================================
create table horsegpt.memberships (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  association text not null check (char_length(btrim(association)) between 2 and 80),
  member_no text check (member_no is null or char_length(member_no) <= 40),
  level text check (level is null or char_length(level) <= 60),
  expires_on date,
  upload_id uuid references horsegpt.uploads (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index memberships_owner_idx on horsegpt.memberships (owner_id, expires_on);
create index memberships_upload_idx on horsegpt.memberships (upload_id);
create trigger memberships_touch before update on horsegpt.memberships
  for each row execute function horsegpt.touch_updated_at();

-- ===========================================================================
-- fixes that teach templates (UPL-44) and the step log (UPL-43): admins read
-- ===========================================================================
create table horsegpt.field_corrections (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references horsegpt.format_profiles (id) on delete set null,
  record_type text references horsegpt.record_types (code) on update cascade on delete set null,
  field text not null,
  read_value text check (read_value is null or char_length(read_value) <= 4000),
  fixed_value text check (fixed_value is null or char_length(fixed_value) <= 4000),
  upload_id uuid references horsegpt.uploads (id) on delete set null,
  corrected_by uuid references auth.users (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'applied', 'dismissed')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index field_corrections_template_idx on horsegpt.field_corrections (template_id, status);
create index field_corrections_type_idx on horsegpt.field_corrections (record_type);
create index field_corrections_upload_idx on horsegpt.field_corrections (upload_id);
create index field_corrections_by_idx on horsegpt.field_corrections (corrected_by);
create index field_corrections_reviewed_by_idx on horsegpt.field_corrections (reviewed_by);

create table horsegpt.upload_log (
  id bigint primary key generated always as identity,
  upload_id uuid references horsegpt.uploads (id) on delete set null,
  job_id uuid references horsegpt.extraction_jobs (id) on delete set null,
  step text not null check (step ~ '^[a-z_]{2,40}$'),
  model text check (model is null or char_length(model) <= 80),
  result text check (result is null or char_length(result) <= 2000),
  ms int check (ms is null or ms >= 0),
  actor uuid references auth.users (id) on delete set null,
  at timestamptz not null default now()
);
create index upload_log_upload_idx on horsegpt.upload_log (upload_id, at);
create index upload_log_job_idx on horsegpt.upload_log (job_id);
create index upload_log_actor_idx on horsegpt.upload_log (actor);
create index upload_log_at_idx on horsegpt.upload_log (at desc);

-- ===========================================================================
-- access helpers
-- ===========================================================================
-- Barn team check. Placeholder until the barn/team area lands: nobody sees 'team' uploads but the owner
-- and people it is shared with. The barn area replaces this body (same signature) with a real role check.
create or replace function horsegpt.records_team_can_see(p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select false;
$$;

create or replace function horsegpt.can_see_upload(p_upload uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.uploads u
    where u.id = p_upload and horsegpt.is_member() and (
      u.owner_id = (select auth.uid())
      or (u.visibility = 'members' and u.status <> 'undone' and not horsegpt.blocked_by_me(u.owner_id))
      or (u.visibility = 'team' and u.barn_id is not null and horsegpt.records_team_can_see(u.barn_id))
      or exists (select 1 from horsegpt.upload_shares s
                 where s.upload_id = u.id and s.shared_with = (select auth.uid())
                   and s.revoked_at is null and s.expires_at > now())));
$$;

create or replace function horsegpt.can_see_record_file(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.uploads u where u.file_path = p_name and horsegpt.can_see_upload(u.id));
$$;

create or replace function horsegpt.records_log(p_upload uuid, p_job uuid, p_step text, p_model text, p_result text, p_ms int)
returns void language sql volatile security definer set search_path = '' as $$
  insert into horsegpt.upload_log (upload_id, job_id, step, model, result, ms, actor)
  values (p_upload, p_job, p_step, left(p_model, 80), left(p_result, 2000), p_ms, (select auth.uid()));
$$;

-- ===========================================================================
-- triggers: redaction, upload guard, tag guard, disputes
-- ===========================================================================
-- Card and bank numbers never reach storage (UPL-40). Microchip and tattoo numbers are kept (UPL-28).
create or replace function horsegpt.records_redact_row()
returns trigger language plpgsql set search_path = '' as $$
declare v_sensitive boolean := new.field ~ '(card|bank|routing|iban|account_no|account_number|acct|cvv|ssn)';
        v_chip boolean := new.field ~ '(microchip|chip|tattoo)';
        v_before text; v_json text;
begin
  if tg_table_name = 'upload_fields' then
    v_before := coalesce(new.value, '') || coalesce(new.quote, '') || coalesce(new.fixed_value, '') || coalesce(new.value_json::text, '');
    if v_sensitive then
      new.value := null; new.quote := null; new.value_json := null;
      new.fixed_value := case when new.fixed_value is null then null else '[number removed]' end;
      new.redacted := true;
    elsif not v_chip then
      new.value := horsegpt.redact_card_numbers(new.value);
      new.quote := horsegpt.redact_card_numbers(new.quote);
      new.fixed_value := horsegpt.redact_card_numbers(new.fixed_value);
      if new.value_json is not null then
        v_json := horsegpt.redact_card_numbers(new.value_json::text);
        if v_json <> new.value_json::text then
          begin
            new.value_json := v_json::jsonb;
          exception when others then
            new.value_json := null; -- the number sat outside a JSON string: drop the whole structure
          end;
        end if;
      end if;
      if v_before <> coalesce(new.value, '') || coalesce(new.quote, '') || coalesce(new.fixed_value, '') || coalesce(new.value_json::text, '') then
        new.redacted := true;
      end if;
    end if;
  elsif tg_table_name = 'facts' then
    if v_sensitive then
      raise exception 'HG_SENSITIVE: card and bank numbers are never saved' using errcode = '22023';
    elsif not v_chip then
      new.value := horsegpt.redact_card_numbers(new.value);
      new.quote := horsegpt.redact_card_numbers(new.quote);
    end if;
  elsif tg_table_name = 'field_corrections' then
    if v_sensitive then
      new.read_value := null; new.fixed_value := null;
    elsif not v_chip then
      new.read_value := horsegpt.redact_card_numbers(new.read_value);
      new.fixed_value := horsegpt.redact_card_numbers(new.fixed_value);
    end if;
  end if;
  return new;
end $$;
create trigger upload_fields_redact before insert or update on horsegpt.upload_fields
  for each row execute function horsegpt.records_redact_row();
create trigger facts_redact before insert or update of value, quote, field on horsegpt.facts
  for each row execute function horsegpt.records_redact_row();
create trigger field_corrections_redact before insert or update on horsegpt.field_corrections
  for each row execute function horsegpt.records_redact_row();

-- The horse on an upload must be the owner's or a members-visible horse; a photo or video tagged to a
-- youth rider page can never be shown to all members (UPL-41, youth rule).
create or replace function horsegpt.records_guard_upload()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.animal_id is not null and (tg_op = 'INSERT' or new.animal_id is distinct from old.animal_id) and not exists (
      select 1 from horsegpt.animals a
      where a.id = new.animal_id and (a.owner_id = new.owner_id or (a.visibility = 'members' and a.hidden_at is null))) then
    raise exception 'HG_NOT_FOUND: that horse was not found' using errcode = '22023';
  end if;
  if new.visibility = 'members' and tg_op = 'UPDATE' and exists (
      select 1 from horsegpt.upload_tags t join horsegpt.profiles p on p.id = t.target_id
      where t.upload_id = new.id and t.target_kind = 'profile' and p.is_minor) then
    raise exception 'HG_MINOR_PRIVATE: files that show a youth rider stay private or team only' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger uploads_guard before insert or update on horsegpt.uploads
  for each row execute function horsegpt.records_guard_upload();

create or replace function horsegpt.records_guard_tag()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  select u.owner_id into v_owner from horsegpt.uploads u where u.id = new.upload_id;
  if new.target_kind = 'animal' and not exists (
      select 1 from horsegpt.animals a where a.id = new.target_id
        and (a.owner_id = v_owner or (a.visibility = 'members' and a.hidden_at is null))) then
    raise exception 'HG_NOT_FOUND: that horse was not found' using errcode = '22023';
  end if;
  if new.is_main_photo and (new.target_kind <> 'animal' or not exists (
      select 1 from horsegpt.animals a where a.id = new.target_id and a.owner_id = v_owner)) then
    raise exception 'HG_NOT_OWNER: only the horse''s owner picks the main photo' using errcode = '42501';
  end if;
  if new.target_kind = 'profile' then
    if not exists (select 1 from horsegpt.profiles p where p.id = new.target_id
                   and (p.owner_id = v_owner or (p.visibility = 'members' and p.hidden_at is null))) then
      raise exception 'HG_NOT_FOUND: that page was not found' using errcode = '22023';
    end if;
    if exists (select 1 from horsegpt.profiles p where p.id = new.target_id and p.is_minor) then
      update horsegpt.uploads set visibility = 'private' where id = new.upload_id and visibility = 'members';
    end if;
  end if;
  return new;
end $$;
create trigger upload_tags_guard before insert or update on horsegpt.upload_tags
  for each row execute function horsegpt.records_guard_tag();

-- When two sources disagree on the same fact, both are kept and marked disputed (UPL-21).
create or replace function horsegpt.records_fact_disputes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from horsegpt.facts f
             where f.subject_kind = new.subject_kind and f.subject_id = new.subject_id and f.field = new.field
               and f.id <> new.id and f.status in ('current', 'disputed')
               and lower(btrim(f.value)) <> lower(btrim(new.value))) then
    update horsegpt.facts f set status = 'disputed'
     where f.subject_kind = new.subject_kind and f.subject_id = new.subject_id and f.field = new.field
       and f.status in ('current', 'disputed');
  end if;
  return null;
end $$;
create trigger facts_disputes after insert on horsegpt.facts
  for each row execute function horsegpt.records_fact_disputes();

-- ===========================================================================
-- row-level security
-- ===========================================================================
alter table horsegpt.record_types enable row level security;
alter table horsegpt.record_types force row level security;
alter table horsegpt.format_profiles enable row level security;
alter table horsegpt.format_profiles force row level security;
alter table horsegpt.uploads enable row level security;
alter table horsegpt.uploads force row level security;
alter table horsegpt.extraction_jobs enable row level security;
alter table horsegpt.extraction_jobs force row level security;
alter table horsegpt.upload_fields enable row level security;
alter table horsegpt.upload_fields force row level security;
alter table horsegpt.upload_links enable row level security;
alter table horsegpt.upload_links force row level security;
alter table horsegpt.upload_tags enable row level security;
alter table horsegpt.upload_tags force row level security;
alter table horsegpt.upload_shares enable row level security;
alter table horsegpt.upload_shares force row level security;
alter table horsegpt.facts enable row level security;
alter table horsegpt.facts force row level security;
alter table horsegpt.memberships enable row level security;
alter table horsegpt.memberships force row level security;
alter table horsegpt.field_corrections enable row level security;
alter table horsegpt.field_corrections force row level security;
alter table horsegpt.upload_log enable row level security;
alter table horsegpt.upload_log force row level security;

-- record types and templates: members read; admins edit.
create policy record_types_member_select on horsegpt.record_types for select to authenticated using (horsegpt.is_member());
create policy record_types_admin_insert on horsegpt.record_types for insert to authenticated with check (horsegpt.is_admin());
create policy record_types_admin_update on horsegpt.record_types for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy record_types_admin_delete on horsegpt.record_types for delete to authenticated using (horsegpt.is_admin());
create policy format_profiles_member_select on horsegpt.format_profiles for select to authenticated
  using ((active and horsegpt.is_member()) or horsegpt.is_admin());
create policy format_profiles_admin_insert on horsegpt.format_profiles for insert to authenticated with check (horsegpt.is_admin());
create policy format_profiles_admin_update on horsegpt.format_profiles for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy format_profiles_admin_delete on horsegpt.format_profiles for delete to authenticated using (horsegpt.is_admin());

-- uploads: owner, shares, team, members when shared with all. Made only through upload_create().
create policy uploads_select on horsegpt.uploads for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.can_see_upload(id));
create policy uploads_update_own on horsegpt.uploads for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy uploads_delete_own on horsegpt.uploads for delete to authenticated
  using (owner_id = (select auth.uid()));

-- jobs: the owner sees their own reading status; admins see all (the failed-reads list).
create policy extraction_jobs_select on horsegpt.extraction_jobs for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());

-- fields, links: whoever may see the upload; writes through the review functions only.
create policy upload_fields_select on horsegpt.upload_fields for select to authenticated
  using (horsegpt.can_see_upload(upload_id));
create policy upload_links_select on horsegpt.upload_links for select to authenticated
  using (horsegpt.can_see_upload(upload_id));

-- tags: whoever may see the upload reads; the upload's owner adds, confirms and removes.
create policy upload_tags_select on horsegpt.upload_tags for select to authenticated
  using (horsegpt.can_see_upload(upload_id));
create policy upload_tags_insert on horsegpt.upload_tags for insert to authenticated
  with check (horsegpt.is_member() and exists (
    select 1 from horsegpt.uploads u where u.id = upload_id and u.owner_id = (select auth.uid())));
create policy upload_tags_update on horsegpt.upload_tags for update to authenticated
  using (exists (select 1 from horsegpt.uploads u where u.id = upload_id and u.owner_id = (select auth.uid())))
  with check (exists (select 1 from horsegpt.uploads u where u.id = upload_id and u.owner_id = (select auth.uid())));
create policy upload_tags_delete on horsegpt.upload_tags for delete to authenticated
  using (exists (select 1 from horsegpt.uploads u where u.id = upload_id and u.owner_id = (select auth.uid())));

-- shares: the owner sees all their shares; a member sees the shares made to them.
create policy upload_shares_select on horsegpt.upload_shares for select to authenticated
  using (owner_id = (select auth.uid()) or shared_with = (select auth.uid()));

-- facts: the person who added it; members when shared with all; anyone who may see the source upload.
create policy facts_select on horsegpt.facts for select to authenticated
  using (created_by = (select auth.uid())
         or (visibility = 'members' and horsegpt.is_member() and not horsegpt.blocked_by_me(created_by))
         or (upload_id is not null and horsegpt.can_see_upload(upload_id)));
create policy facts_update_own on horsegpt.facts for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
create policy facts_delete_own on horsegpt.facts for delete to authenticated
  using (created_by = (select auth.uid()) and source_kind = 'user');

-- memberships: owner only.
create policy memberships_select on horsegpt.memberships for select to authenticated
  using (owner_id = (select auth.uid()));
create policy memberships_insert on horsegpt.memberships for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
              and (upload_id is null or exists (select 1 from horsegpt.uploads u
                                                where u.id = upload_id and u.owner_id = (select auth.uid()))));
create policy memberships_update on horsegpt.memberships for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy memberships_delete on horsegpt.memberships for delete to authenticated
  using (owner_id = (select auth.uid()));

-- corrections and log: admins only.
create policy field_corrections_admin_select on horsegpt.field_corrections for select to authenticated using (horsegpt.is_admin());
create policy field_corrections_admin_update on horsegpt.field_corrections for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy upload_log_admin_select on horsegpt.upload_log for select to authenticated using (horsegpt.is_admin());

-- storage: each member writes only in their own folder; files are read by their owner and by whoever
-- may see the upload row (shares, team, members). Vet links go through record_share_resolve() on the server.
create policy horsegpt_records_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'records' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_records_update on storage.objects for update to authenticated
  using (bucket_id = 'records' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'records' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_records_delete on storage.objects for delete to authenticated
  using (bucket_id = 'records' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_records_select on storage.objects for select to authenticated
  using (bucket_id = 'records' and (
    ((storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member())
    or horsegpt.can_see_record_file(name)));

-- ===========================================================================
-- member functions
-- ===========================================================================
-- Is this file already here? (call before uploading; matches on the file's fingerprint) (UPL-34)
create or replace function horsegpt.upload_find_duplicate(p_sha256 text)
returns table (upload_id uuid, first_added_at timestamptz, status text, file_name text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.created_at, u.status, u.file_name from horsegpt.uploads u
  where u.owner_id = (select auth.uid()) and u.file_sha256 = lower(btrim(p_sha256)) and horsegpt.is_member();
$$;

-- Register an uploaded file and queue it for reading. Same file again: returns the earlier upload with
-- duplicate = true and queues nothing (the app removes the new copy from storage). Up to 200 a day.
create or replace function horsegpt.upload_create(
  p_file_path text, p_mime text, p_size bigint, p_sha256 text,
  p_file_name text default null, p_kind_hint text default null, p_animal_id uuid default null,
  p_visibility text default 'private', p_batch_id uuid default null, p_source text default 'other')
returns table (upload_id uuid, duplicate boolean, first_added_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_dup horsegpt.uploads%rowtype; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_dup from horsegpt.uploads u where u.owner_id = v_me and u.file_sha256 = lower(btrim(p_sha256));
  if found and v_dup.status <> 'undone' then
    perform horsegpt.records_log(v_dup.id, null, 'duplicate', null, null, null);
    return query select v_dup.id, true, v_dup.created_at;
    return;
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.uploads u where u.owner_id = v_me and u.created_at > now() - interval '1 day') >= 200 then
    raise exception 'HG_UPLOAD_LIMIT: 200 files a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_kind_hint is not null and not exists (select 1 from horsegpt.record_types t where t.code = p_kind_hint) then
    raise exception 'HG_BAD_KIND: unknown record type' using errcode = '22023';
  end if;
  if found then
    -- an undone upload of the same file: read it again from scratch
    update horsegpt.uploads set status = 'queued', undone_at = null, saved_at = null, file_path = p_file_path,
           animal_id = coalesce(p_animal_id, animal_id), retake_tip = null
     where id = v_dup.id;
    v_id := v_dup.id;
  else
    insert into horsegpt.uploads (owner_id, file_path, file_name, mime_type, size_bytes, file_sha256, kind_hint,
                                  animal_id, visibility, batch_id, source)
    values (v_me, p_file_path, nullif(left(btrim(coalesce(p_file_name, '')), 200), ''), p_mime, p_size,
            lower(btrim(p_sha256)), p_kind_hint, p_animal_id, coalesce(p_visibility, 'private'), p_batch_id,
            case when p_source in ('chat', 'horse_page', 'area', 'camera', 'share_sheet', 'drop', 'import', 'other')
                 then p_source else 'other' end)
    returning id into v_id;
  end if;
  insert into horsegpt.extraction_jobs (upload_id, owner_id) values (v_id, v_me);
  perform horsegpt.records_log(v_id, null, 'created', null, p_mime, null);
  return query select v_id, false, (select u.created_at from horsegpt.uploads u where u.id = v_id);
end $$;

-- The uploads list (Reading / Needs your review / Saved / Couldn't read). (UPL-36, 33)
create or replace function horsegpt.my_uploads(p_status text default null, p_batch uuid default null)
returns table (id uuid, file_name text, mime_type text, kind text, status text, animal_id uuid, visibility text,
               report_date date, retake_tip text, fields_total int, fields_pending int, created_at timestamptz, batch_id uuid)
language sql stable security definer set search_path = '' as $$
  select u.id, u.file_name, u.mime_type, coalesce(u.kind_detected, u.kind_hint, 'unknown'), u.status, u.animal_id,
         u.visibility, u.report_date, u.retake_tip,
         (select count(*)::int from horsegpt.upload_fields f where f.upload_id = u.id and f.decision <> 'replaced'),
         (select count(*)::int from horsegpt.upload_fields f where f.upload_id = u.id and f.decision = 'pending'),
         u.created_at, u.batch_id
  from horsegpt.uploads u
  where u.owner_id = (select auth.uid()) and horsegpt.is_member()
    and (p_status is null or u.status = p_status) and (p_batch is null or u.batch_id = p_batch)
  order by u.created_at desc limit 500;
$$;

-- Confirm, fix, skip (or reset to pending) one line of the review card. (UPL-12, 13, 44)
create or replace function horsegpt.upload_field_decide(p_field uuid, p_decision text, p_value text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare f horsegpt.upload_fields%rowtype; u horsegpt.uploads%rowtype;
begin
  select * into f from horsegpt.upload_fields where id = p_field for update;
  if not found then raise exception 'HG_NOT_FOUND: that line was not found' using errcode = '22023'; end if;
  select * into u from horsegpt.uploads where id = f.upload_id;
  if u.owner_id is distinct from (select auth.uid()) or not horsegpt.is_member() then
    raise exception 'HG_NOT_OWNER: only the person who added the file reviews it' using errcode = '42501';
  end if;
  if u.status <> 'needs_review' or f.decision = 'replaced' then
    raise exception 'HG_NOT_READY: this file is not waiting for review' using errcode = '22023';
  end if;
  if p_decision not in ('confirmed', 'fixed', 'skipped', 'pending') then
    raise exception 'HG_BAD_DECISION: confirm, fix or skip' using errcode = '22023';
  end if;
  if p_decision = 'confirmed' and f.is_unknown then
    raise exception 'HG_UNKNOWN: this line could not be read; type the value or skip it' using errcode = '22023';
  end if;
  if p_decision = 'fixed' and nullif(btrim(coalesce(p_value, '')), '') is null then
    raise exception 'HG_NO_VALUE: type the right value' using errcode = '22023';
  end if;
  update horsegpt.upload_fields
     set decision = p_decision,
         fixed_value = case when p_decision = 'fixed' then left(btrim(p_value), 4000) else null end,
         decided_by = case when p_decision = 'pending' then null else (select auth.uid()) end,
         decided_at = case when p_decision = 'pending' then null else now() end
   where id = p_field;
  if p_decision = 'fixed' then
    insert into horsegpt.field_corrections (template_id, record_type, field, read_value, fixed_value, upload_id, corrected_by)
    values (u.template_id, coalesce(u.kind_detected, u.kind_hint), f.field, f.value, left(btrim(p_value), 4000), u.id, (select auth.uid()));
  end if;
  perform horsegpt.records_log(u.id, null, 'review_' || p_decision, null, f.field, null);
end $$;

-- Pick which record a line is about ("Same horse?" picker). Null target = none of these. (UPL-04, 10, 11)
create or replace function horsegpt.upload_field_match(p_field uuid, p_target_kind text, p_target_id uuid, p_confidence numeric default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare f horsegpt.upload_fields%rowtype;
begin
  select * into f from horsegpt.upload_fields where id = p_field;
  if not found or not exists (select 1 from horsegpt.uploads u where u.id = f.upload_id
                                and u.owner_id = (select auth.uid()) and u.status = 'needs_review')
     or not horsegpt.is_member() then
    raise exception 'HG_NOT_OWNER: only the person who added the file reviews it' using errcode = '42501';
  end if;
  if p_target_id is not null and p_target_kind not in ('animal', 'profile', 'person', 'event', 'run', 'membership', 'care_record', 'other') then
    raise exception 'HG_BAD_KIND: unknown record kind' using errcode = '22023';
  end if;
  if p_target_kind = 'animal' and p_target_id is not null and not exists (
      select 1 from horsegpt.animals a where a.id = p_target_id
        and (a.owner_id = (select auth.uid()) or (a.visibility = 'members' and a.hidden_at is null))) then
    raise exception 'HG_NOT_FOUND: that horse was not found' using errcode = '22023';
  end if;
  if p_target_kind = 'profile' and p_target_id is not null and not exists (
      select 1 from horsegpt.profiles p where p.id = p_target_id
        and (p.owner_id = (select auth.uid()) or (p.visibility = 'members' and p.hidden_at is null))) then
    raise exception 'HG_NOT_FOUND: that page was not found' using errcode = '22023';
  end if;
  update horsegpt.upload_fields
     set target_kind = case when p_target_id is null then null else p_target_kind end,
         target_id = p_target_id,
         match_confidence = case when p_target_id is null then null else least(greatest(coalesce(p_confidence, 1), 0), 1) end
   where id = p_field;
end $$;

-- Record that this upload created or linked a record (horse, page, event, run, care record, calendar item).
create or replace function horsegpt.upload_link_record(p_upload uuid, p_target_kind text, p_target_id uuid,
  p_action text default 'created', p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload
       and u.owner_id = (select auth.uid()) and u.status in ('needs_review', 'saved')) then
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

-- Save after the tap: confirms the rest (optional), writes facts with provenance for every confirmed line
-- that is tied to a record, makes a membership from a membership card, and marks the upload Saved. (UPL-12, 18, 27)
create or replace function horsegpt.upload_save(p_upload uuid, p_confirm_rest boolean default true)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare u horsegpt.uploads%rowtype; v_me uuid := (select auth.uid()); v_n int; v_m uuid; v_assoc text;
begin
  select * into u from horsegpt.uploads where id = p_upload for update;
  if not found or u.owner_id is distinct from v_me or not horsegpt.is_member() then
    raise exception 'HG_NOT_OWNER: only the person who added the file saves it' using errcode = '42501';
  end if;
  if u.status <> 'needs_review' then
    raise exception 'HG_NOT_READY: this file is not waiting for review' using errcode = '22023';
  end if;
  if p_confirm_rest then
    update horsegpt.upload_fields
       set decision = case when is_unknown then 'skipped' else 'confirmed' end, decided_by = v_me, decided_at = now()
     where upload_id = p_upload and decision = 'pending';
  elsif exists (select 1 from horsegpt.upload_fields where upload_id = p_upload and decision = 'pending') then
    raise exception 'HG_REVIEW_PENDING: some lines are still waiting for a yes, a fix or a skip' using errcode = '22023';
  end if;

  insert into horsegpt.facts (subject_kind, subject_id, field, value, source_kind, upload_id, field_id, page, quote,
                              confidence, read_at, report_date, created_by, confirmed_by, confirmed_at, visibility)
  select f.target_kind, f.target_id, f.field, coalesce(f.fixed_value, f.value, f.value_json::text), 'upload', u.id, f.id,
         f.page, f.quote, case when f.decision = 'fixed' then 1 else f.confidence end, f.created_at, u.report_date,
         v_me, v_me, now(), u.visibility
  from horsegpt.upload_fields f
  where f.upload_id = p_upload and f.decision in ('confirmed', 'fixed') and f.target_id is not null
    and coalesce(f.fixed_value, f.value, f.value_json::text) is not null
    and f.field !~ '(card|bank|routing|iban|account_no|account_number|acct|cvv|ssn)'
  on conflict (field_id) where field_id is not null do nothing;
  get diagnostics v_n = row_count;

  if u.kind_detected = 'membership_card' then
    select coalesce(f.fixed_value, f.value) into v_assoc from horsegpt.upload_fields f
     where f.upload_id = p_upload and f.field = 'membership.association' and f.decision in ('confirmed', 'fixed');
    if v_assoc is not null and not exists (select 1 from horsegpt.memberships m where m.upload_id = p_upload) then
      insert into horsegpt.memberships (owner_id, association, member_no, level, expires_on, upload_id)
      values (v_me, left(btrim(v_assoc), 80),
        (select left(coalesce(f.fixed_value, f.value), 40) from horsegpt.upload_fields f
          where f.upload_id = p_upload and f.field = 'membership.member_no' and f.decision in ('confirmed', 'fixed')),
        (select left(coalesce(f.fixed_value, f.value), 60) from horsegpt.upload_fields f
          where f.upload_id = p_upload and f.field = 'membership.level' and f.decision in ('confirmed', 'fixed')),
        (select case when coalesce(f.fixed_value, f.value) ~ '^\d{4}-\d{2}-\d{2}$' then coalesce(f.fixed_value, f.value)::date end
           from horsegpt.upload_fields f
          where f.upload_id = p_upload and f.field = 'membership.expires_on' and f.decision in ('confirmed', 'fixed')),
        p_upload)
      returning id into v_m;
      insert into horsegpt.upload_links (upload_id, target_kind, target_id, action)
      values (p_upload, 'membership', v_m, 'created') on conflict do nothing;
    end if;
  end if;

  update horsegpt.uploads set status = 'saved', saved_at = now() where id = p_upload;
  update horsegpt.extraction_jobs set status = 'done' where upload_id = p_upload and status = 'needs_review';
  perform horsegpt.records_log(p_upload, null, 'saved', null, v_n || ' facts', null);
  return v_n;
end $$;

-- Undo: removes the facts this upload wrote, and the horses and memberships it created that nothing else
-- uses; keeps links made later. Returns every link so the app can undo records kept in other areas. (UPL-35)
create or replace function horsegpt.upload_undo(p_upload uuid)
returns table (target_kind text, target_id uuid, action text, removed boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); l record; v_removed boolean;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload
       and u.owner_id = v_me and u.status <> 'undone') then
    raise exception 'HG_NOT_OWNER: only the person who added the file can undo it' using errcode = '42501';
  end if;
  delete from horsegpt.facts f where f.upload_id = p_upload;
  for l in select * from horsegpt.upload_links x where x.upload_id = p_upload and x.undone_at is null loop
    v_removed := false;
    if l.action = 'created' and l.target_kind = 'animal'
       and not exists (select 1 from horsegpt.upload_links o where o.target_kind = 'animal' and o.target_id = l.target_id
                         and o.upload_id <> p_upload and o.undone_at is null)
       and not exists (select 1 from horsegpt.facts f where f.subject_kind = 'animal' and f.subject_id = l.target_id)
       and not exists (select 1 from horsegpt.uploads o where o.animal_id = l.target_id and o.id <> p_upload) then
      begin
        delete from horsegpt.animals a where a.id = l.target_id and a.owner_id = v_me;
        v_removed := found;
      exception when foreign_key_violation then
        v_removed := false; -- used elsewhere: keep it
      end;
    elsif l.action = 'created' and l.target_kind = 'membership' then
      delete from horsegpt.memberships m where m.id = l.target_id and m.owner_id = v_me and m.upload_id = p_upload;
      v_removed := found;
    end if;
    update horsegpt.upload_links set undone_at = now() where id = l.id;
    target_kind := l.target_kind; target_id := l.target_id; action := l.action; removed := v_removed;
    return next;
  end loop;
  update horsegpt.uploads set status = 'undone', undone_at = now() where id = p_upload;
  update horsegpt.extraction_jobs set status = 'done' where upload_id = p_upload and status in ('queued', 'needs_review');
  perform horsegpt.records_log(p_upload, null, 'undone', null, null, null);
end $$;

-- Read again, optionally with a stronger model from the switcher. 20 a day. (UPL-14, 45)
create or replace function horsegpt.upload_reread(p_upload uuid, p_model text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_job uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload
       and u.owner_id = v_me and u.status in ('needs_review', 'needs_retake', 'failed')) then
    raise exception 'HG_NOT_READY: this file cannot be read again now' using errcode = '22023';
  end if;
  if p_model is not null and (p_model !~ '^[A-Za-z0-9._:/-]{1,80}$' or p_model ~ '\.\.') then
    raise exception 'HG_BAD_MODEL: unknown model' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.upload_log g join horsegpt.uploads u on u.id = g.upload_id
       where u.owner_id = v_me and g.step = 'reread' and g.at > now() - interval '1 day') >= 20 then
    raise exception 'HG_REREAD_LIMIT: 20 second reads a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.extraction_jobs (upload_id, owner_id, model) values (p_upload, v_me, p_model) returning id into v_job;
  update horsegpt.uploads set status = 'queued', retake_tip = null where id = p_upload;
  perform horsegpt.records_log(p_upload, v_job, 'reread', p_model, null, null);
  return v_job;
end $$;

-- Share one record with another member for a set number of days (1 to 90). Sharing again extends it.
create or replace function horsegpt.upload_share_member(p_upload uuid, p_member uuid, p_days int default 7)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload and u.owner_id = v_me) then
    raise exception 'HG_NOT_OWNER: only the person who added the file can share it' using errcode = '42501';
  end if;
  if p_member is null or p_member = v_me or not horsegpt.is_account(p_member) then
    raise exception 'HG_NOT_FOUND: that member was not found' using errcode = '22023';
  end if;
  if p_days is null or p_days not between 1 and 90 then
    raise exception 'HG_BAD_DAYS: share for 1 to 90 days' using errcode = '22023';
  end if;
  update horsegpt.upload_shares set expires_at = now() + make_interval(days => p_days), revoked_at = null
   where upload_id = p_upload and shared_with = p_member returning id into v_id;
  if v_id is null then
    insert into horsegpt.upload_shares (upload_id, owner_id, shared_with, expires_at)
    values (p_upload, v_me, p_member, now() + make_interval(days => p_days)) returning id into v_id;
  end if;
  perform horsegpt.records_log(p_upload, null, 'shared_member', null, null, null);
  return v_id;
end $$;

-- A link for someone without an account (a vet), good for 1 to 30 days. The token is shown once;
-- only its fingerprint is kept.
create or replace function horsegpt.upload_share_link(p_upload uuid, p_days int default 7, p_label text default null)
returns table (share_id uuid, token text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_token text; v_id uuid; v_exp timestamptz;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload and u.owner_id = v_me) then
    raise exception 'HG_NOT_OWNER: only the person who added the file can share it' using errcode = '42501';
  end if;
  if p_days is null or p_days not between 1 and 30 then
    raise exception 'HG_BAD_DAYS: a link lasts 1 to 30 days' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.upload_shares s where s.owner_id = v_me and s.token_hash is not null
        and s.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_SHARE_LIMIT: 50 links a day; try again tomorrow' using errcode = '54000';
  end if;
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  v_exp := now() + make_interval(days => p_days);
  insert into horsegpt.upload_shares (upload_id, owner_id, token_hash, label, expires_at)
  values (p_upload, v_me, encode(extensions.digest(v_token, 'sha256'), 'hex'),
          nullif(left(btrim(coalesce(p_label, '')), 80), ''), v_exp)
  returning id into v_id;
  perform horsegpt.records_log(p_upload, null, 'shared_link', null, null, null);
  return query select v_id, v_token, v_exp;
end $$;

create or replace function horsegpt.upload_unshare(p_share uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.upload_shares set revoked_at = now()
   where id = p_share and owner_id = (select auth.uid()) and revoked_at is null;
  if not found then raise exception 'HG_NOT_FOUND: that share was not found' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.shared_with_me()
returns table (share_id uuid, upload_id uuid, file_name text, kind text, owner_name text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, u.id, u.file_name, coalesce(u.kind_detected, u.kind_hint, 'unknown'),
         a.first_name || ' ' || left(a.last_name, 1) || '.', s.expires_at
  from horsegpt.upload_shares s
  join horsegpt.uploads u on u.id = s.upload_id
  join horsegpt.accounts a on a.user_id = u.owner_id
  where s.shared_with = (select auth.uid()) and s.revoked_at is null and s.expires_at > now()
    and u.status <> 'undone' and horsegpt.is_member() and not horsegpt.blocked_by_me(u.owner_id)
  order by s.created_at desc limit 500;
$$;

-- A member adds a fact by hand, or one the web research found (with its link). (UPL-18, 20)
create or replace function horsegpt.fact_add(p_subject_kind text, p_subject_id uuid, p_field text, p_value text,
  p_source_kind text default 'user', p_source_ref text default null, p_quote text default null, p_confidence numeric default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_source_kind not in ('user', 'web') then
    raise exception 'HG_BAD_SOURCE: members add typed or web facts only' using errcode = '22023';
  end if;
  if p_subject_kind = 'animal' and not exists (select 1 from horsegpt.animals a where a.id = p_subject_id
       and (a.owner_id = (select auth.uid()) or (a.visibility = 'members' and a.hidden_at is null))) then
    raise exception 'HG_NOT_FOUND: that horse was not found' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.facts f where f.created_by = (select auth.uid())
        and f.created_at > now() - interval '1 day' and f.source_kind in ('user', 'web')) >= 500 then
    raise exception 'HG_FACT_LIMIT: 500 facts a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.facts (subject_kind, subject_id, field, value, source_kind, source_ref, quote, confidence,
                              created_by, confirmed_by, confirmed_at)
  values (p_subject_kind, p_subject_id, lower(btrim(p_field)), btrim(p_value), p_source_kind, p_source_ref,
          left(p_quote, 1000), p_confidence, (select auth.uid()), (select auth.uid()), now())
  returning id into v_id;
  return v_id;
end $$;

-- When sources disagree the member picks the right one; the others are kept as not chosen. Only the
-- horse's owner (for a horse) or the person who added the fact may pick. (UPL-21)
create or replace function horsegpt.fact_pick(p_fact uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare f horsegpt.facts%rowtype; v_me uuid := (select auth.uid());
begin
  select * into f from horsegpt.facts where id = p_fact;
  if not found or not horsegpt.is_member() or not (
       (f.subject_kind = 'animal' and exists (select 1 from horsegpt.animals a where a.id = f.subject_id and a.owner_id = v_me))
       or (f.subject_kind <> 'animal' and f.created_by = v_me)) then
    raise exception 'HG_NOT_OWNER: only the owner can pick' using errcode = '42501';
  end if;
  update horsegpt.facts set status = 'not_chosen'
   where subject_kind = f.subject_kind and subject_id = f.subject_id and field = f.field
     and id <> f.id and status in ('current', 'disputed');
  update horsegpt.facts set status = 'current', confirmed_by = v_me, confirmed_at = now() where id = f.id;
end $$;

-- The source sheet behind a fact: every visible source for one subject (and field), newest first.
-- Runs with the caller's rights, so row-level security decides what shows. (UPL-18, 21, 46)
create or replace function horsegpt.fact_sources(p_subject_kind text, p_subject_id uuid, p_field text default null)
returns table (fact_id uuid, field text, value text, status text, source_kind text, source_ref text, upload_id uuid,
               file_name text, page int, quote text, confidence numeric, read_at timestamptz, report_date date,
               confirmed_by_me boolean, confirmed_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select f.id, f.field, f.value, f.status, f.source_kind, f.source_ref, f.upload_id, u.file_name, f.page, f.quote,
         f.confidence, f.read_at, f.report_date, f.confirmed_by = (select auth.uid()), f.confirmed_at
  from horsegpt.facts f left join horsegpt.uploads u on u.id = f.upload_id
  where f.subject_kind = p_subject_kind and f.subject_id = p_subject_id and (p_field is null or f.field = p_field)
  order by f.field, f.created_at desc limit 1000;
$$;

-- Admin: reads that failed, so templates get better (no file contents, no extracted values). (UPL-43)
create or replace function horsegpt.admin_failed_uploads(p_limit int default 100)
returns table (job_id uuid, upload_id uuid, kind text, mime_type text, size_bytes bigint, template text, model text,
               attempts int, error text, finished_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see failed reads' using errcode = '42501'; end if;
  return query
    select j.id, u.id, coalesce(u.kind_detected, u.kind_hint, 'unknown'), u.mime_type, u.size_bytes, fp.name, j.model,
           j.attempts, j.error, j.finished_at
    from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id
    left join horsegpt.format_profiles fp on fp.id = u.template_id
    where j.status = 'failed'
    order by j.finished_at desc nulls last limit greatest(1, least(coalesce(p_limit, 100), 1000));
end $$;

-- ===========================================================================
-- worker functions: service_role only (the extract-upload edge function and server routes)
-- ===========================================================================
-- Take the next waiting file. Jobs stuck in "running" for 15 minutes go back in the queue (or fail).
create or replace function horsegpt.extraction_claim_next(p_worker text default null)
returns table (job_id uuid, upload_id uuid, file_path text, mime_type text, size_bytes bigint, kind_hint text,
               model text, attempt int, templates jsonb)
language plpgsql volatile security definer set search_path = '' as $$
declare v_job horsegpt.extraction_jobs%rowtype;
begin
  with stale as (
    update horsegpt.extraction_jobs j
       set status = case when j.attempts >= j.max_attempts then 'failed' else 'queued' end,
           error = 'timed out', finished_at = case when j.attempts >= j.max_attempts then now() end
     where j.status = 'running' and j.started_at < now() - interval '15 minutes'
     returning j.upload_id, j.status)
  update horsegpt.uploads u set status = case when s.status = 'failed' then 'failed' else 'queued' end
    from stale s where u.id = s.upload_id;

  select * into v_job from horsegpt.extraction_jobs j
   where j.status = 'queued' and j.run_after <= now()
   order by j.run_after, j.created_at
   for update skip locked limit 1;
  if not found then return; end if;
  update horsegpt.extraction_jobs j
     set status = 'running', attempts = j.attempts + 1, started_at = now(), worker = left(p_worker, 80)
   where j.id = v_job.id;
  update horsegpt.uploads u set status = 'reading' where u.id = v_job.upload_id;
  perform horsegpt.records_log(v_job.upload_id, v_job.id, 'claimed', v_job.model, p_worker, null);
  return query
    select v_job.id, u.id, u.file_path, u.mime_type, u.size_bytes, u.kind_hint, v_job.model, v_job.attempts + 1,
           coalesce((select jsonb_agg(jsonb_build_object('id', fp.id, 'record_type', fp.record_type, 'name', fp.name,
                       'fields', fp.fields, 'instructions', fp.instructions) order by fp.record_type, fp.name)
                     from horsegpt.format_profiles fp where fp.active), '[]'::jsonb)
    from horsegpt.uploads u where u.id = v_job.upload_id;
end $$;

-- Write what was read. p_result: {kind, kind_confidence, template_id, report_date, retake_tip, checks,
-- model, ms, fields: [{field, grp, label, value, value_json, unknown, confidence, page, box, region, quote,
-- candidates}], tags: [{target_kind: 'date'|'place', tag_date, place, label}]}
create or replace function horsegpt.extraction_complete(p_job uuid, p_result jsonb)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_job horsegpt.extraction_jobs%rowtype; v_kind text; v_n int; v_retake text; v_template uuid; v_report date;
begin
  select * into v_job from horsegpt.extraction_jobs where id = p_job for update;
  if not found or v_job.status <> 'running' then
    raise exception 'HG_JOB_NOT_RUNNING: that job is not running' using errcode = '22023';
  end if;
  v_kind := p_result ->> 'kind';
  if v_kind is null or not exists (select 1 from horsegpt.record_types t where t.code = v_kind) then v_kind := 'unknown'; end if;
  v_retake := nullif(left(btrim(coalesce(p_result ->> 'retake_tip', '')), 300), '');
  begin v_template := (p_result ->> 'template_id')::uuid; exception when others then v_template := null; end;
  if v_template is not null and not exists (select 1 from horsegpt.format_profiles fp where fp.id = v_template) then
    v_template := null;
  end if;
  if v_template is null then -- the one active template for that kind, if there is one
    select fp.id into v_template from horsegpt.format_profiles fp where fp.record_type = v_kind and fp.active
     order by fp.created_at limit 1;
  end if;
  begin v_report := (p_result ->> 'report_date')::date; exception when others then v_report := null; end;

  -- an earlier read of the same file is replaced by this one (lines already decided stay as they are)
  update horsegpt.upload_fields set decision = 'replaced'
   where upload_id = v_job.upload_id and decision = 'pending';

  insert into horsegpt.upload_fields (upload_id, job_id, seq, grp, field, label, value, value_json, is_unknown,
                                      confidence, page, box, region, quote, candidates)
  select v_job.upload_id, v_job.id, x.ord::int,
         case when x.f ->> 'grp' in ('document', 'horse', 'pedigree', 'people', 'results', 'dates', 'care', 'money',
                                    'membership', 'event', 'other') then x.f ->> 'grp' else 'other' end,
         left(regexp_replace(lower(x.f ->> 'field'), '[^a-z0-9_.\[\]-]', '_', 'g'), 120),
         left(x.f ->> 'label', 120),
         case when coalesce((x.f ->> 'unknown')::boolean, false) then null else left(x.f ->> 'value', 4000) end,
         case when jsonb_typeof(x.f -> 'value_json') in ('object', 'array') then x.f -> 'value_json' end,
         coalesce((x.f ->> 'unknown')::boolean, false) or (x.f ->> 'value' is null and x.f -> 'value_json' is null),
         case when jsonb_typeof(x.f -> 'confidence') = 'number' then least(greatest((x.f ->> 'confidence')::numeric, 0), 1) end,
         case when jsonb_typeof(x.f -> 'page') = 'number' and (x.f ->> 'page')::numeric between 1 and 10000
              then (x.f ->> 'page')::numeric::int end,
         case when jsonb_typeof(x.f -> 'box') = 'object' then x.f -> 'box' end,
         left(x.f ->> 'region', 200),
         left(x.f ->> 'quote', 1000),
         case when jsonb_typeof(x.f -> 'candidates') = 'array' then x.f -> 'candidates' else '[]'::jsonb end
  from jsonb_array_elements(case when jsonb_typeof(p_result -> 'fields') = 'array' then p_result -> 'fields' else '[]'::jsonb end)
       with ordinality as x(f, ord)
  where nullif(x.f ->> 'field', '') is not null and x.ord <= 3000;
  get diagnostics v_n = row_count;

  insert into horsegpt.upload_tags (upload_id, target_kind, tag_date, place, label, suggested_by_ai)
  select v_job.upload_id, t ->> 'target_kind',
         case when t ->> 'target_kind' = 'date' and t ->> 'tag_date' ~ '^\d{4}-\d{2}-\d{2}$' then (t ->> 'tag_date')::date end,
         left(t ->> 'place', 120), left(t ->> 'label', 120), true
  from jsonb_array_elements(case when jsonb_typeof(p_result -> 'tags') = 'array' then p_result -> 'tags' else '[]'::jsonb end) t
  where (t ->> 'target_kind' = 'date' and t ->> 'tag_date' ~ '^\d{4}-\d{2}-\d{2}$')
     or (t ->> 'target_kind' = 'place' and nullif(t ->> 'place', '') is not null);

  update horsegpt.uploads
     set kind_detected = v_kind,
         kind_confidence = case when jsonb_typeof(p_result -> 'kind_confidence') = 'number'
                                then least(greatest((p_result ->> 'kind_confidence')::numeric, 0), 1) end,
         template_id = v_template, report_date = v_report, retake_tip = v_retake,
         checks = case when jsonb_typeof(p_result -> 'checks') = 'object' then p_result -> 'checks' else '{}'::jsonb end,
         status = case when v_retake is not null then 'needs_retake' else 'needs_review' end
   where id = v_job.upload_id;
  update horsegpt.extraction_jobs
     set status = case when v_n > 0 then 'needs_review' else 'done' end, finished_at = now(), error = null,
         model = coalesce(left(p_result ->> 'model', 80), model)
   where id = p_job;
  perform horsegpt.records_log(v_job.upload_id, p_job, 'extracted', p_result ->> 'model',
                               v_kind || ': ' || v_n || ' fields' || case when v_retake is not null then ', retake' else '' end,
                               case when jsonb_typeof(p_result -> 'ms') = 'number' then (p_result ->> 'ms')::numeric::int end);
  return v_n;
end $$;

-- A read failed. Retries (1, 4, 9 minutes later) until max_attempts, then "Couldn't read".
create or replace function horsegpt.extraction_fail(p_job uuid, p_error text, p_retry boolean default true)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_job horsegpt.extraction_jobs%rowtype; v_status text;
begin
  select * into v_job from horsegpt.extraction_jobs where id = p_job for update;
  if not found or v_job.status <> 'running' then
    raise exception 'HG_JOB_NOT_RUNNING: that job is not running' using errcode = '22023';
  end if;
  v_status := case when coalesce(p_retry, true) and v_job.attempts < v_job.max_attempts then 'queued' else 'failed' end;
  update horsegpt.extraction_jobs
     set status = v_status, error = left(p_error, 2000),
         run_after = case when v_status = 'queued' then now() + make_interval(mins => v_job.attempts * v_job.attempts) else run_after end,
         finished_at = case when v_status = 'failed' then now() end
   where id = p_job;
  update horsegpt.uploads set status = v_status where id = v_job.upload_id;
  perform horsegpt.records_log(v_job.upload_id, p_job, 'failed', v_job.model, left(p_error, 2000), null);
  return v_status;
end $$;

-- A vet link: the server (with the service key) checks the token, then hands out a short-lived signed URL.
create or replace function horsegpt.record_share_resolve(p_token text)
returns table (upload_id uuid, file_path text, mime_type text, file_name text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare s horsegpt.upload_shares%rowtype;
begin
  select * into s from horsegpt.upload_shares x
   where x.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
     and x.revoked_at is null and x.expires_at > now();
  if not found then return; end if;
  update horsegpt.upload_shares set open_count = least(open_count + 1, 1000000), last_opened_at = now() where id = s.id;
  perform horsegpt.records_log(s.upload_id, null, 'share_opened', null, null, null);
  return query select u.id, u.file_path, u.mime_type, u.file_name, s.expires_at
    from horsegpt.uploads u where u.id = s.upload_id and u.status <> 'undone';
end $$;

-- Called once a minute by pg_cron: if files are waiting, wake the extract-upload edge function. Its URL and
-- secret are read from Supabase Vault at run time (names horsegpt_extract_upload_url and
-- horsegpt_extract_upload_secret); nothing secret is written in this file.
create or replace function horsegpt.extraction_kick()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  if not exists (select 1 from horsegpt.extraction_jobs j where j.status = 'queued' and j.run_after <= now())
     and not exists (select 1 from horsegpt.extraction_jobs j where j.status = 'running' and j.started_at < now() - interval '15 minutes') then
    return 'idle';
  end if;
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return 'no_net'; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v_url using 'horsegpt_extract_upload_url';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v_secret using 'horsegpt_extract_upload_secret';
  if v_url is null or v_secret is null then return 'no_secrets'; end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3)'
    using v_url, jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
          '{"source":"cron"}'::jsonb;
  return 'kicked';
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$select cron.unschedule(jobid) from cron.job where jobname = 'horsegpt-extract-upload'$c$;
    execute $c$select cron.schedule('horsegpt-extract-upload', '* * * * *', 'select horsegpt.extraction_kick()')$c$;
  end if;
end $$;

-- ===========================================================================
-- grants (row-level security still decides rows). anon gets nothing.
-- ===========================================================================
revoke all on horsegpt.record_types, horsegpt.format_profiles, horsegpt.uploads, horsegpt.extraction_jobs,
  horsegpt.upload_fields, horsegpt.upload_links, horsegpt.upload_tags, horsegpt.upload_shares, horsegpt.facts,
  horsegpt.memberships, horsegpt.field_corrections, horsegpt.upload_log from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.record_types to authenticated;
grant select, insert, update, delete on horsegpt.format_profiles to authenticated;
grant select, delete on horsegpt.uploads to authenticated;
grant update (title, animal_id, visibility, barn_id, kind_hint) on horsegpt.uploads to authenticated;
grant select on horsegpt.extraction_jobs to authenticated;
grant select on horsegpt.upload_fields to authenticated;
grant select on horsegpt.upload_links to authenticated;
grant select, delete on horsegpt.upload_tags to authenticated;
grant insert (upload_id, target_kind, target_id, tag_date, place, label, is_main_photo, suggested_by_ai, confirmed) on horsegpt.upload_tags to authenticated;
grant update (target_id, tag_date, place, label, is_main_photo, confirmed) on horsegpt.upload_tags to authenticated;
grant select on horsegpt.upload_shares to authenticated;
grant select, delete on horsegpt.facts to authenticated;
grant update (visibility) on horsegpt.facts to authenticated;
grant select, insert, update, delete on horsegpt.memberships to authenticated;
grant select, update (status, reviewed_by, reviewed_at) on horsegpt.field_corrections to authenticated;
grant select on horsegpt.upload_log to authenticated;
grant all on horsegpt.record_types, horsegpt.format_profiles, horsegpt.uploads, horsegpt.extraction_jobs,
  horsegpt.upload_fields, horsegpt.upload_links, horsegpt.upload_tags, horsegpt.upload_shares, horsegpt.facts,
  horsegpt.memberships, horsegpt.field_corrections, horsegpt.upload_log to service_role;

revoke all on function horsegpt.luhn_ok(text), horsegpt.redact_card_numbers(text), horsegpt.records_team_can_see(uuid),
  horsegpt.can_see_upload(uuid), horsegpt.can_see_record_file(text),
  horsegpt.records_log(uuid, uuid, text, text, text, int), horsegpt.records_redact_row(), horsegpt.records_guard_upload(),
  horsegpt.records_guard_tag(), horsegpt.records_fact_disputes(),
  horsegpt.upload_find_duplicate(text), horsegpt.upload_create(text, text, bigint, text, text, text, uuid, text, uuid, text),
  horsegpt.my_uploads(text, uuid), horsegpt.upload_field_decide(uuid, text, text),
  horsegpt.upload_field_match(uuid, text, uuid, numeric), horsegpt.upload_link_record(uuid, text, uuid, text, text),
  horsegpt.upload_save(uuid, boolean), horsegpt.upload_undo(uuid), horsegpt.upload_reread(uuid, text),
  horsegpt.upload_share_member(uuid, uuid, int), horsegpt.upload_share_link(uuid, int, text),
  horsegpt.upload_unshare(uuid), horsegpt.shared_with_me(),
  horsegpt.fact_add(text, uuid, text, text, text, text, text, numeric), horsegpt.fact_pick(uuid),
  horsegpt.fact_sources(text, uuid, text), horsegpt.admin_failed_uploads(int),
  horsegpt.extraction_claim_next(text), horsegpt.extraction_complete(uuid, jsonb), horsegpt.extraction_fail(uuid, text, boolean),
  horsegpt.record_share_resolve(text), horsegpt.extraction_kick()
  from public, anon, authenticated;
-- used inside row-level security and storage policies, so the signed-in role must be able to call them
grant execute on function horsegpt.can_see_upload(uuid), horsegpt.can_see_record_file(text),
  horsegpt.records_team_can_see(uuid), horsegpt.redact_card_numbers(text), horsegpt.luhn_ok(text) to authenticated;
grant execute on function horsegpt.upload_find_duplicate(text),
  horsegpt.upload_create(text, text, bigint, text, text, text, uuid, text, uuid, text),
  horsegpt.my_uploads(text, uuid), horsegpt.upload_field_decide(uuid, text, text),
  horsegpt.upload_field_match(uuid, text, uuid, numeric), horsegpt.upload_link_record(uuid, text, uuid, text, text),
  horsegpt.upload_save(uuid, boolean), horsegpt.upload_undo(uuid), horsegpt.upload_reread(uuid, text),
  horsegpt.upload_share_member(uuid, uuid, int), horsegpt.upload_share_link(uuid, int, text),
  horsegpt.upload_unshare(uuid), horsegpt.shared_with_me(),
  horsegpt.fact_add(text, uuid, text, text, text, text, text, numeric), horsegpt.fact_pick(uuid),
  horsegpt.fact_sources(text, uuid, text), horsegpt.admin_failed_uploads(int) to authenticated;
grant execute on function horsegpt.extraction_claim_next(text), horsegpt.extraction_complete(uuid, jsonb),
  horsegpt.extraction_fail(uuid, text, boolean), horsegpt.record_share_resolve(text), horsegpt.extraction_kick(),
  horsegpt.redact_card_numbers(text), horsegpt.luhn_ok(text) to service_role;
