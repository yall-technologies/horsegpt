#!/usr/bin/env python3
"""Second pass map points for directory listings that still have none (Dec 16 2026, thread "Finish directory map pins and tests").
Public listing addresses/towns only; free sources: Census Geocoder batch (street), Census 2024 Gazetteer (ZIP, town), GeoNames postal (CC BY).
New vs geocode.py: reads state and town out of the address text ("Wausau, WI", "1784 Judson Ave, MN", "75213"),
ZIP-only addresses, and full state names like 'Stephenville, Texas'.
Runs on the MacBook in ~/directory_load/geo next to geocode.py (first pass; it loads the gazetteer files) and its data files.
In: nopin.csv (listing_id,address,city,state). Out: geo2.csv (listing_id,lat,lng,precision,source).
Apply: web/supabase/registry/20261216m_directory_pins_second_pass.sql"""

import csv
import io
import json
import re
import sys
import time
import urllib.request
import uuid

exec(
    open("geocode.py").read().split("ZIP_RE =")[0].split("rows = list")[0]
)  # reuse loaders: towns, postal_towns, zips, km, norm_town, SUFFIX
STATES = set(
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split()
)
ZIP_RE = re.compile(r"\b(\d{5})(?:-\d{4})?\b")
NAMES = dict(
    zip(
        "alabama alaska arizona arkansas california colorado connecticut delaware florida georgia hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada new_hampshire new_jersey new_mexico new_york north_carolina north_dakota ohio oklahoma oregon pennsylvania rhode_island south_carolina south_dakota tennessee texas utah vermont virginia washington west_virginia wisconsin wyoming".split(),
        "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(),
    )
)


def abbr(p):
    k = re.sub(r"\s+\d{5}(-\d{4})?$", "", p.strip()).lower().replace(" ", "_")
    return NAMES.get(k)


recs = []
for r in csv.DictReader(open("nopin.csv", encoding="utf-8")):
    addr = (r["address"] or "").strip()
    parts = [p.strip() for p in re.split(r",", addr) if p.strip()]
    zs = ZIP_RE.findall(addr)
    z = zs[-1] if zs else ""
    state = (r["state"] or "").strip().upper()
    city = (r["city"] or "").strip()
    street = ""
    for p in parts:
        if re.match(r"^\d+[A-Za-z]?\s+\S", p) and not re.match(r"^\d{5}\b", p):
            street = p
            break
    # "Town, ST 12345" / "Town ST" / "ST 12345" pieces at the end; full state names become their two letters
    for i in range(len(parts)):
        a = abbr(parts[i])
        if a:
            zz = ZIP_RE.findall(parts[i])
            parts[i] = a + (" " + zz[-1] if zz else "")
    for p in reversed(parts):
        m = re.match(r"^(?:(.*?)\s+)?([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?$", p)
        if m and m.group(2) in STATES:
            if not state:
                state = m.group(2)
            if not city and m.group(1) and not re.match(r"^\d", m.group(1)):
                city = m.group(1)
            break
    if not city and len(parts) >= 2:
        for p in reversed(parts[:-1]):
            if not re.search(r"\d", p) and p.upper() not in STATES:
                city = p
                break
    recs.append(dict(id=r["listing_id"], street=street, city=city, state=state, zip=z))
census = {}
todo = [x for x in recs if x["street"] and (x["zip"] or (x["city"] and x["state"]))]
print("census candidates", len(todo), flush=True)
if todo and "--no-census" not in sys.argv:
    buf = io.StringIO()
    w = csv.writer(buf)
    for n, x in enumerate(todo):
        w.writerow([n, x["street"], x["city"], x["state"], x["zip"]])
    bnd = uuid.uuid4().hex
    body = (
        f'--{bnd}\r\nContent-Disposition: form-data; name="benchmark"\r\n\r\nPublic_AR_Current\r\n'
        f'--{bnd}\r\nContent-Disposition: form-data; name="addressFile"; filename="a.csv"\r\nContent-Type: text/csv\r\n\r\n'
        + buf.getvalue()
        + f"\r\n--{bnd}--\r\n"
    ).encode()
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                "https://geocoding.geo.census.gov/geocoder/locations/addressbatch",
                data=body,
                headers={"Content-Type": f"multipart/form-data; boundary={bnd}"},
            )
            out = urllib.request.urlopen(req, timeout=300).read().decode("utf-8", "replace")
            for line in csv.reader(io.StringIO(out)):
                if len(line) >= 6 and line[2] == "Match" and line[5]:
                    lng, lat = map(float, line[5].split(","))
                    census[todo[int(line[0])]["id"]] = (lat, lng, line[3])
            break
        except Exception as e:
            print("retry", e, flush=True)
            time.sleep(10)
print("census matched", len(census), flush=True)
stats = {}
with open("geo2.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["listing_id", "lat", "lng", "precision", "source"])
    for x in recs:
        nm = norm_town(SUFFIX.sub("", x["city"])) if x["city"] else ""
        t, tsrc = None, None
        if nm and x["state"]:
            tk = (x["state"], nm)
            t = towns.get(tk) or postal_towns.get(tk)
            tsrc = "census_gazetteer_2024_place" if tk in towns else "geonames_postal_cc_by"
        zc = zips.get(x["zip"]) if x["zip"] else None
        c = census.get(x["id"])
        pick = None
        if c and (not t or km(c[:2], t) < 80) and (not zc or km(c[:2], zc) < 80):
            pick = (c[0], c[1], "street", "census_geocoder_" + c[2].lower())
        elif zc and (not t or km(zc, t) < 60):
            pick = (zc[0], zc[1], "zip", "census_gazetteer_2024_zcta")
        elif t:
            pick = (t[0], t[1], "town", tsrc)
        if pick:
            w.writerow([x["id"], round(pick[0], 6), round(pick[1], 6), pick[2], pick[3]])
            stats[pick[2]] = stats.get(pick[2], 0) + 1
        else:
            stats["none"] = stats.get("none", 0) + 1
print(json.dumps(stats), flush=True)
