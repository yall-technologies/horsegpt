"""Pull every reachable BarrelEntryPro event to one JSON file (read only)."""
import datetime
import json
import sys

import client


def main(out_path):
    pulled_at = datetime.datetime.now(datetime.UTC).isoformat()
    events = []
    for event_id in client.list_event_ids():
        try:
            event = client.get_event(event_id)
            if event:
                event["details"] = client.get_event_details(event_id)
        except Exception as err:  # one bad page should not stop the rest
            print(f"skip {event_id}: {err}", file=sys.stderr)
            continue
        if event:
            events.append(event)
            print(event_id, len(event["classes"]), len(event["entries"]), len(event["runs"]))
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump({"pulled_at": pulled_at, "events": events}, fh)


if __name__ == "__main__":
    main(sys.argv[1])
