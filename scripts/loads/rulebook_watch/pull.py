"""Check every rule page that is due and write the results to one JSON file.

Usage: python pull.py out.json   (the due list comes from rulebook.watch_due on yalls-backend)
"""

import datetime
import json
import sys

import page
import pipeline_path

db = pipeline_path.pipeline_module("db")

DUE = "select url from rulebook.watch_due;"


def main(out_path):
    rows = []
    for url in db.run(DUE):
        status, digest, size, excerpt = page.fetch(url)
        checked_at = datetime.datetime.now(datetime.UTC).isoformat()
        rows.append(
            {
                "url": url,
                "checked_at": checked_at,
                "http_status": status,
                "content_hash": digest,
                "text_bytes": size,
                "excerpt": excerpt,
            }
        )
        print(status, url)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump({"rows": rows}, fh)


if __name__ == "__main__":
    main(sys.argv[1])
