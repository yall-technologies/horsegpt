-- yalls-backend: structure of the two raw tables from the Nov 22 SaddleBook file (F000606) that the Dec 19 change
-- files read (load_saddlebook_nbha, event_details_pedigree). They were loaded before changes were kept in git and
-- are not in 20261216_schema_snapshot_horsegpt_data.sql (which covers other schemas). Taken from live 2026-12-19.
-- Like that snapshot, this is a RECORD so a fresh database can be rebuilt for replay (apply_order_20261219.yaml);
-- on live everything here already exists, and if not exists keeps it harmless.
create schema if not exists raw;
create table if not exists raw.saddlebook_events (
  file_id text not null, row_number bigint not null, event_id text, name text, dates text, venue text, city text,
  state text, producer text, "entry fees" text, "added money" text, divisions text, start_date text, end_date text,
  source_url text, status text, pages_complete text, n_scoreboard_pages text, n_result_rows text, n_classes text,
  source_files text, truncated_courses text, row_uuid uuid default gen_random_uuid(),
  primary key (file_id, row_number));
create table if not exists raw.saddlebook_results (
  file_id text not null, row_number bigint not null, event_id text, "class/division" text, "go/round" text,
  place text, rider text, horse text, "time" text, payout text, class_name text, division text, course_id text,
  sire text, dam text, registered text, run_type text, source_url text, row_uuid uuid default gen_random_uuid(),
  primary key (file_id, row_number));
