"""Pull finished Equipe meetings into a JSON-lines file, one meeting per line. Resumable: ids already in the file
are skipped. Usage: python pull.py out.jsonl [max_meetings]
"""
import datetime
import json
import os
import sys

import client


def main(out_path, limit="100000"):
    done = set()
    if os.path.exists(out_path):
        done = {json.loads(line)["id"] for line in open(out_path, encoding="utf-8")}
    today = datetime.date.today().isoformat()
    todo = [m for m in client.meetings() if m["end_on"] < today and m["id"] not in done][: int(limit)]
    with open(out_path, "a", encoding="utf-8") as out:
        for m in todo:
            try:
                rec = client.meeting(m["id"])
            except Exception as err:  # noqa: BLE001 - one bad meeting must not stop the pull
                print(f"skip meeting {m['id']}: {err}")
                if "BLOCKED" in str(err):
                    raise
                continue
            rec.update(id=m["id"], meeting=m, pulled_at=datetime.datetime.now(datetime.UTC).isoformat())
            out.write(json.dumps(rec) + "\n")
            out.flush()
    print("meetings pulled", len(todo))


if __name__ == "__main__":
    main(*sys.argv[1:])
