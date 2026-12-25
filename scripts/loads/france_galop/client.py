"""Read-only client for France Galop (www.france-galop.com), French flat and jump racing.

/fr/courses/hier lists yesterday's meetings (France and the foreign meetings it covers); each meeting page links its
races (/fr/course/detail/YEAR/TYPE/ID); each race page has one results table: place, horse, number, sire/dam,
margin, owner, trainer, jockey, weight, prize money, owner and breeder premiums, equipment, breeders.
robots.txt allows these paths. One request at a time with a 2 second pause.
"""
import html
import re
import time

import requests

SITE = "https://www.france-galop.com"
PAUSE_SECONDS = 2.0


def get(path):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(SITE + path, timeout=60, headers={"User-Agent": "Mozilla/5.0"})
    if resp.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {resp.status_code} {resp.url}")
    resp.raise_for_status()
    return resp.text, resp.url


def text(fragment):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


def meetings(day_page="hier"):
    page, _ = get(f"/fr/courses/{day_page}")
    return sorted(set(re.findall(r'href="(/fr/courses/reunion/\d{8}/[^"]+)"', page)))


def races(meeting_path):
    page, url = get(meeting_path)
    venue = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
    return {"meeting_url": url, "venue": text(venue.group(1)) if venue else None,
            "races": sorted(set(re.findall(r'href="(/fr/course/detail/\d{4}/[A-Z]+/[^"]+)"', page)))}


def race(race_path):
    """Race name and every finisher row as header -> cell."""
    page, url = get(race_path)
    name = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
    rows = []
    for table in re.findall(r"<table.*?</table>", page, re.S):
        cols = [text(h) for h in re.findall(r"<th[^>]*>(.*?)</th>", table, re.S)]
        if "Cheval" not in cols:
            continue
        for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", table, re.S):
            cells = [text(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
            if len(cells) == len(cols):
                rows.append(dict(zip(cols, cells, strict=True)))
    return {"race_url": url, "race_name": text(name.group(1)) if name else None, "rows": rows,
            "page_text": text(re.sub(r"<script.*?</script>|<style.*?</style>", " ", page, flags=re.S))[:20000]}
