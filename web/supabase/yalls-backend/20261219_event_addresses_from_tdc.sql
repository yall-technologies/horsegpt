-- Add-only (Dec 19 2026): barrel_db.event_addresses, filled from Kinnon's TDC sheet (raw.tdc_events).
-- One row per SaddleBook event linked in the sheet's Source URLs, keyed like barrel_db.results ('sb-' || event id).
-- The sheet has venue, city, state, producer and producer contact; it has no street address column (left null).
-- Undo: UNDO_20261219_event_addresses_from_tdc.sql.
create table barrel_db.event_addresses (
  source_event_id text not null,
  venue text,
  street_address text,
  city text,
  state text,
  producer text,
  producer_contact text,
  source text not null,
  source_url text not null,
  pulled_at timestamptz not null,
  primary key (source_event_id, source)
);

insert into barrel_db.event_addresses
  (source_event_id, venue, street_address, city, state, producer, producer_contact, source, source_url, pulled_at)
select distinct on (sb_id)
       'sb-' || sb_id, nullif(trim(t.venue), ''), null, nullif(trim(t.city), ''), nullif(trim(t.state), ''),
       nullif(trim(t.producer), ''), nullif(trim(t.producer_contact), ''),
       'tdc_sheet', t.source_url, t.pulled_at
from raw.tdc_events t
cross join lateral regexp_matches(t.source_urls, 'saddlebook\.com/events/(\d+)', 'g') m(sb)
cross join lateral (select m.sb[1] as sb_id) s
order by sb_id, (nullif(trim(t.producer), '') is null), t.row_number
on conflict do nothing;
