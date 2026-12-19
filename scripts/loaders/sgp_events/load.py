"""Turn an SGP pull file (JSON lines) into add-only SQL for yalls-backend.

Tables: raw.sgp_events_pull (one row per event) and raw.sgp_runs_pull (one row per run, with horse
registration number and owner). Usage: python load.py pull.jsonl > load.sql. Re-runs skip loaded rows.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

CREATE = """create table if not exists raw.sgp_events_pull (
  event_id text primary key, year int, list_date text, event_name text, dates_text text, venue text,
  city_state text, class_count int, source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.sgp_runs_pull (
  event_id text not null, class_id text not null, row_no int not null, class_name text, place text, draw text,
  rider_name text, rider_site_id text, member_number text, horse_name text, horse_site_id text,
  registration_number text, owner_name text, time_raw text, result_code text, earnings numeric,
  source_url text not null, pulled_at timestamptz not null, primary key (event_id, class_id, row_no));"""
RUN_COLS = ["place", "draw", "rider_name", "rider_site_id", "member_number", "horse_name", "horse_site_id",
            "registration_number", "owner_name", "time_raw", "result_code", "earnings"]
BASE = "https://www.sgpevents.net/?page=mainres&evt="


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def batches(table, cols, rows, key):
    for i in range(0, len(rows), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i:i + 1000])
        print(f"insert into {table} ({', '.join(cols)}) values\n{values}\non conflict ({key}) do nothing;")


def main(path):
    events, runs = [], []
    for line in open(path, encoding="utf-8"):
        rec = json.loads(line)
        e, at = rec["event"], rec["pulled_at"]
        events.append([e["event_id"], e["year"], e["list_date"], e["event_name"], e["dates_text"], e["venue"],
                       e["city_state"], len(rec["classes"]), BASE + e["event_id"], at])
        for c in rec["classes"]:
            url = f"{BASE}{e['event_id']}&categ={c['class_id']}"
            for n, r in enumerate(c["rows"], start=1):
                runs.append([e["event_id"], c["class_id"], n, c["class_name"]] + [r[k] for k in RUN_COLS] + [url, at])
    print(CREATE)
    batches("raw.sgp_events_pull", ["event_id", "year", "list_date", "event_name", "dates_text", "venue",
                                    "city_state", "class_count", "source_url", "pulled_at"], events, "event_id")
    batches("raw.sgp_runs_pull", ["event_id", "class_id", "row_no", "class_name"] + RUN_COLS
            + ["source_url", "pulled_at"], runs, "event_id, class_id, row_no")


if __name__ == "__main__":
    main(sys.argv[1])
