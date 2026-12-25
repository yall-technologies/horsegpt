"""Turn an SGP pull file (JSON lines) into add-only SQL for yalls-backend.

Tables: raw.sgp_events_pull (one row per event) and raw.sgp_runs_pull (one row per run, with horse
registration number and owner). Usage: python load.py pull.jsonl > load.sql. Classes already held
complete are left whole; rows read before their show was over are replaced with the finished ones.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import settled
import sqllit
import whole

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
RUN_ROW = ["event_id", "class_id", "row_no", "class_name", *RUN_COLS, "source_url", "pulled_at"]
BASE = "https://www.sgpevents.net/?page=mainres&evt="


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def add_event(event, over_on):
    """One row for the show; a row read before the show was over, or with fewer classes, takes the new values."""
    values = ", ".join(lit(v) for v in event)
    fresh = ", ".join(f"{c} = excluded.{c}" for c in EVENT_COLS[1:])
    early = f"raw.sgp_events_pull.pulled_at < {lit(over_on.isoformat())} or " if over_on else ""
    fewer = "raw.sgp_events_pull.class_count < excluded.class_count"
    print(f"insert into raw.sgp_events_pull ({', '.join(EVENT_COLS)}) values\n({values})\n"
          f"on conflict (event_id) do update set {fresh} where {early}{fewer};")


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
        print(*whole.insert_sql("raw.sgp_runs_pull", RUN_ROW, runs, ["event_id", "class_id"], over_on), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
