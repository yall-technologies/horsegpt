"""Pull SGP results for the given years to a JSON-lines file, one line per event (resumes where it stopped).

Usage: python pull.py out.jsonl 2026 [2025 ...]
"""
import datetime
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import settled


def done_events(path):
    if not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as fh:
        return {json.loads(line)["event"]["event_id"] for line in fh if line.strip()}


def main(out_path, years):
    done = done_events(out_path)
    with open(out_path, "a", encoding="utf-8") as out:
        for year in years:
            for event in client.list_events(year):
                if event["event_id"] in done or not settled.is_over(event["list_date"]):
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
