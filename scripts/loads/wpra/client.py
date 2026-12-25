"""Read-only client for WPRA's public monthly results pages (wpra.com, WordPress, server-rendered).

Each page /<results page>/?type=all&standingYear=YYYY&month=MM holds every rodeo and jackpot up to that month with
each go-round and every placing (the "Click here for more" rows are in the page, only hidden).
The pages show rider, time and money; they do not show the horse. One request at a time.
"""
import html
import re
import time

import requests

BASE = "https://wpra.com"
PAGES = {  # results page path -> results kind. With type=pro this page leaves out every jackpot
    "results-wpra-pro-rodeo": "pro_rodeo",  # and half the rodeos (checked Dec 25 2026), so type=all is read.
}
PAUSE_SECONDS = 2.0
RODEO = re.compile(r'<div class="results-rodeo" data-search="([^"]*)">(.*?)(?=<div class="results-rodeo"|$)', re.S)
TITLE = re.compile(r'#rodeo(\d+)"><strong>([^<]*)</strong></a>\s*<span[^>]*>([^<]*)</span>')
GO = re.compile(r'class="gosName"><strong>([^<]*)</strong>(.*?)(?=class="gosName"|$)', re.S)
ROW = re.compile(r'class="results" data-search="[^"]*">([^<]*)</div>')
LINE = re.compile(r"^\s*(?:(\d+)\.|--)\s*(.*?)\s+-\s+([\d,.]+|NT|[A-Z]+)?\s*-\s*\$?([\d,.]*)\s*$")


def month_url(page, year, month):
    return f"{BASE}/{page}/?type=all&standingYear={year}&month={month:02d}"


def get_month(page, year, month):
    """Every placing on one month's results page, one dict per row."""
    time.sleep(PAUSE_SECONDS)
    url = month_url(page, year, month)
    resp = requests.get(url, timeout=60, headers={"User-Agent": "Mozilla/5.0"})
    resp.raise_for_status()
    rows = []
    for search, block in RODEO.findall(resp.text):
        title = TITLE.search(block)
        rodeo_id, where_when, kind = title.groups() if title else (None, search, None)
        for go_name, go_block in GO.findall(block):
            for raw in ROW.findall(go_block):
                text = html.unescape(raw).strip()
                m = LINE.match(text)
                place, rider, score, money = m.groups() if m else (None, text, None, None)
                rows.append({
                    "results_kind": PAGES[page], "standing_year": year, "month": month,
                    "rodeo_id": rodeo_id, "rodeo": html.unescape(where_when).strip(),
                    "rodeo_type": (kind or "").strip(), "go_name": html.unescape(go_name).strip(),
                    "place": int(place) if place else None, "rider_name": rider.strip(),
                    "time_or_score": score, "money": float(money.replace(",", "")) if money else None,
                    "line": text, "source_url": url,
                })
    return rows
