"""Pull finished PBR events of the newest seasons to a JSON-lines file, one event per line. Resumable.

Usage: python pull.py out.jsonl [season ...]   (default: the two newest seasons and the newest team season)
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


def newest(seasons):
    """The site lists seasons as '2027' and, for teams, 'TC27', newest first in each kind."""
    return [s for s in seasons if s.isdigit()][:2] + [s for s in seasons if s.startswith("TC")][:2]


def listed(seasons):
    """Every event of the seasons, once, with its season and tour."""
    seen = set()
    for season in seasons:
        for tour, tour_name in client.tours(season):
            for event in client.events(season, tour):
                if event["ems_id"] not in seen:
                    seen.add(event["ems_id"])
                    yield {**event, "season": season, "tour": tour, "tour_name": tour_name}


def main(out_path, *only):
    done, today = pulls.held(out_path, lambda rec: rec["ems_id"]), datetime.datetime.now(datetime.UTC).date()
    held = db.held("raw.pbr_events", "ems_id", "row_count")
    events = list(listed(only or newest(client.seasons())))
    if not events:  # a run with nothing new is normal, seasons without an event are not
        raise SystemExit("the results page names no events: the page has changed")
    with open(out_path, "a", encoding="utf-8") as out:
        for event in events:
            over_on = client.over_on(event["label"], event["season"], today)
            if event["ems_id"] in done or not settled.wanted(over_on, today, *held.get(event["ems_id"], db.NOT_HELD)):
                continue
            try:
                rec = client.results(event["ems_id"]) | event
            except Exception as err:  # keep going; the event is tried again on the next run
                if "BLOCKED" in str(err):
                    raise
                print(f"skip event {event['ems_id']}: {err}", file=sys.stderr, flush=True)
                continue
            rec["pulled_at"] = datetime.datetime.now(datetime.UTC).isoformat()
            rec["over_on"] = over_on and over_on.isoformat()
            out.write(json.dumps(rec) + "\n")
            out.flush()
            size = sum(len(table["rows"]) for table in rec["tables"])
            print(event["season"], event["ems_id"], event["label"], size, flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
