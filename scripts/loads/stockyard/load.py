"""Turn a Stockyard Events pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.stockyard_shows_pull (one row per show) and raw.stockyard_runs_pull (class or side pot, division, place,
rider, horse, time, money). A side pot repeats runs of the class it belongs to; its name ends in 'side pot'. `slug` is
the show's name in our older rows' source_url. Usage: python load.py pull.jsonl
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import money
import sqllit
import whole

CREATE = """create table if not exists raw.stockyard_shows_pull (
  slug text primary key, event_name text, start_date date, end_date date, place text, venue text, row_count int,
  source_url text not null, pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.stockyard_runs_pull (
  slug text not null, row_no int not null, class_name text, division text, place text, rider_name text,
  horse_name text, time_raw text, pay numeric, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (slug, row_no));"""
SHOW_COLS = ["slug", "event_name", "start_date", "end_date", "place", "venue", "row_count", "source_url", "pulled_at"]
RUN_COLS = ["class_name", "division", "place", "rider_name", "horse_name", "time_raw", "pay"]


def main(path):
    print(CREATE)
    with open(path, encoding="utf-8") as fh:
        for show in map(json.loads, fh):
            about = show | {"row_count": len(show["rows"])}
            print(f"insert into raw.stockyard_shows_pull ({', '.join(SHOW_COLS)}) values\n"
                  f"({', '.join(sqllit.lit(about[c]) for c in SHOW_COLS)})\non conflict do nothing;")
            rows = [[show["slug"], n, *(money.amount(r[c]) if c == "pay" else r[c] for c in RUN_COLS),
                     show["source_url"], show["pulled_at"]] for n, r in enumerate(show["rows"], start=1)]
            cols = ["slug", "row_no", *RUN_COLS, "source_url", "pulled_at"]
            print(*whole.insert_sql("raw.stockyard_runs_pull", cols, rows, ["slug"]), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
