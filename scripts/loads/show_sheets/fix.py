"""Put right what one line can't tell: names that ran together, judging classes, classes whose places slipped a row."""

import collections
import re

PERSON = ("owner", "rider")
# a heading's own words that slipped into a person's column
HEADING = re.compile(r"^(?:OWNERS NAME|RIDER/HANDLER|(?:Colt|Filly|Mare|Stallion|Gelding)(?:/\w+)?)$", re.IGNORECASE)


def whole(rows):
    """Every row of a sheet, read with the rest of the sheet beside it."""
    rows = [{k: None if k in PERSON and v and HEADING.match(v) else v for k, v in r.items()} for r in rows]
    sure = [r for r in rows if r.get("owner") and r.get("rider")]
    people = {r[k] for r in sure for k in PERSON}
    horses = {r["horse"] for r in sure}
    rows = [r if r in sure else judging(parted(r, people, horses)) for r in rows]
    return unplaced(rows)


def parted(row, people, horses):
    """Horse, owner and rider that ran together are parted when exactly one way gives names the sheet has elsewhere."""
    words = " ".join(row[k] for k in ("horse", "owner", "rider") if row.get(k)).split(" ")
    ways = {
        (" ".join(words[:i]), " ".join(words[i:j]), " ".join(words[j:]))
        for i in range(1, len(words) - 1)
        for j in range(i + 1, len(words))
    }
    known = [w for w in ways if w[2] in people and (w[1] in people or w[0] in horses)]
    if len(known) > 1:
        known = [w for w in known if w[1] in people and w[0] in horses] or known
    if len(known) != 1:
        return row
    return {**row, **dict(zip(("horse", "owner", "rider"), known[0], strict=True))}


def judging(row):
    """In a judging class nobody rides: the name under the horse heading is the young judge."""
    if re.search(r"\bjudging\b", row.get("class_name") or "", re.IGNORECASE) and not row.get("rider"):
        return {**row, "rider": row["horse"], "horse": None}
    return row


def unplaced(rows):
    """A class where the printed places slipped off their rows keeps its horses and loses its places."""
    by_class = collections.defaultdict(list)
    for row in rows:
        by_class[row["class_key"]].append(row)
    slipped = {k for k, rs in by_class.items() if any(r["place_raw"] is None and not r.get("sure") for r in rs)}
    return [{**r, "place": None, "place_raw": None} if r["class_key"] in slipped else r for r in rows]
