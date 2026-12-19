-- Add-only (Dec 19 2026): Equipe Online tables (raw.equipe_horses raw.equipe_starts raw.equipe_meetings), made by scripts/loaders/equipe/load.py.
-- Each row has source_url, pulled_at, row_uuid. Undo: UNDO_20261219_raw_equipe.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/equipe/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.equipe_meetings (
  meeting_id int primary key, name text, start_on date, end_on date, country text, discipline text,
  disciplines jsonb, statuses jsonb, organizer_id int, class_count int, start_count int, horse_count int,
  source_url text not null, pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.equipe_starts (
  start_id bigint primary key, meeting_id int not null, class_id int, class_no text, class_name text,
  discipline text, fence_height text, class_date date, class_section_id int, rider_id bigint, rider_name text,
  rider_first_name text, rider_last_name text, horse_id bigint, horse_name text, nation text, start_no text,
  rank int, placed boolean, result_preview text, results jsonb, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.equipe_horses (
  meeting_id int not null, horse_id bigint not null, name text, breed text, sire text, dam text, dam_sire text,
  color text, sex text, born_year int, owner text, category text, raw jsonb, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (meeting_id, horse_id));
