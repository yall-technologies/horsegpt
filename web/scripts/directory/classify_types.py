#!/usr/bin/env python3
"""Give every directory listing one main type + extra type tags (HorseGPT, 2026-12-16).

Reads listings.csv (export.sql), writes types.csv:
  listing_id, main_type, type_tags (| list), type_basis, type_score
Signals, strongest first: Google type list (first type counts most), the name, the description,
the shop's product list, the older service tags. When nothing clear points one way the listing is
"unsure" (never a guess). Plain script, no AI: same input -> same output.
"""

import csv
import sys
import os
import json
import collections

from ct_classify import classify
from ct_labels import LABEL
from ct_tags import disciplines_and_services

__all__ = ["classify", "disciplines_and_services", "main"]

csv.field_size_limit(10**9)


SITE = {}


def arr(xs):
    """Postgres text[] literal."""
    return "{" + ",".join('"' + x.replace('"', "") + '"' for x in xs) + "}"


def main():
    src, out = sys.argv[1], sys.argv[2]
    if len(sys.argv) > 3 and os.path.exists(sys.argv[3]):  # sitetext.jsonl from fetch_site_text.py
        for line in open(sys.argv[3]):
            try:
                j = json.loads(line)
                SITE[j["listing_id"]] = j
            except (ValueError, KeyError) as e:
                print("skipped a bad sitetext line:", e, file=sys.stderr)
    n = collections.Counter()
    with open(src, newline="") as f, open(out, "w", newline="") as o:
        w = csv.writer(o)
        w.writerow(
            [
                "listing_id",
                "main_type",
                "type_tags",
                "type_basis",
                "type_score",
                "disciplines",
                "services_found",
                "site_status",
                "breeds",
            ]
        )
        nd = ns = nb = 0
        for row in csv.DictReader(f):
            site = SITE.get(row["listing_id"])
            if site:
                row.update(
                    site_status=site.get("status"),
                    site_title=site.get("title"),
                    site_meta=site.get("meta"),
                    site_text=site.get("text"),
                )
            m, tags, basis, top = classify(row)
            disc, serv, breeds = disciplines_and_services(row, m, basis)
            nd += bool(disc)
            ns += bool(serv)
            nb += bool(breeds)
            n[m] += 1
            w.writerow(
                [
                    row["listing_id"],
                    m,
                    "{" + ",".join(tags) + "}",
                    basis,
                    top,
                    arr(disc),
                    arr(serv),
                    row.get("site_status") or "",
                    arr(breeds),
                ]
            )
    for t, c in n.most_common():
        print(f"{c:7d}  {t}  ({LABEL[t]})")
    print(
        sum(n.values()),
        "total;",
        nd,
        "with a discipline;",
        ns,
        "with services;",
        nb,
        "with a breed;",
        len(SITE),
        "website rows read",
    )


if __name__ == "__main__":
    main()
