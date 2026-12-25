"""Pull finished USTRC events not yet held to a JSON-lines file, one event per line. Resumable.

Usage: python pull.py out.jsonl
"""
import datetime
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import db
import pulls
import settled


def main(out_path):
    done = pulls.held(out_path, lambda rec: rec["event_id"])
    done |= set(db.held("raw.ustrc_events_pull", "event_id", "roping_count"))
    today, events = datetime.datetime.now(datetime.UTC).date(), client.events()
    if not events:
        raise SystemExit("the results page lists no events: it has changed")
    with open(out_path, "a", encoding="utf-8") as out:
        for event in events:
            over_on = event["end_date"] and event["end_date"] + settled.WAIT
            if event["event_id"] in done or not settled.wanted(over_on, today):
                continue
            try:
                event["ropings"] = client.ropings(event["event_id"])
            except Exception as err:  # keep going; the event is tried again on the next run
                if "BLOCKED" in str(err):
                    raise
                print(f"skip event {event['event_id']}: {err}", file=sys.stderr, flush=True)
                continue
            teams = sum(len(roping["teams"]) for roping in event["ropings"])
            if not teams:  # its producer hasn't sent the results in yet
                continue
            event["pulled_at"] = datetime.datetime.now(datetime.UTC).isoformat()
            out.write(json.dumps(event, default=str) + "\n")
            out.flush()
            print(event["event_id"], event["event_name"], len(event["ropings"]), teams, flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
