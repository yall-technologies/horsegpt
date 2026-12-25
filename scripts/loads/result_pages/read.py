"""Turn saved pages into rows for raw.result_pages and raw.result_page_rows, whichever site they came from."""

import hashlib
import re

import bbr
import ebr

TITLE = re.compile(r'<h1[^>]*class="[^"]*title[^"]*"[^>]*>(.*?)</h1>', re.S | re.I)
ROW = """seq kind class race session day go division place rider horse owner home member time_raw seconds
  points horse_points money draw"""
COLS = ROW.split()
NUMBER = re.compile(r"^\$?\s*(\d[\d,]*(?:\.\d+)?|\.\d+)\s*$")
PLACE = re.compile(r"^\s*(\d+)\s*(?:st|nd|rd|th)?\.?\s*$", re.I)
RENAMED = {"time": "time_raw"}
NUMBERS = {"seconds", "points", "horse_points", "money"}


def number(text):
    """'$2,679.00' as '2679.00'; None when it isn't one plain number."""
    found = NUMBER.match(text or "")
    return found[1].replace(",", "") if found else None


def seconds(row):
    """The time in seconds. Whole numbers and codes are kept as typed; the no-time rules decide later what they mean."""
    return number(row.get("seconds")) or number(row.get("time"))


def place(text):
    """'1st' as '1', the way every other source keeps it; None for 'N/T', '-' and other words."""
    found = PLACE.match(text or "")
    return found[1] if found else None


def line(seq, row):
    """One page row under the table's column names."""
    out = {RENAMED.get(k, k): v for k, v in row.items()}
    out |= {k: number(out.get(k)) for k in NUMBERS} | {"seconds": seconds(row), "seq": seq}
    out["place"] = place(row.get("place"))
    out.setdefault("kind", "run")
    # a word where the place belongs ("N/T", "SCR") says why there is no time
    out["time_raw"] = out.get("time_raw") or row.get("seconds") or (None if out["place"] else row.get("place"))
    return {k: out.get(k) for k in COLS}


def page(source, url, text):
    """(page, rows) of one saved page, or None when it carries no page number."""
    if source == "bbr":
        page_id, rows, unread = url.rstrip("/").rsplit("/", 1)[-1], bbr.results(text), []
    else:
        page_id = ebr.post_id(text)
        rows, unread = ebr.results(text)
    if not page_id:
        return None
    title = TITLE.search(text)
    head = {
        "source": source,
        "page_id": page_id,
        "url": url,
        "title": " ".join(re.sub(r"<[^>]+>", " ", title[1]).split()) if title else None,
        "sha256": hashlib.sha256(text.encode()).hexdigest(),
        "unread": unread,
    }
    return head, [line(n, r) for n, r in enumerate(rows, 1)]
