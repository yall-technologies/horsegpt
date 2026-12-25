"""Read-only client for Canadian Professional Rodeo Association results (rodeocanada.com, WordPress).

Results are posts in the yearly results categories; the site's public posts feed (wp-json) gives each post's
HTML, whose tables hold event/round headers and rows of place, contestant (plus stock), mark and money.
robots.txt allows all. One request at a time with a 1.5 second pause.
"""
import html
import re
import time

import requests

BASE = "https://rodeocanada.com/wp-json/wp/v2/"
PAUSE_SECONDS = 1.5
YEARLY = re.compile(r"^20\d\d Results$")
ROW = re.compile(r"<tr>(.*?)</tr>", re.S)
CELL = re.compile(r"<td[^>]*>(.*?)</td>", re.S)


def _get(path, params):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(BASE + path, params=params, timeout=60, headers={"User-Agent": "Mozilla/5.0"})
    if resp.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {resp.status_code}")
    resp.raise_for_status()
    return resp


def _text(fragment):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


def results_categories():
    """The numbers of the yearly results categories ('2026 Results'); next year's is picked up by its name."""
    named = _get("categories", {"per_page": 100, "_fields": "id,name"}).json()
    return [category["id"] for category in named if YEARLY.match(category["name"])]


def results_posts(category_ids, since):
    """Every post put up in those categories on or after `since` (YYYY-MM-DD), newest first."""
    page, last = 1, 1
    while page <= last:
        resp = _get("posts", {"categories": ",".join(map(str, category_ids)), "per_page": 50, "page": page,
                              "after": f"{since}T00:00:00",
                              "_fields": "id,date,modified_gmt,link,title,content,categories"})
        last = int(resp.headers.get("X-WP-TotalPages", 1))
        yield from resp.json()
        page += 1


def result_rows(content):
    """Rows of the post's results tables: event, round, place, contestant, stock, mark, money."""
    event = round_name = None
    for row in ROW.findall(content):
        cells = CELL.findall(row)
        if len(cells) < 4:
            continue
        place, who, mark, money = (_text(c) for c in cells[:4])
        if not place and "<strong>" in cells[1]:
            head = re.search(r"<strong>(.*?)</strong>(.*)", cells[1], re.S)
            event, round_name = _text(head.group(1)), _text(head.group(2)) or None
            continue
        if not place or not who or not event:
            continue
        parts = re.split(r"<br\s*/?>", cells[1])
        stock = _text(" ".join(parts[1:])).lstrip("–- ").strip() or None
        yield {"event": event, "round": round_name, "place": place, "contestant": _text(parts[0]), "stock": stock,
               "mark": mark or None, "money": money.replace(",", "").replace("$", "") or None}
