-- Add-only (Dec 19 2026): two new tables for the BarrelEntryPro public live-results pull.
-- Rows come from scripts/loaders/barrelentrypro (pull.py, then load.py prints the inserts).
-- Nothing existing is changed. Undo: UNDO_20261219_raw_barrelentrypro.sql.
-- Applied to yalls-backend Dec 19 2026 (tables only, 0 rows); rows wait for a bulk load route (load.py output is 324 KB).
create table raw.barrelentrypro_classes (
  event_id text not null,
  class_id text primary key,
  class_name text,
  class_type text,
  entry_fee numeric,
  added_money numeric,
  producer_retain_pct numeric,
  num_divisions int,
  places_paid int,
  place_splits jsonb,
  division_splits jsonb,
  time_splits jsonb,
  sort_order int,
  source_url text not null,
  pulled_at timestamptz not null
);

create table raw.barrelentrypro_runs (
  entry_id text primary key,
  event_id text not null,
  event_name text,
  venue text,
  city text,
  state text,
  event_date date,
  event_status text,
  class_id text,
  class_name text,
  draw_position int,
  back_number int,
  is_walk_up boolean,
  rider_name text,
  horse_name text,
  rider_site_id text,
  horse_site_id text,
  raw_time numeric,
  penalty_secs numeric,
  final_time numeric,
  source_url text not null,
  pulled_at timestamptz not null
);
