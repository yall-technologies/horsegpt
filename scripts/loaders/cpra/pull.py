"""Pull CPRA results posts for the given category ids into a JSON file.

Usage: python pull.py out.json 85 76   (85 = 2026 results, 76 = 2025 results on rodeocanada.com)
"""
import datetime
import json
import sys

import client


def main(out_path, *categories):
    pulled_at = datetime.datetime.now(datetime.UTC).isoformat()
    posts = client.results_posts([int(c) for c in categories])
    for p in posts:
        p["rows"] = list(client.result_rows(p["content"]["rendered"]))
    json.dump({"pulled_at": pulled_at, "posts": posts}, open(out_path, "w", encoding="utf-8"))
    print(len(posts), sum(len(p["rows"]) for p in posts))


if __name__ == "__main__":
    main(*sys.argv[1:])
