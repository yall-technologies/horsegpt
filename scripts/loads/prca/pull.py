"""Pull PRCA results for rodeos not yet held, to a JSON-lines file (one line per rodeo; resumes where it stopped).

Usage: python pull.py out.jsonl SINCE_DATE [known_ids.txt]
known_ids.txt lists rodeo ids already loaded (one per line); those are skipped.
"""
import datetime
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import settled


def main(out_path, since, known_path=None):
    known = set(open(known_path).read().split()) if known_path else set()
    if os.path.exists(out_path):
        with open(out_path, encoding="utf-8") as fh:
            known |= {str(json.loads(line)["rodeo"]["RodeoId"]) for line in fh if line.strip()}
    with open(out_path, "a", encoding="utf-8") as out:
        for rodeo in client.results_list(since):
            end = (rodeo.get("EndDate") or "")[:10]  # 2026-12-31 reads as 12/31/2026 below
            over = settled.is_over("/".join([*end.split("-")[1:], end[:4]]))
            if str(rodeo["RodeoId"]) in known or rodeo.get("InProgress") or not over:
                continue
            pulled_at = datetime.datetime.now(datetime.UTC).isoformat()
            try:
                rows, url = client.runs(rodeo["RodeoId"])
            except Exception as err:  # keep going; the rodeo is retried on the next run
                print(f"skip {rodeo['RodeoId']}: {err}", file=sys.stderr, flush=True)
                if str(err).startswith("BLOCKED:"):
                    break
                continue
            out.write(json.dumps({"pulled_at": pulled_at, "source_url": url, "rodeo": rodeo, "runs": rows}) + "\n")
            out.flush()
            print(rodeo["RodeoId"], rodeo.get("StartDate", "")[:10], len(rows), flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
