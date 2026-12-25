"""Pull finished Equipe meetings not yet held to a JSON-lines file, one meeting per line. Resumable.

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


UNMARKED = "select distinct meeting_id from raw.equipe_starts where section_state is null;"


def holding():
    """{show: (the day it was read, whether we hold it whole)}. One read before the class state was kept isn't whole:
    it can lack a class its office never closed."""
    held = db.held("raw.equipe_meetings", "meeting_id", "start_count")
    unmarked = {int(line) for line in db.run(UNMARKED)} if held else set()
    return {show: (day, whole and show not in unmarked) for show, (day, whole) in held.items()}


def main(out_path):
    done = pulls.held(out_path, lambda rec: rec["id"])
    held = holding()
    today, listed = datetime.datetime.now(datetime.UTC).date(), client.meetings()
    if not listed:
        raise SystemExit("the site lists no meetings: it has changed")
    with open(out_path, "a", encoding="utf-8") as out:
        for meeting in sorted(listed, key=lambda m: m["end_on"]):  # oldest first: the list drops them after six weeks
            over_on = datetime.date.fromisoformat(meeting["end_on"]) + settled.WAIT
            if meeting["id"] in done or not settled.wanted(over_on, today, *held.get(meeting["id"], db.NOT_HELD)):
                continue
            try:
                rec = client.meeting(meeting["id"])
            except Exception as err:  # keep going; the meeting is tried again on the next run
                if "BLOCKED" in str(err):
                    raise
                print(f"skip meeting {meeting['id']}: {err}", file=sys.stderr, flush=True)
                continue
            rec |= {"id": meeting["id"], "meeting": meeting,
                    "pulled_at": datetime.datetime.now(datetime.UTC).isoformat()}
            out.write(json.dumps(rec) + "\n")
            out.flush()
            print(meeting["id"], meeting["end_on"], len(rec["sections"]), len(rec["horses"]), flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
