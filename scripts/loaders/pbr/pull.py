"""Pull PBR results, every season and tour, newest first, into JSON lines (one event per line). Resumable.
Usage: python pull.py out.jsonl [season ...]   (default: every season on the results page)
"""
import datetime
import json
import os
import sys

import client


def main(out_path, *only):
    done = set()
    if os.path.exists(out_path):
        done = {json.loads(line)["ems_id"] for line in open(out_path, encoding="utf-8")}
    with open(out_path, "a", encoding="utf-8") as out:
        for season in only or client.seasons():
            for tour, tour_name in client.tours(season):
                try:
                    evs = client.events(season, tour)
                except Exception as err:  # noqa: BLE001
                    print(f"skip events {season} {tour}: {err}")
                    continue
                for ev in evs:
                    if ev["ems_id"] in done:
                        continue
                    try:
                        rec = client.results(ev["ems_id"])
                    except Exception as err:  # noqa: BLE001
                        print(f"skip event {ev['ems_id']}: {err}")
                        if "BLOCKED" in str(err):
                            raise
                        continue
                    done.add(ev["ems_id"])
                    rec.update(ev, season=season, tour=tour, tour_name=tour_name,
                               pulled_at=datetime.datetime.now(datetime.UTC).isoformat())
                    out.write(json.dumps(rec) + "\n")
                    out.flush()


if __name__ == "__main__":
    main(*sys.argv[1:])
