-- Add-only (Dec 19 2026): six raw.tdc_* tables from the TDC rodeo events sheet in Drive.
-- Made by scripts/loaders/tdc/load.py (CSV export of each tab, all columns text).
-- Undo: UNDO_20261219_raw_tdc_sheet.sql.
-- Tables as live holds them (the loader builds them from each tab's header row), so this file replays on a
-- fresh database.
create table if not exists raw.tdc_events (
  row_number integer not null primary key, event_name text, start_date text, end_date text, city text, state text,
  venue text, producer text, producer_contact text, association text, sources text, source_urls text,
  total_entries text, total_entry text, number_of_classes text, notes text, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid default gen_random_uuid());
create table if not exists raw.tdc_classes (
  row_number integer not null primary key, event_name text, start_date text, city text, state text,
  class_division text, entry_fee text, entries text, total_entry text, added_money_payout text,
  sheet_source_url text, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid default gen_random_uuid());
create table if not exists raw.tdc_producers (
  row_number integer not null primary key, producer text, event_count text, contact text, sources text,
  website text, facebook text, contact_name text, phone text, email text, contact_source_url text, confidence text,
  source_url text not null, pulled_at timestamptz not null, row_uuid uuid default gen_random_uuid());
create table if not exists raw.tdc_platforms (
  row_number integer not null primary key, platform text, url text, access text, account_needed_y_n text,
  signup_cost text, rows_collected_this_pass text, c_1password_login text, notes text, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid default gen_random_uuid());
create table if not exists raw.tdc_events_to_merge (
  row_number integer not null primary key, event_name text, start_date text, end_date text, city text, state text,
  venue text, producer text, producer_contact text, association text, sources text, source_urls text,
  total_entries text, total_entry text, number_of_classes text, notes text, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid default gen_random_uuid());
create table if not exists raw.tdc_classes_sgp_to_merge (
  row_number integer not null primary key, event_name text, start_date text, city text, state text,
  class_division text, entry_fee text, entries text, total_entry text, added_money_payout text,
  sheet_source_url text, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid default gen_random_uuid());
