"""Read the results tables of one eBarrelRacing page into the master columns, row by row in page order."""

import re

import ebr_columns as columns
from tables import tables

SECONDS = re.compile(r"^\D{0,3}(\d{1,3}\.\d{1,3})\D{0,4}$")
DIVISION = re.compile(r"^\s*(\d\s*D)\b\s*-?\s*(.*)$", re.I)
POST = re.compile(r"\bpostid-(\d+)\b")
HEAD_ROWS = 3  # some pages leave the first row empty and type the headings in the second


def heading(table):
    """(row number of the headings, their columns) or (None, None)."""
    for n, row in enumerate(table[:HEAD_ROWS]):
        found = columns.read(row)
        if found and len(found) >= 3:
            return n, found
    return None, None


def record(found, row):
    """One row under the master columns; None for a heading typed again, a total or an empty line."""
    cells = {k: row[i] for i, k in found.items() if i < len(row) and row[i]}
    if sum(columns.key(v) == k and not re.search(r"\d", v) for k, v in cells.items()) >= 2:
        return None
    if "div_place" in cells or DIVISION.match(cells.get("place", "")):
        both = DIVISION.match(cells.pop("div_place", "") or cells.pop("place", ""))
        if both:
            cells["division"], cells["place"] = both[1], both[2]
    if "go_div" in cells:
        go, _, cells["division"] = cells.pop("go_div").rpartition("-")
        cells["go"] = go.strip()
    if "class_div" in cells:
        cells["class"], _, cells["division"] = (x.strip() for x in cells.pop("class_div").rpartition("-"))
    if "race" in cells and "class" not in cells:
        cells["class"] = cells.pop("race")  # the only class such a page has: "#1", "#2"
    if "first" in cells or "last" in cells:
        cells["rider"] = " ".join(cells.pop(k) for k in ("first", "last") if k in cells)
    if "day_class" in cells:
        cells["class"] = cells.pop("day_class")
    if re.match(r"total (payout|paid)", " ".join(cells.values()), re.I) or not {"rider", "horse"} & cells.keys():
        return None
    seconds = SECONDS.match(cells.get("time", ""))
    return {**cells, "seconds": seconds[1] if seconds else None}


def post_id(page):
    found = POST.search(page)
    return found[1] if found else None


def results(page):
    """(rows, tables that could not be read). Each row carries its table and its place on the page."""
    rows, unread = [], []
    for t, table in enumerate(tables(page)):
        if len(table) < 3:
            continue
        at, found = heading(table)
        if found is None:
            unread.append({"table": t, "rows": len(table), "headings": table[0]})
            continue
        good = (record(found, row) for row in table[at + 1 :])
        rows += [
            {"table": t, "row": n, "kind": columns.kind(found), **r} for n, r in enumerate((r for r in good if r), 1)
        ]
    return rows, unread
