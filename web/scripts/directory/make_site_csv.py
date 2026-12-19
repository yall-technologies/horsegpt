#!/usr/bin/env python3
"""Turn sitetext.jsonl (fetch_site_text.py) into site.csv for horsegpt_read.listing_site (HorseGPT, 2026-12-16).

Keeps only the page title and meta description (no full page text goes to the database).
The last line for a listing wins (a re-run replaces an earlier error).
Usage: python3 make_site_csv.py sitetext.jsonl site.csv
"""

import csv
import json
import sys
import collections


def clean(s, n):
    return (s or "").replace("\x00", "").strip()[:n] or None


def main():
    src, out = sys.argv[1], sys.argv[2]
    rows = {}
    for line in open(src):
        try:
            j = json.loads(line)
        except ValueError as e:
            print("skipped a bad line:", e, file=sys.stderr)
            continue
        if j.get("listing_id"):
            rows[j["listing_id"]] = j
    n = collections.Counter()
    with open(out, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["listing_id", "status", "final_url", "title", "meta", "shared_host", "fetched_at"])
        for lid, j in rows.items():
            st = j.get("status") or "error"
            n[st] += 1
            w.writerow(
                [
                    lid,
                    st,
                    clean(j.get("final_url"), 300),
                    clean(j.get("title"), 200),
                    clean(j.get("meta"), 500),
                    "true" if j.get("shared") else "false",
                    j.get("at"),
                ]
            )
    print(len(rows), "listings:", dict(n.most_common()))


if __name__ == "__main__":
    main()
