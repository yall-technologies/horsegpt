import re
import html
import sys
import csv

# Parse WPRA static archive standings page (archives_all/standings-group-season_...html)
# -> table,rank,name,hometown,money,rodeos
t = open(sys.argv[1], encoding="utf-8", errors="ignore").read()
i = t.find('id="standingsTable"')
t = t[i:]
title = re.search(r'font-size:24px;">([^<]+)<', t)
upd = re.search(r"\(last updated ([^)]+)\)", t)
print("title:", title and title.group(1), "| updated:", upd and upd.group(1))
rows = re.findall(r"<tr[^>]*>(.*?)</tr>", t, re.S)
hdr = None
out = csv.writer(open(sys.argv[2], "w", newline=""))
out.writerow(["table", "rank", "name", "hometown", "money", "rodeos"])
n = 0
for r in rows:
    cells = [
        re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip()
        for c in re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)
    ]
    if not cells:
        continue
    if hdr is None and "Rank" in cells:
        hdr = cells
        print("header:", hdr)
        continue
    if hdr is None or len(cells) != len(hdr):
        continue
    d = dict(zip(hdr, cells, strict=True))
    if not re.match(r"^\d+$", d.get("Rank", "")):
        continue
    money = next((v for k, v in d.items() if re.search("(?i)earn|money|\\$", k)), "")
    rodeos = next((v for k, v in d.items() if re.search("(?i)rodeo|count", k)), "")
    out.writerow(
        [
            "pro-gb-world",
            d["Rank"],
            d.get("Name", ""),
            d.get("Hometown", ""),
            money.replace("$", "").replace(",", ""),
            rodeos,
        ]
    )
    n += 1
print("rows", n)
