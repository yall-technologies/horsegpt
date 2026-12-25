"""Turn an SGP pull file (JSON lines) into add-only SQL for yalls-backend.

Tables: raw.sgp_events_pull (one row per event) and raw.sgp_runs_pull (one row per run, with horse
registration number and owner). Usage: python load.py pull.jsonl > load.sql. Classes already held
complete are left whole; rows read before their show was over are replaced with the finished ones.
"""
import json
import sys
from pathlib import Path
from string import Template

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import settled
import sqllit

CREATE = """create table if not exists raw.sgp_events_pull (
  event_id text primary key, year int, list_date text, event_name text, dates_text text, venue text,
  city_state text, class_count int, source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.sgp_runs_pull (
  event_id text not null, class_id text not null, row_no int not null, class_name text, place text, draw text,
  rider_name text, rider_site_id text, member_number text, horse_name text, horse_site_id text,
  registration_number text, owner_name text, time_raw text, result_code text, earnings numeric,
  source_url text not null, pulled_at timestamptz not null, primary key (event_id, class_id, row_no));"""
EVENT_COLS = ["event_id", "year", "list_date", "event_name", "dates_text", "venue", "city_state", "class_count",
              "source_url", "pulled_at"]
RUN_COLS = ["place", "draw", "rider_name", "rider_site_id", "member_number", "horse_name", "horse_site_id",
            "registration_number", "owner_name", "time_raw", "result_code", "earnings"]
RUN_KEY = ["event_id", "class_id", "row_no"]
RUN_ROW = [*RUN_KEY, "class_name", *RUN_COLS, "source_url", "pulled_at"]
CASTS = {"row_no": "int", "earnings": "numeric", "pulled_at": "timestamptz"}  # a list of only nulls reads as text
EVENTS, RUNS = "raw.sgp_events_pull", "raw.sgp_runs_pull"
ADD_RUNS = Template("""insert into $runs ($cols) select $picks from (values
$values) v($cols)
where not exists (select 1 from $runs h where h.event_id = v.event_id and h.class_id = v.class_id
  and ${complete}h.pulled_at <> $at::timestamptz)
on conflict ($key) do $clash;""")
BASE = "https://www.sgpevents.net/?page=mainres&evt="


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def clash(table, cols, key, over_on):
    """What to do with a held row: keep it, unless it was read before the show was over. Then finish it."""
    if not over_on:
        return "nothing"
    fresh = ", ".join(f"{c} = excluded.{c}" for c in cols if c not in key)
    return f"update set {fresh} where {table}.pulled_at < {lit(over_on.isoformat())}"


def add_event(event, over_on):
    """One row for the show."""
    values = ", ".join(lit(v) for v in event)
    print(f"insert into {EVENTS} ({', '.join(EVENT_COLS)}) values\n({values})\n"
          f"on conflict (event_id) do {clash(EVENTS, EVENT_COLS, ['event_id'], over_on)};")


def add_runs(runs, at, over_on):
    """Every run of a show, except in a class already held complete. The site lists riders without a time in a new
    order on each visit, so adding only the missing row numbers would double some riders and lose others."""
    complete = f"h.pulled_at >= {lit(over_on.isoformat())} and " if over_on else ""
    picks = ", ".join(f"v.{c}::{CASTS[c]}" if c in CASTS else f"v.{c}" for c in RUN_ROW)
    for i in range(0, len(runs), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in runs[i:i + 1000])
        print(ADD_RUNS.substitute(runs=RUNS, cols=", ".join(RUN_ROW), picks=picks, values=values, complete=complete,
                                  at=lit(at), key=", ".join(RUN_KEY), clash=clash(RUNS, RUN_ROW, RUN_KEY, over_on)))


def main(path):
    print(CREATE)
    for line in open(path, encoding="utf-8"):
        rec = json.loads(line)
        e, at, runs = rec["event"], rec["pulled_at"], []
        for c in rec["classes"]:
            url = f"{BASE}{e['event_id']}&categ={c['class_id']}"
            for n, r in enumerate(c["rows"], start=1):
                runs.append([e["event_id"], c["class_id"], n, c["class_name"]] + [r[k] for k in RUN_COLS] + [url, at])
        event = [e["event_id"], e["year"], e["list_date"], e["event_name"], e["dates_text"], e["venue"],
                 e["city_state"], len(rec["classes"]), BASE + e["event_id"], at]
        over_on = settled.over_on(e["list_date"])
        add_event(event, over_on)
        add_runs(runs, at, over_on)


if __name__ == "__main__":
    main(sys.argv[1])
