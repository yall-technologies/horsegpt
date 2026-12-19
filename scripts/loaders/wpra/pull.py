"""Pull WPRA results pages (all three kinds) for the given standing years to one JSON file.

Usage: python pull.py out.json 2026 2027
"""
import datetime
import json
import sys

import client


def main(out_path, years):
    pulled_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
    rows = []
    for page in client.PAGES:
        for year in years:
            for month in range(1, 13):
                try:
                    got = client.get_month(page, year, month)
                except Exception as err:  # one bad page should not stop the rest
                    print(f"skip {page} {year}-{month:02d}: {err}", file=sys.stderr)
                    continue
                rows.extend(got)
                print(page, year, month, len(got))
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump({"pulled_at": pulled_at, "rows": rows}, fh)


if __name__ == "__main__":
    main(sys.argv[1], [int(y) for y in sys.argv[2:]])
