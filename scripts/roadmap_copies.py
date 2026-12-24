"""Compare the tracker's roadmap tabs with .blueprint/roadmap, the list the database is loaded from.

  python3 scripts/roadmap_copies.py tab1.csv tab2.csv ...   (exit 1 when an item is on one list only)

Each file is one phase tab downloaded from the tracker as CSV: the ID column holds the item, Status its state.
The database side is scripts/sync_roadmap.py --check.
"""

from __future__ import annotations

import csv
import re
import sys
from collections.abc import Iterable
from pathlib import Path

import roadmap_yaml as road

ITEM = re.compile(r"^[ES]-[0-9D]-[0-9]{2}(-[0-9]{2})?$")


def tracker_rows(lines: Iterable[str]) -> dict[str, str]:
    """Item id to status, read from the columns the tab's own header names."""
    found: dict[str, str] = {}
    id_at = status_at = -1
    for row in csv.reader(lines):
        if "ID" in row and "Status" in row:
            id_at, status_at = row.index("ID"), row.index("Status")
        elif id_at >= 0 and len(row) > max(id_at, status_at) and ITEM.match(row[id_at].strip()):
            item_id = row[id_at].strip()
            if item_id in found:
                raise ValueError(f"{item_id} is on the tracker twice")
            found[item_id] = row[status_at].strip().lower()
    return found


def compare(items: list[dict], tracker: dict[str, str]) -> tuple[list[str], list[str]]:
    """Items on one list only (a failure) and items one list calls done and the other doesn't (to settle)."""
    done = {str(raw["id"]): raw.get("status") == "done" for raw in items}
    lost = [f"{i}: on the tracker, not in .blueprint/roadmap" for i in sorted(set(tracker) - set(done))]
    lost += [f"{i}: in .blueprint/roadmap, not on the tracker" for i in sorted(set(done) - set(tracker))]
    differ = [
        f"{i}: .blueprint/roadmap says {'done' if done[i] else 'not done'}, the tracker says {tracker[i]}"
        for i in sorted(set(done) & set(tracker))
        if done[i] != (tracker[i] == "done")
    ]
    return lost, differ


def main(paths: list[str]) -> int:
    if not paths:
        raise SystemExit(__doc__)
    tracker: dict[str, str] = {}
    for path in paths:
        rows = tracker_rows(Path(path).read_text(encoding="utf-8").splitlines())
        if not rows:
            raise SystemExit(f"{path}: no roadmap items found, so nothing was compared")
        tracker.update(rows)
    _, items = road.load_items()
    lost, differ = compare(items, tracker)
    for line in lost + differ:
        print(line)
    print(f"roadmap copies: git {len(items)}, tracker {len(tracker)}, on one list only {len(lost)}, "
          f"done on one list only {len(differ)}")
    return 1 if lost else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
