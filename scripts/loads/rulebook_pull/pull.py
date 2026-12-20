"""Read each association rulebook page and write a pull file of typed rule lines.

Usage: python pull.py out.json
The catalog is catalog.yaml beside this file. Page text is hashed the same way as the weekly watcher.
"""

import json
import os
import sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
WATCH = os.path.join(os.path.dirname(HERE), "rulebook_watch")
if WATCH not in sys.path:
    sys.path.insert(0, WATCH)


def lines_for(book, excerpt):
    rows = []
    for kind, key in (("sanction", "sanction"), ("circuit", "circuit"), ("incentive", "incentive")):
        detail = book.get(key)
        if not detail:
            continue
        rows.append({
            "abbrev": book["abbrev"],
            "rule_kind": kind,
            "title": f"{book['abbrev']} {kind}",
            "detail": detail,
            "source_url": book["url"],
            "excerpt": excerpt,
        })
    return rows


def main(out_path):
    import page

    with open(os.path.join(HERE, "catalog.yaml"), encoding="utf-8") as fh:
        books = yaml.safe_load(fh)["books"]
    rows = []
    pages = []
    for book in books:
        status, digest, size, excerpt = page.fetch(book["url"])
        pages.append({"url": book["url"], "http_status": status, "content_hash": digest, "text_bytes": size})
        if status and status < 400:
            rows.extend(lines_for(book, excerpt))
        print(status, book["abbrev"], book["url"])
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump({"rows": rows, "pages": pages}, fh)


if __name__ == "__main__":
    main(sys.argv[1])
