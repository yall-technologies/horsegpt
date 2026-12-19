"""Pull France Galop races for a day page (default 'hier' = yesterday) into JSON lines, one race per line.
Resumable. Usage: python pull.py out.jsonl [hier|aujourdhui]
"""
import datetime
import json
import os
import sys

import client


def main(out_path, day_page="hier"):
    done = set()
    if os.path.exists(out_path):
        done = {json.loads(line)["race_url"] for line in open(out_path, encoding="utf-8")}
    with open(out_path, "a", encoding="utf-8") as out:
        for mpath in client.meetings(day_page):
            try:
                meet = client.races(mpath)
            except Exception as err:  # noqa: BLE001
                print(f"skip meeting {mpath}: {err}")
                if "BLOCKED" in str(err):
                    raise
                continue
            for rpath in meet["races"]:
                if client.SITE + rpath in done:
                    continue
                try:
                    rec = client.race(rpath)
                except Exception as err:  # noqa: BLE001
                    print(f"skip race {rpath}: {err}")
                    if "BLOCKED" in str(err):
                        raise
                    continue
                rec.update(meeting_url=meet["meeting_url"], venue=meet["venue"], race_date=mpath.split("/")[4],
                           pulled_at=datetime.datetime.now(datetime.UTC).isoformat())
                out.write(json.dumps(rec) + "\n")
                out.flush()


if __name__ == "__main__":
    main(*sys.argv[1:])
