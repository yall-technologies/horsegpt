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


def finished():
    """Shows whose finished results we already hold: {event_id: the day they were read}."""
    held = db.run("select event_id || ' ' || (pulled_at at time zone 'utc')::date from raw.sgp_events_pull;")
    return {event_id: datetime.date.fromisoformat(day) for event_id, day in (line.split() for line in held)}


def wanted(event, done, held):
    """True for a show that is over and that we don't hold as it stood once it was over."""
    over_on = settled.over_on(event["list_date"])
    if event["event_id"] in done or not settled.is_over(event["list_date"]):
        return False
    read_on = held.get(event["event_id"])
    return read_on is None or (over_on is not None and read_on < over_on)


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
