"""Pull Better Barrel Races classes not yet held to a JSON-lines file, one class per line. Resumable.

Usage: python pull.py out.jsonl SINCE_DATE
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


def is_over(show, today):
    """Two days after its last day; a show whose days can't be read waits, and is named."""
    last = show["end_date"] or show["start_date"]
    if last is None:
        print(f"skip show {show['show_id']}: can't read its days {show['dates']!r}", file=sys.stderr, flush=True)
        return False
    return last + settled.WAIT <= today


def main(out_path, since):
    done = pulls.held(out_path, lambda rec: rec["class_id"]) | set(db.held("raw.bbr_classes_pull", "class_id"))
    today = datetime.datetime.now(datetime.UTC).date()
    shows = client.list_shows(since, today)
    if not shows:  # a run with nothing new is normal, months without a single show are not
        raise SystemExit("the show list names no shows: the page has changed")
    with open(out_path, "a", encoding="utf-8") as out:
        for show in shows:
            if not is_over(show, today):
                continue
            try:
                for class_id, class_name in client.list_classes(show["show_id"]):
                    if class_id in done:
                        continue
                    rows = client.class_rows(class_id)
                    pulled_at = datetime.datetime.now(datetime.UTC).isoformat()
                    out.write(json.dumps({"class_id": class_id, "class_name": class_name, "show": show, "rows": rows,
                                          "pulled_at": pulled_at}, default=str) + "\n")
                    out.flush()
                    print(show["show_id"], class_id, len(rows), flush=True)
            except Exception as err:  # keep going; the show is tried again on the next run
                if "BLOCKED" in str(err):
                    raise
                print(f"skip show {show['show_id']}: {err}", file=sys.stderr, flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
