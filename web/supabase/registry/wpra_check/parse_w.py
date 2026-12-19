import re
import html
import sys
import csv

t = open(sys.argv[1], encoding="utf-8", errors="ignore").read()
# tables present
print("tables:", sorted(set(re.findall(r'data-table="([^"]+)"', t))))
rows = re.findall(r'<tr class="standings-data-row" data-table="([^"]+)"[^>]*>(.*?)</tr>', t, re.S)
out = csv.writer(open(sys.argv[2], "w", newline=""))
out.writerow(["table", "rank", "name", "hometown", "money", "rodeos"])
n = 0
for tb, body in rows:
    cells = {
        c: html.unescape(re.sub(r"<[^>]+>", "", v)).strip()
        for c, v in re.findall(r'<td class="col-([a-z]+)"[^>]*>(.*?)</td>', body, re.S)
    }
    nm = re.search(r'standings-name">([^<]+)', body)
    out.writerow(
        [
            tb,
            cells.get("rank"),
            html.unescape(nm.group(1)) if nm else "",
            cells.get("hometown"),
            cells.get("money", "").replace("$", "").replace(",", ""),
            cells.get("rodeos"),
        ]
    )
    n += 1
print("rows", n)
# any detail/breakdown markup?
print("detail hints:", sorted(set(re.findall(r'class="(standings-[a-z-]+)"', t)))[:30])
