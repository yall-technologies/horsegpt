import csv
import re
import sys
import collections
from decimal import Decimal as D

rows = list(csv.DictReader(open("res_2026.csv")))
# dedupe the same printed line appearing on two month pages
seen, uniq = set(), []
for r in rows:
    k = (r["rodeo_id"], r["go_title"], r["line_no"], r["rider"], r["payoff"])
    if k in seen:
        continue
    seen.add(k)
    uniq.append(r)
mode = sys.argv[1] if len(sys.argv) > 1 else "all"
tot = collections.defaultdict(D)
best = {}
for r in uniq:
    if r["kind"].strip().lower() != "rodeo":
        continue
    m = re.search(r"(\d\d)/(\d\d)/(\d{4})", r["rodeo_label"])
    d = f"{m.group(3)}-{m.group(1)}-{m.group(2)}"
    if not ("2025-10-01" <= d <= "2026-09-30"):
        continue
    if "Las Vegas" in r["rodeo_label"] and d.startswith("2025-12"):
        continue
    p = D(r["payoff"])
    if p <= 0:
        continue
    if mode == "max":  # one payout per rider per go
        k = (r["rodeo_id"], r["go_title"], r["rider"])
        best[k] = max(best.get(k, D(0)), p)
    else:
        tot[r["rider"]] += p
if mode == "max":
    for (_rid, _go, rider), p in best.items():
        tot[rider] += p
off = {}
for r in csv.DictReader(open("official_2026.csv")):
    nm = re.sub(r"\s*\((G|R)\)\s*", "", r["name"]).strip()
    off[nm] = D(r["money"])
exact = sum(1 for n, m in off.items() if tot.get(n, D(0)) == m)
print(mode, "official riders", len(off), "penny exact", exact)
bad = sorted(((off[n] - tot.get(n, D(0)), n) for n in off if tot.get(n, D(0)) != off[n]), key=lambda x: -abs(x[0]))
for d, n in bad[: int(sys.argv[2]) if len(sys.argv) > 2 else 25]:
    print(f"{n:28s} official {off[n]:>12} ours {tot.get(n, D(0)):>12} short {d:>10}")
