"""Read-only client for SGP Event Manager's public results (sgpevents.net, server-rendered PHP).

Event list per year: ?page=mainres&type=YYYY. Classes of an event: ?page=mainres&evt=E.
Results of a class: ?page=mainres&evt=E&categ=C (rider, horse, registration number, owner, time, earnings).
Found by reading the site's pages on Dec 19 2026. One request at a time with a pause.
"""
import html
import re
import time

import requests

BASE = "https://www.sgpevents.net/"
PAUSE_SECONDS = 1.5
EVENT = re.compile(r'<p>([\d/]+) - <a href="\?page=mainres&evt=(\d+)"><b>(.*?)</b> - (.*?)</a></p>', re.S)
CATEG = re.compile(r'href="\?page=mainres&(?:amp;)?evt=(\d+)&(?:amp;)?categ=(\d+)"[^>]*>(.*?)</a>', re.S)
ROW = re.compile(r"<tr>\s*(<td.*?)</tr>", re.S)
CELL = re.compile(r"<td[^>]*>(.*?)</td>", re.S)
LINK_ID = re.compile(r"page=(comp|horse)_profile&(?:amp;)?id=(\d+)")


def _get(params):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(BASE, params=params, timeout=60, headers={"User-Agent": "Mozilla/5.0"})
    resp.raise_for_status()
    return resp.text


def _text(fragment):
    return html.unescape(re.sub(r"<[^>]+>|\s+", " ", fragment)).strip()


def list_events(year):
    """Every event on the year's results list: id, end date, name and the 'dates - venue - city, ST' line."""
    page = _get({"page": "mainres", "type": year})
    events = []
    for date, evt, name, rest in EVENT.findall(page):
        parts = [p.strip() for p in _text(rest).split(" - ")]
        events.append({"event_id": evt, "list_date": date, "event_name": _text(name),
                       "dates_text": parts[0] if parts else None,
                       "venue": " - ".join(parts[1:-1]) or None,
                       "city_state": parts[-1] if len(parts) > 1 else None})
    return events


def list_classes(event_id):
    page = _get({"page": "mainres", "evt": event_id})
    seen, classes = set(), []
    for evt, categ, label in CATEG.findall(page):
        if evt == str(event_id) and categ not in seen:
            seen.add(categ)
            text = _text(label)
            entries = re.search(r"(\d+)\s+entries", text)
            classes.append({"class_id": categ, "class_name": re.sub(r"\s*\d+\s+entries\s*$", "", text),
                            "entries": int(entries.group(1)) if entries else None})
    return classes


def get_results(event_id, class_id):
    """Rows of one class: place, draw, rider, member no, horse, registration no, owner, time, code, earnings."""
    page = _get({"page": "mainres", "evt": event_id, "categ": class_id})
    table = page[page.find('id="restab"'):]
    table = table[:table.find("</table>")]
    rows = []
    for row in ROW.findall(table):
        cells = CELL.findall(row)
        if len(cells) < 10:
            continue
        ids = dict(LINK_ID.findall(row))
        money = _text(cells[9]).replace("$", "").replace(",", "")
        rows.append({"place": _text(cells[0]), "draw": _text(cells[1]), "rider_name": _text(cells[2]),
                     "rider_site_id": ids.get("comp"), "member_number": _text(cells[3]) or None,
                     "horse_name": _text(cells[4]), "horse_site_id": ids.get("horse"),
                     "registration_number": _text(cells[5]) or None, "owner_name": _text(cells[6]) or None,
                     "time_raw": _text(cells[7]), "result_code": _text(cells[8]) or None,
                     "earnings": float(money) if re.fullmatch(r"[\d.]+", money) else None})
    return rows
