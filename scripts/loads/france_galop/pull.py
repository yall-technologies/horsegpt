"""Pull France Galop races for a day page (default 'hier' = yesterday) into JSON lines, one race per line.
Resumable. Usage: python pull.py out.jsonl [hier|aujourdhui]
"""
import datetime
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import pulls


def main(out_path, day_page="hier"):
    done = pulls.held(out_path, lambda rec: rec["race_url"])
    with open(out_path, "a", encoding="utf-8") as out:
        for mpath in client.meetings(day_page):
            try:
                meet = client.races(mpath)
            except Exception as err:
                print(f"skip meeting {mpath}: {err}", file=sys.stderr, flush=True)
                if "BLOCKED" in str(err):
                    raise
                continue
            for rpath in meet["races"]:
                if client.SITE + rpath in done:
                    continue
                try:
                    rec = client.race(rpath)
                except Exception as err:
                    print(f"skip race {rpath}: {err}", file=sys.stderr, flush=True)
                    if "BLOCKED" in str(err):
                        raise
                    continue
                rec.update(meeting_url=meet["meeting_url"], venue=meet["venue"], race_date=mpath.split("/")[4],
                           pulled_at=datetime.datetime.now(datetime.UTC).isoformat())
                out.write(json.dumps(rec) + "\n")
                out.flush()
                print(rpath, flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
