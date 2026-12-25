"""Turn a PRCA pull (JSON lines from pull.py) into add-only SQL for yalls-backend.

Tables: raw.prca_rodeos_pull (one row per rodeo: name, city, state, venue, dates, payout, website) and
raw.prca_runs_pull (one row per result line). Usage: python load.py pull.jsonl > load.sql
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit
import whole

CREATE = """create table if not exists raw.prca_rodeos_pull (
  rodeo_id int primary key, rodeo_number text, season_year int, name text, city text, state text, venue text,
  start_date date, end_date date, payout numeric, circuit_id int, website text, in_progress boolean, run_count int,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.prca_runs_pull (
  rodeo_id int not null, row_no int not null, event_code text, round_key text, go_round int, contestant_id int,
  contestant_name text, hometown text, team_id int, mark numeric, mark_type text, place numeric, payoff numeric,
  stock_name text, stock_contractor text, ride_timestamp text,
  source_url text not null, pulled_at timestamptz not null, primary key (rodeo_id, row_no));"""
RUN_COLS = ["event_code", "round_key", "go_round", "contestant_id", "contestant_name", "hometown", "team_id", "mark",
            "mark_type", "place", "payoff", "stock_name", "stock_contractor", "ride_timestamp"]
RODEO_URL = "https://d1kfpvgfupbmyo.cloudfront.net/services/pro_rodeo.ashx/rodeo?id="


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def batches(table, cols, rows, key):
    for i in range(0, len(rows), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i:i + 1000])
        print(f"insert into {table} ({', '.join(cols)}) values\n{values}\non conflict ({key}) do nothing;")


def main(path):
    rodeos, runs = [], []
    for line in open(path, encoding="utf-8"):
        rec = json.loads(line)
        r, at = rec["rodeo"], rec["pulled_at"]
        rodeos.append([r["RodeoId"], r.get("RodeoNumber"), r.get("SeasonYear"), r.get("Name"), r.get("City"),
                       r.get("StateAbbrv"), r.get("VenueName"), (r.get("StartDate") or "")[:10] or None,
                       (r.get("EndDate") or "")[:10] or None, r.get("Payout"), r.get("CircuitId"), r.get("WebsiteUrl"),
                       r.get("InProgress"), len(rec["runs"]), RODEO_URL + str(r["RodeoId"]), at])
        for n, x in enumerate(rec["runs"], start=1):
            runs.append([r["RodeoId"], n] + [x[k] for k in RUN_COLS] + [rec["source_url"], at])
    print(CREATE)
    batches("raw.prca_rodeos_pull", ["rodeo_id", "rodeo_number", "season_year", "name", "city", "state", "venue",
                                     "start_date", "end_date", "payout", "circuit_id", "website", "in_progress",
                                     "run_count", "source_url", "pulled_at"], rodeos, "rodeo_id")
    cols = ["rodeo_id", "row_no", *RUN_COLS, "source_url", "pulled_at"]
    print(*whole.insert_sql("raw.prca_runs_pull", cols, runs, ["rodeo_id"]), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
