"""Read one Better Barrel Races class page. The futurity pages carry a horse column the open ones don't have."""

import re

from tables import tables

HEADS = {
    "contestant": "rider",
    "hometown": "home",
    "horsename": "horse",
    "bbrno": "member",
    "time": "seconds",
    "contestantpoints": "points",
    "points": "points",
    "horsepoints": "horse_points",
    "amtwon": "money",
}
DIVISION = re.compile(r"^(\d)-D Results$", re.I)
NOT_A_NAME = re.compile(r"^\*\*.*\*\*$")  # "** Non Member **", "** Not Nominated **": the page says there is no name


def columns(row):
    keys = [HEADS.get(re.sub(r"[^a-z]", "", c.lower())) for c in row]
    return keys if {"rider", "seconds"} <= set(keys) else None


def results(page):
    """Every run in page order, with the division its heading names and its place inside it."""
    rows = []
    for table in tables(page):
        keys = columns(table[0]) if table else None
        if not keys:
            continue
        division, place = None, 0
        for row in table[1:]:
            if len(row) < len(keys):
                found = DIVISION.match(row[0])
                division, place = (f"{found[1]}D" if found else None), 0
                continue
            place += 1
            cells = {k: v for k, v in zip(keys, row, strict=False) if k and v and not NOT_A_NAME.match(v)}
            if cells.get("member") == "0":
                del cells["member"]
            if "money" in cells:
                cells["money"] = cells["money"].replace("$", "").replace(",", "")
            rows.append(
                {"row": len(rows) + 1, **cells, "division": division, "place": str(place) if division else None}
            )
    return rows
