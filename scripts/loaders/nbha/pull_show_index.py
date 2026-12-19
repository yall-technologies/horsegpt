"""Pull NBHA's public results index: each show's name, dates, place, total payout and results link.

NBHA keeps the results themselves on SaddleBook; this reads only nbha.com/results/ (one request).
Usage: python pull_show_index.py out.json
"""
import datetime
import html
import json
import re
import sys

import requests

URL = "https://nbha.com/results/"
SHOW = re.compile(
    r'<a[^>]+href="(?P<link>[^"]+)"[^>]*>\s*(?P<name>(?P<year>20\d\d) NBHA[^<|]+?)\s*\|\s*'
    r'(?P<dates>[^<|]+?)\s*\|\s*(?P<place>[^<|]+?)\s*\|\s*Total Payout:\s*\$(?P<payout>[\d,]+)')


def main(out_path):
    page = requests.get(URL, timeout=30, headers={"User-Agent": "Mozilla/5.0"})
    page.raise_for_status()
    text = html.unescape(page.text)
    rows = [{**m.groupdict(), "payout": int(m["payout"].replace(",", "")), "source_url": URL}
            for m in SHOW.finditer(text)]
    pulled_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
    json.dump({"pulled_at": pulled_at, "shows": rows}, open(out_path, "w", encoding="utf-8"))
    print(len(rows), "shows")


if __name__ == "__main__":
    main(sys.argv[1])
