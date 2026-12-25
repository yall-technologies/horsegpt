"""Made-up lines as the site readers would leave them, for pulled_results_test.py."""

WPRA = "https://wpra.example/?month=12"
SGP = "https://sgp.example/?page=mainres&evt="
APRA = "https://apra.example/"
RAW = """
alter table raw.wpra_results add column if not exists go_name_raw text, add column if not exists rider text,
  add column if not exists time_raw text, add column if not exists payoff text;
create table raw.wpra_results_pull (row_key text primary key, rodeo_id text, rodeo text, rodeo_type text, go_name text,
  place int, rider_name text, time_or_score text, money numeric, source_url text, pulled_at timestamptz);
create table raw.sgp_events_pull (event_id text primary key, event_name text, dates_text text, venue text,
  city_state text);
create table raw.sgp_runs_pull (event_id text, class_id text, row_no int, class_name text, place text, draw text,
  rider_name text, rider_site_id text, member_number text, horse_name text, horse_site_id text,
  registration_number text, owner_name text, time_raw text, earnings numeric, source_url text, pulled_at timestamptz);
create table raw.barrelentrypro_runs (entry_id text primary key, event_id text, event_name text, venue text, city text,
  state text, event_date date, event_status text, class_id text, class_name text, draw_position int, rider_name text,
  horse_name text, rider_site_id text, horse_site_id text, final_time numeric, source_url text, pulled_at timestamptz);
create table raw.apra_results_files (media_id int primary key, posted_at timestamptz, rodeo text, date_from text,
  date_to text, source_url text);
create table raw.apra_results_rows (media_id int, row_no int, event text, round int, place int, competitor text,
  mark text, money numeric, source_url text, pulled_at timestamptz);
"""
SEEN = "2026-12-19"
FINALS, HELD = ("900", "Mockton, NV 12/03/2026 - 12/12/2026"), ("901", "Oldtown, TX 05/01/2026")
SOON = ("9902", "Laterville, TX 01/01/2099")
# rodeo, go, place, rider, time, pay, pulled
WPRA_ROWS = [
    (*FINALS, "NFR (Barrels) - Round 1", 1, "Mock Champ", "13.500", 900, SEEN),
    (*FINALS, "NFR (Barrels) - Round 2", 2, "Mock Champ", "13.700", 800, SEEN),
    (*FINALS, "Mockton, NV Guaranteed Prize Money (Barrels) - 1st Go", None, "Mock Champ", "0.000", 10000, SEEN),
    (*FINALS, "NFR (Barrels) - Round 1", 5, "Mock Moved", "13.900", 0, "2026-12-14"),
    (*FINALS, "NFR (Barrels) - Round 1", 6, "Mock Moved", "13.900", 0, SEEN),
    (*FINALS, "NFR (Barrels) - Round 1", 7, "Mock Twotimes", "14.100", 0, "2026-12-14"),
    (*FINALS, "NFR (Barrels) - Round 1", 8, "Mock Twotimes", "14.200", 0, SEEN),
    (*FINALS, "NFR (Barrels) - Round 3", 1, "Mock Words", "soon", 0, SEEN),
    (*FINALS, "Futurity (Futurity) - 1st Go", 1, 'Mock Colty "Mock Filly"', "16.000", 0, SEEN),
    (*HELD, "Futurity (Futurity) - 1st Go", 1, 'Mock Colty "Mock Filly"', "16.100", 0, SEEN),
    (*HELD, "Barrels (Barrels) - 1st Go", 1, "Mock Same", "17.000", 0, SEEN),
    (*HELD, "Barrels (Barrels) - 1st Go", 2, "Mock Fixed", "17.200", 0, SEEN),
    (*HELD, "Barrels (Barrels) - 1st Go", 3, "Mock Paid", "17.300", 45, SEEN),
    (*SOON, "Barrels (Barrels) - 1st Go", 1, "Mock Early", "17.000", 0, SEEN),
]
# show, class, line, class name, place, rider, horse, registration, time, pay
SGP_ROWS = [
    ("50", "1", 1, "Open", "1", "MOCK HELD", "MOCK OLD", "X", "15.000", 50),
    ("50", "1", 2, "Open", "2", "MOCK LATE", "MOCK ENTRY", "X", "15.300", None),
    ("50", "2", 1, "Youth", "1", "MOCK YOUNG", "MOCK PONY", "X", "16.000", None),
    ("51", "3", 1, "Open 4D", "1", "MOCK FAST", "MOCK ROCKET", "7654321", "15.500", 100),
    ("51", "3", 2, "Open 4D", "2", "MOCK SLOW", "MOCK SNAIL", "X", "1,000.000", None),
    ("51", "3", 3, "Open 4D", "3", "MOCK WAIT", "MOCK DRAW", "X", None, None),
    ("51", "3", 4, "Open 4D", "4", None, "MOCK LOOSE", "X", "15.900", None),
    ("51", "5", 1, "Open Poles", "1", "MOCK POLER", "MOCK BENDER", "X", "21.500", 70),
    ("51", "6", 1, "Exhibitions", "1", "MOCK TRYER", "MOCK TRIAL", "X", "16.500", None),
    ("52", "4", 1, "Open", "1", "MOCK RUSH", "MOCK HURRY", "X", "15.100", None),
]
SGP_SHOWS = [
    ("50", "Held Bash", "05/02/2026", "Old Pen", "Mockton, TX"),
    ("51", "New Bash", "06/06/2026 to 06/07/2026", "New Pen", "Mockville, MO"),
    ("52", "Late Bash", "12/18/2026 to 12/20/2026", "Late Pen", "Mockburg, OK"),
]
# file, day it came out, rodeo, from, to; then file, line, class, place, rider, time, pay
APRA_FILES = [
    (1, "2026-12-08", "MOCK DOWNS RODEO NSW, 2026", "28-11-2026", "29-11-2026"),
    (2, "2026-12-09", "MOCK DOWNS RODEO NSW, 2026", "28-11-2026", "29-11-2026"),
    (3, "2026-02-20", "MOCK FLAT RODEO VIC, 2026 VIC", None, None),
    (5, "2026-02-03", "MOCK FLAT RODEO VIC, 2026 VIC", "24-01", "2026"),
    (4, "2026-04-01", "MOCK CREEK RODEO QLD, 2026 QLD", None, None),
    (6, "2026-04-02", "MOCK HILL RODEO QLD, 2026 QLD", "04-04-2026", None),
]
APRA_ROWS = [
    (1, 1, "BARREL RACE", 1, "Mock Sheila", "17.5", 100),
    (2, 1, "BARREL RACE", 1, "Mock Sheila", "17.500", 110),
    (2, 2, "JUNIOR BARREL RACE", 0, "Mock Junior", "18.1", 0),
    (2, 3, "BULL RIDE", 1, "Mock Bull", "80", 500),
    (3, 1, "BARREL RACE", 1, "Mock Jillaroo", "17.9", 90),
    (4, 1, "BARREL RACE", 1, "Mock Again", "18.250", 90),
    # one of three lines is also in a held rodeo of three: chance, not the same rodeo
    (6, 1, "BARREL RACE", 1, "Mock Chance", "15.967", 90),
    (6, 2, "BARREL RACE", 2, "Mock Hilly", "16.100", 80),
    (6, 3, "BARREL RACE", 3, "Mock Hilda", "16.200", 70),
]
BEP_ROWS = [
    ("e1", "b1", "$$500 added Mock", "2026-10-01", "complete", "Mock Paper", "4", 16.25),
    ("e2", "b1", "$$500 added Mock", "2026-10-01", "complete", "Mock Paper", "Mock Real", None),
    ("e3", "b2", None, None, None, "Mock Nowhere", "Mock Lost", 16.5),
]
LOAD = """
insert into raw.wpra_results (wpra_rodeo_id, go_name_raw, rider, time_raw)
  values ('901', 'Barrels (Barrels) - 1st Go', 'Mock Same', '17.000'),
    ('901', 'Barrels (Barrels) - 1st Go', 'Mock Paid', '17.300'),
    ('901', 'Futurity (Futurity) - 1st Go', 'Mock Colty', '16.100');
insert into raw.wpra_results_pull select 'k' || o, x->>0, x->>1, 'Rodeo', x->>2, (x->>3)::int, x->>4, x->>5,
  (x->>6)::numeric, :'wpra', (x->>7)::timestamptz from json_array_elements(:'wrows'::json) with ordinality a(x, o);
insert into raw.sgp_events_pull select x->>0, x->>1, x->>2, x->>3, x->>4 from json_array_elements(:'shows'::json) x;
insert into raw.sgp_runs_pull (event_id, class_id, row_no, class_name, place, rider_name, horse_name,
    registration_number, time_raw, earnings, source_url, pulled_at)
  select x->>0, x->>1, (x->>2)::int, x->>3, x->>4, x->>5, x->>6, x->>7, x->>8, (x->>9)::numeric,
    :'sgp' || (x->>0) || '&categ=' || (x->>1), '2026-12-19' from json_array_elements(:'srows'::json) x;
insert into raw.apra_results_files select (x->>0)::int, (x->>1)::timestamptz, x->>2, x->>3, x->>4,
  :'apra' || (x->>0) from json_array_elements(:'files'::json) x;
insert into raw.apra_results_rows select (x->>0)::int, (x->>1)::int, x->>2, 1, (x->>3)::int, x->>4, x->>5,
  (x->>6)::numeric, :'apra' || (x->>0), '2026-12-19' from json_array_elements(:'arows'::json) x;
insert into raw.barrelentrypro_runs (entry_id, event_id, event_name, event_date, event_status, class_name, rider_name,
    horse_name, final_time, source_url, pulled_at)
  select x->>0, x->>1, x->>2, (x->>3)::date, x->>4, 'Open', x->>5, x->>6, (x->>7)::numeric, 'bep/' || (x->>1),
    '2026-12-19' from json_array_elements(:'brows'::json) x;
insert into barrel_db.results (source_platform, source_event_id, source_url, class_name, rider_name, rider_key,
    horse_name, horse_key, time_sec)
  values ('SGP', '7001', :'sgp' || '50&categ=1', 'Barrel Race - Open', 'MOCK HELD', 'mock held', 'MOCK OLD', 'mock old',
    15), ('APRA', 'apra_mock-creek', 'old', 'BARREL RACE', 'Mock Again', 'mock again', null, null, 18.25),
    ('APRA', 'apra_mock-far', 'old2', 'BARREL RACE', 'Mock Chance', 'mock chance', null, null, 15.967),
    ('APRA', 'apra_mock-far', 'old2', 'BARREL RACE', 'Mock Farmer', 'mock farmer', null, null, 17.1),
    ('APRA', 'apra_mock-far', 'old2', 'BARREL RACE', 'Mock Farrah', 'mock farrah', null, null, 17.2);
update barrel_db.results set time_raw = '15.000', payout = 50 where rider_key = 'mock held';
"""
