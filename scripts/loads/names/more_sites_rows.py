"""Made-up lines as the eBarrelRacing, Better Barrel Races and Stockyard readers would leave them."""

RAW = """
create table raw.ebr_posts_pull (post_id bigint primary key, event_name text, event_date date, event_end_date date,
  source_url text, pulled_at timestamptz);
create table raw.ebr_runs_pull (post_id bigint, row_no int, class_name text, division text, place text,
  rider_name text, horse_name text, time_raw text, pay numeric, draw text, run_day text, source_url text,
  pulled_at timestamptz, primary key (post_id, row_no));
create table raw.bbr_classes_pull (class_id bigint primary key, class_name text, show_id bigint, show_name text,
  place text, start_date date, end_date date, source_url text, pulled_at timestamptz);
create table raw.bbr_runs_pull (class_id bigint, row_no int, division text, rider_name text, rider_hometown text,
  rider_member_id text, time_raw text, points numeric, pay numeric, horse_name text, horse_points numeric,
  source_url text, pulled_at timestamptz, primary key (class_id, row_no));
create table raw.stockyard_shows_pull (slug text primary key, event_name text, start_date date, end_date date,
  place text, venue text, source_url text, pulled_at timestamptz);
create table raw.stockyard_runs_pull (slug text, row_no int, class_name text, division text, place text,
  rider_name text, horse_name text, time_raw text, pay numeric, source_url text, pulled_at timestamptz,
  primary key (slug, row_no));
"""
SLOW = "Penalties, No Times & 3+ Second"
TWINS = [(f"Mock Twin{n}", f"Mock Mare{n}", f"17.{n}00") for n in range(1, 7)]
PAIRS = [(f"Mock Pair{n}", f"Mock Colt{n}", f"18.{n}00") for n in range(1, 7)]
CHANCE = [*TWINS[:2], *((f"Mock Alone{n}", f"Mock Gelding{n}", f"19.{n}00") for n in range(1, 5))]


def named(word, many):
    return [(f"Mock {word}{n}", f"Mock {word} Mare{n}", f"{16 + n / 100:.3f}") for n in range(1, many + 1)]


LONG, CHAIN, LOOSE, OLD = named("Long", 12), named("Chain", 15), named("Loose", 6), named("Old", 12)
ROWS = {
    # post, title, first day; 10 is held, 13 stands on another page, 14 is bbr-73, 15 shares two runs by chance
    "posts": [
        (10, "Mock Held Results", "2026-11-11"),
        (11, "Mock Holiday Results", "2026-12-02"),
        (12, "Mock Series Race 4 Results", None),
        (13, "Mock Twin Results", "2026-12-05"),
        (14, "Mock Pair Results", "2026-12-08"),
        (15, "Mock Chance Results", "2026-12-06"),
        (16, "Mock Chain Results", "2026-12-10"),
        (17, "Mock Loose Results", "2026-12-12"),
        (18, "Mock Old Results", None),
        (19, "Mock Fresh Results", None),
    ],
    # post, class, division, place, rider, horse, time, pay, draw
    "eruns": [
        (10, "OPEN", "1D", "1", "Mock Steady", "Mock Ready", "15.5", 100, "1"),
        (10, "OPEN", "1D", "2", "Mock Corrected", "Mock Error", "15.6", 80, "2"),
        (11, "OPEN", "1D", "1", "Mock Speedy", "Mock Zip", "15.094", 520, "58"),
        (11, "OPEN", "NT", "0", "Mock Knocker", "Mock Tip", "916.209", 0, "59"),
        (12, "OPEN", "1D", "1", "Mock Undated", "Mock When", "16.2", 0, None),
        *((13, "OPEN", "1D", None, *run, 0, None) for run in TWINS),
        *((14, "OPEN", "1D", None, *run, 0, None) for run in PAIRS),
        *((15, "OPEN", "1D", None, *run, 0, None) for run in CHANCE),
        *((16, "OPEN", "1D", None, *run, 0, None) for run in CHAIN),
        *((17, "OPEN", "1D", None, *run, 0, None) for run in LOOSE),
        *((18, "OPEN", "1D", None, *run, 0, None) for run in OLD),
        (19, "OPEN", "1D", None, "Mock Fresh", "Mock Dew", "16.9", 0, None),
    ],
    # class, name, show, show name, town, first day
    "classes": [
        (701, "Open 4D Results", 70, "Mock Fall Series", "Mockray, KY", "2026-12-01"),
        (711, "Saturday Open 4D Results", 71, "Mock Bash", "Mockford, IL", "2026-10-30"),
        (712, "Sunday Open 4D Results", 71, "Mock Bash", "Mockford, IL", "2026-10-30"),
        (731, "Open 4D Results", 73, "Mock Pair", "Mockton, TX", "2026-12-08"),
        (741, "Futurity 1st Go Results", 74, "Mock Futurity", "Mockray, KY", "2026-12-08"),
        (751, "Open 4D Results", 75, "Mock Long", "Mockray, KY", "2026-12-14"),
        (761, "Open 4D Results", 76, "Mock Chain", "Mockray, KY", "2026-12-10"),
    ],
    # class, division, rider, number, time, points, pay
    "bruns": [
        (701, "1-D", "Mock Point", "101", "13.894", 20, 505),
        (701, SLOW, "Mock Slowly", "102", "99.999", 0, None),
        (711, "1-D", "Mock Holder", "103", "15.269", 15, None),
        (711, "2-D", "Mock Latecomer", "104", "15.900", 10, None),
        (712, "1-D", "Mock Addition", "105", "15.400", 12, None),
        *((731, "1-D", rider, None, time, 1, None) for rider, _, time in PAIRS),
        *((741, "1-D", rider, None, time, 1, 50) for rider, _, time in PAIRS[:5]),
        *((751, "1-D", rider, None, time, 1, None) for rider, _, time in LONG),
        *((761, "1-D", rider, None, time, 1, None) for rider, _, time in CHAIN[:5]),
    ],
    # name in the address, name, first day, town, arena
    "yards": [
        ("mock-bash", "Mock Yard Bash", "2026-12-05", "Mocktown, North Carolina", "Mock Farm"),
        ("mock-held", "Mock Yard Held", "2026-09-26", "Mocktown, NC", "Mock Farm"),
        ("mock-chain", "Mock Yard Chain", "2026-12-10", "Mocktown, NC", "Mock Farm"),
    ],
    # show, class, division, place, rider, horse, time, pay
    "yruns": [
        ("mock-bash", "Open", "1D", "1", "Mock Yarder", "Mock Barn", "15.211", 157),
        ("mock-bash", "Open", "No Times", "NT", "Mock Tipper", "Mock Tap", "15.900", None),
        ("mock-bash", "Open", "No Times", "NT", "Mock Dash", "Mock Dot", "-", None),
        ("mock-bash", "Open", "Scratched", "SCR", "Mock Out", "Mock Lame", None, None),
        ("mock-bash", "Helmet side pot", "1D", "1", "Mock Yarder", "Mock Barn", "15.211", 20),
        ("mock-held", "Open", "1D", "1", "Mock Yardheld", "Mock Kept", "16.100", 40),
        ("mock-held", "Open", "No Times", "NT", "Mock Yardlate", "Mock Missed", "-", None),
        *(("mock-chain", "Open", "1D", None, *run, None) for run in CHAIN[5:]),
    ],
    "twins": [(rider, horse, time) for rider, horse, time in TWINS],
    # site, show number, name, day, rider, horse, time: a short list, five lone lines, five of another year
    "others": [
        *(("WPRA", "wpra-prorodeo-9", "Mock Short", "2026-12-13", *run) for run in LONG[:3]),
        *(("wpra.com", None, f"Mock Rodeo {n}", "2026-12-11", *run) for n, run in enumerate(LOOSE[:5])),
        *(("SaddleBook", "sb-2", "Mock Older", "2024-05-05", *run) for run in [*OLD[:5], *named("Else", 9)]),
    ],
}
# one show on SGP, Better Barrel Races or a page we hold, for the tests that bring it on a night of their own
SGP_SHOW = """
insert into raw.sgp_events_pull select '77', 'Mock Both', '12/05/2026', 'Mock Pen', 'Mockton, TX';
insert into raw.sgp_runs_pull (event_id, class_id, row_no, class_name, place, rider_name, horse_name, time_raw,
    earnings, source_url, pulled_at)
  select '77', '7', n, 'Open 4D', n::text, x->>0, x->>1, x->>2, (x->>3)::numeric, 'https://sgp.example/?page=mainres&evt=77&categ=7',
    '2026-12-19' from json_array_elements(:'runs'::json) with ordinality a(x, n);
"""
BBR_CLASS = """
insert into raw.bbr_classes_pull values (:class, :'name', :show, 'Mock Both', 'Mockton, TX', '2026-12-05', null,
  'bbr/' || :class, '2026-12-19');
insert into raw.bbr_runs_pull select :class, n, '1-D', x->>0, 'Mockton, MO', null, x->>2, 1, (x->>3)::numeric,
  null, null, 'bbr/' || :class, '2026-12-19' from json_array_elements(:'runs'::json) with ordinality a(x, n);
"""
HELD_SHOW = """
insert into barrel_db.results (row_uuid, source_platform, source_event_id, class_name, event_name, event_date,
    rider_name, rider_key, time_sec, time_raw, run_type)
  select gen_random_uuid(), 'SaddleBook', 'sb-78', 'Open', 'Mock Small', '2026-12-05', x->>0, lower(x->>0),
    (x->>2)::numeric, x->>2, 'run' from json_array_elements(:'runs'::json) x;
"""
LOAD = """
insert into raw.ebr_posts_pull select (x->>0)::int, x->>1, (x->>2)::date, null, 'ebr/' || (x->>0), '2026-12-20'
  from json_array_elements(:'posts'::json) x;
insert into raw.ebr_runs_pull select (x->>0)::int, n, x->>1, x->>2, x->>3, x->>4, x->>5, x->>6, (x->>7)::numeric,
  x->>8, null, 'ebr/' || (x->>0), '2026-12-20' from json_array_elements(:'eruns'::json) with ordinality a(x, n);
insert into raw.bbr_classes_pull select (x->>0)::int, x->>1, (x->>2)::int, x->>3, x->>4, (x->>5)::date, null,
  'bbr/' || (x->>0), '2026-12-20' from json_array_elements(:'classes'::json) x;
insert into raw.bbr_runs_pull select (x->>0)::int, n, x->>1, x->>2, 'Mockton, MO', x->>3, x->>4, (x->>5)::numeric,
  (x->>6)::numeric, null, null, 'bbr/' || (x->>0), '2026-12-20'
  from json_array_elements(:'bruns'::json) with ordinality a(x, n);
insert into raw.stockyard_shows_pull select x->>0, x->>1, (x->>2)::date, (x->>2)::date, x->>3, x->>4,
  'https://stockyardevents.com/events/' || (x->>0) || '?tab=results', '2026-12-20'
  from json_array_elements(:'yards'::json) x;
insert into raw.stockyard_runs_pull select x->>0, n, x->>1, x->>2, x->>3, x->>4, x->>5, x->>6, (x->>7)::numeric,
  'https://stockyardevents.com/events/' || (x->>0) || '?tab=results', '2026-12-20'
  from json_array_elements(:'yruns'::json) with ordinality a(x, n);
insert into barrel_db.results (row_uuid, source_platform, source_event_id, source_class_id, source_url, class_name,
    event_date, rider_name, rider_key, horse_name, horse_key, time_sec, time_raw, payout, run_type)
  values (gen_random_uuid(), 'eBarrelRacing', 'ebr-10', 'ebr-10-open', 'ebr/10', 'OPEN', '2026-11-11', 'Mock Steady',
      'mock steady', 'Mock Ready', 'mock ready', 15.5, '15.5', 100, 'run'),
    (gen_random_uuid(), 'BBR', 'bbr-71', 'bbr-71-711', 'bbr/711', 'Saturday Open 4D Results', '2026-10-30',
      'Mock Holder', 'mock holder', null, null, 15.269, '15.269', null, 'placing'),
    (gen_random_uuid(), 'Stockyard', '2910', '2910-1', 'https://stockyardevents.com/events/mock-held?tab=results',
      'Open', null, 'Mock Yardheld', 'mock yardheld', 'Mock Kept', 'mock kept', 16.1, '16.100', 40, 'placing');
insert into barrel_db.results (row_uuid, source_platform, source_event_id, source_class_id, class_name, event_date,
    rider_name, rider_key, horse_name, horse_key, time_sec, time_raw, run_type)
  select gen_random_uuid(), 'SaddleBook', 'sb-1', 'sb-1-1', 'Open', '2026-12-04', x->>0, lower(x->>0), x->>1,
    lower(x->>1), (x->>2)::numeric, x->>2, 'run' from json_array_elements(:'twins'::json) x;
insert into barrel_db.results (row_uuid, source_platform, source_event_id, class_name, event_name, event_date,
    rider_name, rider_key, horse_name, horse_key, time_sec, time_raw, run_type)
  select gen_random_uuid(), x->>0, x->>1, 'Open', x->>2, x->>3, x->>4, lower(x->>4), x->>5, lower(x->>5),
    (x->>6)::numeric, x->>6, 'run' from json_array_elements(:'others'::json) x;
update raw.ebr_runs_pull set pulled_at = now() where post_id = 19;
"""
