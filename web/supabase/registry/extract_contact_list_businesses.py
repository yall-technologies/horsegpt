# Read-only extract: business rows from the non-horse lists in Master_Contacts_All.csv (HorseGPT directory, 2026-12-16).
import csv
import collections
import os
import re
import json
import hashlib

F = os.path.expanduser(
    "~/Library/CloudStorage/GoogleDrive-mysuper.andyh@gmail.com/My Drive/"
    "Email Contacts - All Files/Master_Contacts_All.csv"
)
SUFFIX = re.compile(r"^(llc|l\.?l\.?c\.?|inc\.?|corp\.?|co\.?|company|lp|l p|l\.p\.|ltd\.?|pllc|dba)$", re.I)
BIZ = re.compile(
    (
        r"\b(llc|l\.?l\.?c|inc|corp|co|company|lp|l p|ltd|pllc|construct\w*|builders?|building|homes?|"
        r"roofing|roofers?|plumbing|plumbers?|electric\w*|services?|solar|landscap\w*|renovations?|"
        r"remodel\w*|contractors?|contracting|concrete|paving|painting|painters?|hvac|air|heating|cooling|"
        r"enterprises?|group|design|designs|development|properties|realty|restoration|fenc\w*|pools?|"
        r"cabinets?|flooring|floors|carpets?|appliances?|supply|supercenter|industries|systems|solutions|"
        r"mechanical|glass|doors?|windows?|masonry|steel|signs?|lumber|tile|granite|stone|repair|"
        r"associates|partners|holdings|interiors?|trucking|excavat\w*|drywall|insulation|irrigation|lawn|"
        r"tree|generators?|foundation|exteriors?|custom|works|studio|club|church|school|center|centre|"
        r"outdoor|energy|security|technologies|tech|builds?)\b"
    ),
    re.I,
)
EXCL_CATS = {
    "Horse",
    "Covid (Dallas Local)",
    "Investors",
    "Personal",
    "",
}  # COVID = testing patients (health info): never listed


def clean_phone(p):
    d = re.sub(r"\D", "", p or "")
    if len(d) == 11 and d[0] == "1":
        d = d[1:]
    return d if re.fullmatch(r"[2-9]\d{9}", d) else None


def emails(*vals):
    out = []
    for v in vals:
        for e in re.split(r"[\s,;|]+", v or ""):
            e = e.strip().lower()
            if (
                re.fullmatch(r"[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}", e)
                and len(e) <= 100
                and e not in out
                and not e.startswith("noemail@")
            ):
                out.append(e)
    return out


groups = {}
stats = collections.Counter()
for r in csv.DictReader(open(F, newline="", encoding="utf-8", errors="replace")):
    cat = r["Category"]
    if cat in EXCL_CATS:
        stats["skip_" + (cat or "blank")] += 1
        continue
    stats["rows_" + cat] += 1
    fn = re.sub(r"\s+", " ", r["First Name"]).strip()
    ln = re.sub(r"\s+", " ", r["Last Name"]).strip()
    name = r["Company"].strip() or r["Klaviyo_Organization"].strip()
    if not name:
        if fn and ln and SUFFIX.match(ln):
            name = fn + " " + ln.upper().replace("L P", "LP")
        elif fn and not ln and BIZ.search(fn):
            name = fn
        elif fn and ln and BIZ.search(fn + " " + ln) and r["Source File"].startswith("builder"):
            name = fn + " " + ln
    if not name or not BIZ.search(name) or len(name) < 3:
        stats["not_business_" + cat] += 1
        continue
    name = re.sub(r"\s+", " ", name).strip(" ,.")
    if name.isupper():
        name = " ".join(w if SUFFIX.match(w) else w.capitalize() for w in name.split())
    key = re.sub(r"[^a-z0-9]", "", name.lower())
    g = groups.setdefault(
        key, {"name": name, "kind": cat, "phones": [], "emails": [], "address": None, "zip": None, "sources": set()}
    )
    for p in [r["Phone"], r["SF_Phone"], r["Klaviyo_Phone"]] + re.split(r"[;,|]", r["Alt_Phones"] or ""):
        c = clean_phone(p)
        if c and c not in g["phones"]:
            g["phones"].append(c)
    for e in emails(r["Email"], r["Alt_Emails"]):
        if e not in g["emails"]:
            g["emails"].append(e)
    a = r["Address"].strip()
    if a and a.upper() != "US" and not g["address"]:
        g["address"] = a
    z = re.sub(r"\.0$", "", r["Zip"].strip())
    if re.fullmatch(r"\d{5}", z) and not g["zip"]:
        g["zip"] = z
    g["sources"].add(r["Source File"])
    stats["business_rows_" + cat] += 1
out = []
for k, g in groups.items():
    out.append(
        {
            "source_id": "mc-" + hashlib.md5(k.encode(), usedforsecurity=False).hexdigest()[:16],
            "name": g["name"][:120],
            "category": {
                "Construction": "Construction and home services",
                "Retail (Elite Appliance)": "Retail and home services",
            }.get(g["kind"], g["kind"]),
            "phones": "|".join(g["phones"][:5]),
            "emails": "|".join(g["emails"][:5]),
            "address": (g["address"] + (", " + g["zip"] if g["zip"] else "")) if g["address"] else (g["zip"] or ""),
            "state": "TX",
            "sources": ";".join(sorted(g["sources"]))[:300],
        }
    )
with open(os.path.expanduser("~/directory_load/nonequine_businesses.csv"), "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(out[0].keys()))
    w.writeheader()
    w.writerows(out)
print(json.dumps(stats, indent=0))
print("unique businesses", len(out))
print(
    "with phone",
    sum(1 for o in out if o["phones"]),
    "with email",
    sum(1 for o in out if o["emails"]),
    "with address",
    sum(1 for o in out if o["address"]),
)
for o in out[:6] + out[-4:]:
    print(o["name"], "|", o["category"], "|", o["address"][:30], "|", o["sources"][:40])
