"""Pull SGP results for the given years to a JSON-lines file, one line per event (resumes where it stopped).

Usage: python pull.py out.jsonl 2026 [2025 ...]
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


HELD = """select concat_ws(' ', e.event_id, (e.pulled_at at time zone 'utc')::date, e.class_count > 0
  and e.class_count = (select count(distinct r.class_id) from raw.sgp_runs_pull r where r.event_id = e.event_id))
from raw.sgp_events_pull e;"""


def finished():
    """Shows we already hold: {event_id: (the day they were read, whether every class they list has rows)}."""
    held = (line.split() for line in db.run(HELD))
    return {event_id: (datetime.date.fromisoformat(day), whole == "t") for event_id, day, whole in held}


def wanted(event, done, held, today=None):
    """True for a show that is over and that we don't hold with all its results."""
    if event["event_id"] in done:
        return False
    read_on, whole = held.get(event["event_id"], (None, True))
    today = today or datetime.datetime.now(datetime.UTC).date()
    return settled.wanted(settled.over_on(event["list_date"]), read_on, today, whole)


def main(out_path, years):
    done, held = pulls.held(out_path, lambda rec: rec["event"]["event_id"]), finished()
    listed = [(year, event) for year in years for event in client.list_events(year)]
    if not listed:  # a run with nothing new is normal, a results list with no shows at all is not
        raise SystemExit("the results list names no shows: the page has changed")
    with open(out_path, "a", encoding="utf-8") as out:
        for year, event in listed:
            if not wanted(event, done, held):
                continue
            pulled_at = datetime.datetime.now(datetime.UTC).isoformat()
            classes = []
            try:
                for cls in client.list_classes(event["event_id"]):
                    cls["rows"] = client.get_results(event["event_id"], cls["class_id"])
                    classes.append(cls)
            except Exception as err:  # keep going; the event is retried on the next run
                print(f"skip event {event['event_id']}: {err}", file=sys.stderr, flush=True)
                continue
            event["year"] = year
            out.write(json.dumps({"pulled_at": pulled_at, "event": event, "classes": classes}) + "\n")
            out.flush()
            print(year, event["event_id"], len(classes), sum(len(c["rows"]) for c in classes), flush=True)


if __name__ == "__main__":
    main(sys.argv[1], [int(y) for y in sys.argv[2:]])
