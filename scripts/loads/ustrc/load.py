"""Turn a USTRC pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.ustrc_events_pull (one row per event) and raw.ustrc_teams_pull (one row per paid team: roping, place,
header, heeler, time, money). `is_average` marks the money for the best total, whose time is the sum of the runs.
Usage: python load.py pull.jsonl
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import sqllit
import whole

CREATE = """create table if not exists raw.ustrc_events_pull (
  event_id bigint primary key, event_name text, producer text, place text, dates text, start_date date,
  end_date date, roping_count int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.ustrc_teams_pull (
  event_id bigint not null, roping_id bigint not null, row_no int not null, roping_name text, roping_payout numeric,
  place int, header_name text, heeler_name text, time_sec numeric, pay numeric, is_average boolean,
  source_url text not null, pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (roping_id, row_no));"""
EVENT_COLS = ["event_id", "event_name", "producer", "place", "dates", "start_date", "end_date", "roping_count",
              "source_url", "pulled_at"]
TEAM = {"place": "place", "header_name": "headName", "heeler_name": "heelName", "time_sec": "time", "pay": "payAmt",
        "is_average": "isAverage"}
TEAM_COLS = ["event_id", "roping_id", "row_no", "roping_name", "roping_payout", *TEAM, "source_url", "pulled_at"]


def main(path):
    print(CREATE)
    with open(path, encoding="utf-8") as fh:
        for event in map(json.loads, fh):
            about = event | {"roping_count": len(event["ropings"]), "source_url": client.URL}
            print(f"insert into raw.ustrc_events_pull ({', '.join(EVENT_COLS)}) values\n"
                  f"({', '.join(sqllit.lit(about[c]) for c in EVENT_COLS)})\non conflict do nothing;")
            rows = [[event["event_id"], roping["roping_id"], n, roping["roping_name"], roping["payout"],
                     *(team[theirs] for theirs in TEAM.values()), client.URL, event["pulled_at"]]
                    for roping in event["ropings"] for n, team in enumerate(roping["teams"], start=1)]
            print(*whole.insert_sql("raw.ustrc_teams_pull", TEAM_COLS, rows, ["roping_id"]), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
