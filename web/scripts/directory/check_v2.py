import csv
import sys
import random
import json

# Spot check for types v2: random shown listings with name, Google type, description, website title/meta and the answer.
# Usage: python3 check_v2.py types.csv seed n [filter_type]
csv.field_size_limit(10**9)
L = {r["listing_id"]: r for r in csv.DictReader(open("listings.csv", newline=""))}
S = {}
for line in open("sitetext.jsonl"):
    try:
        j = json.loads(line)
        S[j["listing_id"]] = j
    except (ValueError, KeyError) as e:
        print("skipped a bad sitetext line:", e, file=sys.stderr)
T = [r for r in csv.DictReader(open(sys.argv[1], newline="")) if L[r["listing_id"]]["hidden"] == "f"]
seed, n = int(sys.argv[2]), int(sys.argv[3])
if len(sys.argv) > 4:
    T = [t for t in T if t["main_type"] in sys.argv[4].split(",")]
random.seed(seed)
for i, t in enumerate(random.sample(T, min(n, len(T))), 1):
    r = L[t["listing_id"]]
    s = S.get(t["listing_id"], {})
    site = (
        (s.get("title", "") + " / " + (s.get("meta") or "")[:150] + " / " + (s.get("text") or "")[:250])
        if s.get("status") == "ok"
        else s.get("status", "-")
    )
    print(f"{i}|{r['name'][:55]}|G={r['google_types'][:50]}|D={r['description'][:120]}|SITE={site}")
    print(
        f"   => {t['main_type']} tags={t['type_tags']} disc={t['disciplines']} "
        f"serv={t['services_found']} breeds={t.get('breeds', '')}"
    )
