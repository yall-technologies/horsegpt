-- Filmed runs: one row per run on top of its training log, the measured crossings, who changed a mark, the AI's notes on a run,
-- the patterns a run can follow, which models may run, reports of a run, and clips cut from an event's own video.
-- Additive. Undo: supabase/undo/UNDO_20261225220100_horsegpt_video_tables.sql
create table if not exists horsegpt.video_patterns (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  turn_word text not null default 'Barrel' check (char_length(btrim(turn_word)) between 1 and 30),
  -- One entry per size: key, name, turns as [across, up] in feet from the middle of the timer line, and gate (feet back from the line).
  sizes jsonb not null check (jsonb_typeof(sizes) = 'array' and jsonb_array_length(sizes) between 1 and 12 and pg_column_size(sizes) <= 20000),
  sort integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists horsegpt.video_runs (
  id uuid primary key default gen_random_uuid(),
  log_id uuid not null unique references horsegpt.training_logs (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  audience text not null check (audience in ('everyone', 'followers', 'team', 'only_me')),
  audience_by uuid references auth.users (id) on delete set null,
  run_on date not null,
  arena text check (char_length(btrim(arena)) between 1 and 120),
  arena_key text generated always as (nullif(btrim(regexp_replace(lower(arena), '[^a-z0-9]+', ' ', 'g')), '')) stored,
  place text check (char_length(btrim(place)) between 1 and 120),
  event_name text check (char_length(btrim(event_name)) between 1 and 120),
  ground text check (char_length(btrim(ground)) between 1 and 40),
  pattern text not null default 'barrels' check (char_length(pattern) between 2 and 40),
  size text check (char_length(size) between 1 and 40),
  tags text[] not null default '{}' check (cardinality(tags) <= 50),
  fps numeric(7,3) check (fps > 0 and fps <= 1000),
  with_mount boolean not null default false,
  start_ms integer check (start_ms >= 0),
  finish_ms integer check (finish_ms >= 0),
  video_ms integer check (video_ms > 0 and video_ms <= 3600000),
  plus_minus_ms integer check (plus_minus_ms >= 0 and plus_minus_ms <= 60000),
  splits_ms integer[] check (cardinality(splits_ms) <= 40),
  official_ms integer check (official_ms > 0 and official_ms <= 3600000),
  official_from text check (official_from in ('saved_result', 'show_result', 'typed')),
  official_note text check (char_length(official_note) <= 200),
  official_run_id uuid references horsegpt.app_runs (id) on delete set null,
  best_ms integer generated always as (coalesce(official_ms, video_ms)) stored,
  numbers jsonb not null default '{}' check (jsonb_typeof(numbers) = 'object' and pg_column_size(numbers) <= 200000),
  angle_of uuid references horsegpt.video_runs (id) on delete set null,
  poster_path text check (char_length(poster_path) <= 300),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (finish_ms is null or start_ms is null or finish_ms > start_ms),
  check ((official_ms is null) = (official_from is null)),
  check (angle_of is null or angle_of <> id),
  check (poster_path is null or poster_path like owner_id::text || '/%')
);
create index if not exists idx_video_runs_owner on horsegpt.video_runs (owner_id, run_on desc);
create index if not exists idx_video_runs_animal on horsegpt.video_runs (animal_id, run_on desc);
create index if not exists idx_video_runs_open on horsegpt.video_runs (created_at desc) where audience = 'everyone' and hidden_at is null;
create index if not exists idx_video_runs_arena on horsegpt.video_runs (arena_key, pattern, best_ms) where audience = 'everyone' and hidden_at is null;
create index if not exists idx_video_runs_angle on horsegpt.video_runs (angle_of) where angle_of is not null;
create index if not exists idx_video_runs_official on horsegpt.video_runs (official_run_id) where official_run_id is not null;
create index if not exists idx_video_runs_audience_by on horsegpt.video_runs (audience_by) where audience_by is not null;
create index if not exists idx_video_runs_hidden_by on horsegpt.video_runs (hidden_by) where hidden_by is not null;
create index if not exists idx_training_logs_video on horsegpt.training_logs (video_path) where video_path is not null;

create table if not exists horsegpt.video_run_marks (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references horsegpt.video_runs (id) on delete cascade,
  part text not null check (part in ('nose', 'leg', 'hip')),
  spot text not null check (spot ~ '^(start|finish|b[1-9](_in|_out)?)$'),
  at_ms integer not null check (at_ms >= 0 and at_ms <= 14400000),
  plus_minus_ms integer check (plus_minus_ms >= 0 and plus_minus_ms <= 60000),
  x numeric(5,4) check (x between 0 and 1),
  y numeric(5,4) check (y between 0 and 1),
  how text not null check (how in ('found', 'hand')),
  edited_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (run_id, part, spot),
  check ((x is null) = (y is null))
);
create index if not exists idx_video_run_marks_editor on horsegpt.video_run_marks (edited_by) where edited_by is not null;

create table if not exists horsegpt.video_mark_edits (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references horsegpt.video_runs (id) on delete cascade,
  part text not null,
  spot text not null,
  old_ms integer,
  new_ms integer,
  by_user uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_video_mark_edits_run on horsegpt.video_mark_edits (run_id, created_at desc);
create index if not exists idx_video_mark_edits_by on horsegpt.video_mark_edits (by_user);

create table if not exists horsegpt.video_run_notes (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references horsegpt.video_runs (id) on delete cascade,
  asked_by uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('notes', 'frame')),
  at_ms integer check (at_ms >= 0),
  question text check (char_length(question) <= 500),
  answer jsonb not null check (jsonb_typeof(answer) = 'object' and pg_column_size(answer) <= 50000),
  model text check (char_length(model) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists idx_video_run_notes_run on horsegpt.video_run_notes (run_id, created_at desc);
create index if not exists idx_video_run_notes_asker on horsegpt.video_run_notes (asked_by, created_at desc);

create table if not exists horsegpt.video_run_reports (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references horsegpt.video_runs (id) on delete cascade,
  reporter uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other')),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'hidden', 'left_up')),
  closed_by uuid references auth.users (id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists idx_video_run_reports_once on horsegpt.video_run_reports (run_id, reporter) where status = 'open';
create index if not exists idx_video_run_reports_open on horsegpt.video_run_reports (created_at) where status = 'open';
create index if not exists idx_video_run_reports_reporter on horsegpt.video_run_reports (reporter);
create index if not exists idx_video_run_reports_closer on horsegpt.video_run_reports (closed_by) where closed_by is not null;

create table if not exists horsegpt.video_models (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,60}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  used_for text not null check (char_length(btrim(used_for)) between 1 and 300),
  licence text not null check (char_length(btrim(licence)) between 1 and 80),
  licence_url text check (licence_url ~ '^https://[^ ]+$'),
  proof text check (char_length(proof) <= 2000),
  cleared boolean not null default false,
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  check (not cleared or nullif(btrim(proof), '') is not null),
  check (not enabled or cleared)
);

create table if not exists horsegpt.video_event_sources (
  id uuid primary key default gen_random_uuid(),
  event_name text not null check (char_length(btrim(event_name)) between 1 and 160),
  event_id uuid references horsegpt.events (id) on delete set null,
  stream_url text not null check (stream_url ~ '^https://[^ ]+$' and char_length(stream_url) <= 1000),
  association text check (char_length(association) <= 80),
  filming_rule text check (char_length(filming_rule) <= 1000),
  permission_proof text check (char_length(permission_proof) <= 2000),
  claim_fee_cents integer check (claim_fee_cents between 0 and 1000000),
  ad_fee_percent integer check (ad_fee_percent between 6 and 10),
  ad_member_percent integer check (ad_member_percent between 0 and 100),
  enabled boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (not enabled or nullif(btrim(permission_proof), '') is not null)
);
create index if not exists idx_video_event_sources_event on horsegpt.video_event_sources (event_id) where event_id is not null;
create index if not exists idx_video_event_sources_by on horsegpt.video_event_sources (created_by);

create table if not exists horsegpt.video_clips (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references horsegpt.video_event_sources (id) on delete cascade,
  draw_no integer not null check (draw_no between 1 and 10000),
  horse_name text check (char_length(horse_name) <= 120),
  rider_name text check (char_length(rider_name) <= 120),
  start_s numeric(9,3) not null check (start_s >= 0),
  end_s numeric(9,3) not null,
  claimed_by uuid references auth.users (id) on delete set null,
  claim_state text not null default 'open' check (claim_state in ('open', 'waiting', 'claimed')),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source_id, draw_no),
  check (end_s > start_s),
  check ((claim_state = 'open') or claimed_at is not null)
);
create index if not exists idx_video_clips_claimer on horsegpt.video_clips (claimed_by) where claimed_by is not null;
create index if not exists idx_video_clips_animal on horsegpt.video_clips (animal_id) where animal_id is not null;

-- Replies and voice notes on a video.
alter table horsegpt.video_comments add column if not exists parent_id uuid references horsegpt.video_comments (id) on delete cascade;
alter table horsegpt.video_comments add column if not exists voice_path text;
alter table horsegpt.video_comments add column if not exists voice_ms integer;
create index if not exists idx_video_comments_parent on horsegpt.video_comments (parent_id) where parent_id is not null;
create index if not exists idx_video_comments_voice on horsegpt.video_comments (voice_path) where voice_path is not null;

insert into horsegpt.video_patterns (key, name, turn_word, sizes, sort) values
  ('barrels', 'Barrel racing (cloverleaf)', 'Barrel', '[{"key":"standard","name":"Standard (90, 105, 105, 60 feet)","turns":[[45,60],[-45,60],[0,154.87]]},{"key":"small","name":"Three quarters size (small arena)","turns":[[33.75,45],[-33.75,45],[0,116.15]]},{"key":"half","name":"Half size (practice)","turns":[[22.5,30],[-22.5,30],[0,77.43]]}]', 10),
  ('poles', 'Pole bending', 'Pole', '[{"key":"standard","name":"Standard (6 poles, 21 feet apart)","turns":[[0,21],[0,42],[0,63],[0,84],[0,105],[0,126]]}]', 20),
  ('goats', 'Goat tying', 'Goat', '[{"key":"standard","name":"Standard (100 feet)","turns":[[0,100]]}]', 30),
  ('flags', 'Flag race', 'Barrel', '[{"key":"standard","name":"Three barrels","turns":[[45,60],[-45,60],[0,154.87]]}]', 40),
  ('other', 'Another timed run', 'Turn', '[{"key":"any","name":"Any size","turns":[]}]', 90)
on conflict (key) do nothing;
insert into horsegpt.video_models (key, name, used_for, licence, licence_url, proof, cleared, enabled) values
  ('yolox_tiny', 'YOLOX-Tiny', 'Finds the horse near each barrel, on the member''s own phone.', 'Apache-2.0', 'https://github.com/Megvii-BaseDetection/YOLOX/blob/main/LICENSE', 'Apache-2.0 allows commercial use with the notice kept. File used: release 0.1.1rc0.', true, true),
  ('ultralytics_yolo', 'Ultralytics YOLO', 'A faster horse and body-point finder.', 'AGPL-3.0', 'https://www.ultralytics.com/license', null, false, false),
  ('superanimal_quadruped', 'SuperAnimal Quadruped', 'The horse''s body points for gait and stick figures.', 'Not settled', 'https://huggingface.co/mwmathis/DeepLabCutModelZoo-SuperAnimal-Quadruped', null, false, false)
on conflict (key) do nothing;

-- Patterns: everyone signed in reads the ones in use. Models: read through a function. Clips and sources: read through functions.
alter table horsegpt.video_patterns enable row level security;
alter table horsegpt.video_patterns force row level security;
alter table horsegpt.video_runs enable row level security;
alter table horsegpt.video_runs force row level security;
alter table horsegpt.video_run_marks enable row level security;
alter table horsegpt.video_run_marks force row level security;
alter table horsegpt.video_mark_edits enable row level security;
alter table horsegpt.video_mark_edits force row level security;
alter table horsegpt.video_run_notes enable row level security;
alter table horsegpt.video_run_notes force row level security;
alter table horsegpt.video_run_reports enable row level security;
alter table horsegpt.video_run_reports force row level security;
alter table horsegpt.video_models enable row level security;
alter table horsegpt.video_models force row level security;
alter table horsegpt.video_event_sources enable row level security;
alter table horsegpt.video_event_sources force row level security;
alter table horsegpt.video_clips enable row level security;
alter table horsegpt.video_clips force row level security;
revoke all on horsegpt.video_patterns, horsegpt.video_runs, horsegpt.video_run_marks, horsegpt.video_mark_edits, horsegpt.video_run_notes,
  horsegpt.video_run_reports, horsegpt.video_models, horsegpt.video_event_sources, horsegpt.video_clips from public, anon, authenticated;

create policy video_patterns_read on horsegpt.video_patterns for select to authenticated using (active and (select auth.uid()) is not null and horsegpt.is_member());
create policy video_runs_mine on horsegpt.video_runs for select to authenticated using (owner_id = (select auth.uid()));
grant select on horsegpt.video_patterns, horsegpt.video_runs to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('video_patterns', 'id', '{id}', 'document_artifact', 'video_pattern', null, 'name', null, 'belongs_to', false, false, 'The patterns a filmed run can follow'),
  ('video_runs', 'id', '{id}', 'entry_run_result', 'video_run', null, null, 'owner_id', 'logged_by', true, false, 'Runs timed from their own video'),
  ('video_run_marks', 'id', '{id}', 'entry_run_result', 'video_run_mark', null, null, null, 'belongs_to', true, true, 'Crossings measured on a filmed run'),
  ('video_mark_edits', 'id', '{id}', 'document_artifact', 'video_mark_edit', null, null, null, 'belongs_to', true, true, 'Who moved a crossing on a filmed run'),
  ('video_run_notes', 'id', '{id}', 'document_artifact', 'video_run_note', null, null, 'asked_by', 'belongs_to', true, true, 'What the AI said about a filmed run'),
  ('video_run_reports', 'id', '{id}', 'document_artifact', 'video_run_report', null, null, 'reporter', 'created_by', true, true, 'Reports of a filmed run'),
  ('video_models', 'id', '{id}', 'document_artifact', 'video_model', null, 'name', null, 'belongs_to', true, false, 'Video models and their licences'),
  ('video_event_sources', 'id', '{id}', 'post_media_content', 'event_video', null, 'event_name', 'created_by', 'created_by', true, false, 'An event''s own video that runs can be cut from'),
  ('video_clips', 'id', '{id}', 'post_media_content', 'event_clip', null, null, 'claimed_by', 'belongs_to', true, true, 'One run cut from an event''s video')
on conflict (home_table) do nothing;
create trigger video_patterns_node after insert or delete or update on horsegpt.video_patterns for each row execute function core.sync_node_trigger();
create trigger video_runs_node after insert or delete or update of owner_id, animal_id, log_id on horsegpt.video_runs for each row execute function core.sync_node_trigger();
create trigger video_run_marks_node after delete on horsegpt.video_run_marks for each row execute function core.sync_node_trigger();
create trigger video_mark_edits_node after delete on horsegpt.video_mark_edits for each row execute function core.sync_node_trigger();
create trigger video_run_notes_node after delete on horsegpt.video_run_notes for each row execute function core.sync_node_trigger();
create trigger video_run_reports_node after delete on horsegpt.video_run_reports for each row execute function core.sync_node_trigger();
create trigger video_models_node after insert or delete or update on horsegpt.video_models for each row execute function core.sync_node_trigger();
create trigger video_event_sources_node after insert or delete or update on horsegpt.video_event_sources for each row execute function core.sync_node_trigger();
create trigger video_clips_node after delete on horsegpt.video_clips for each row execute function core.sync_node_trigger();
create trigger video_runs_touch before update on horsegpt.video_runs for each row execute function horsegpt.touch_updated_at();
