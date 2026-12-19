-- Add-only (Dec 19 2026): BarrelEntryPro event details (venue, street address, date, times, flyer, write-up)
-- from each public event page (client.get_event_details). The site shows no producer name or website.
-- Undo: UNDO_20261219_raw_barrelentrypro_events.sql.
create table raw.barrelentrypro_events (
  event_id text primary key,
  venue text,
  street_address text,
  date_text text,
  gates_open text,
  start_time text,
  about text,
  flyer_url text,
  source_url text not null,
  pulled_at timestamptz not null
);
