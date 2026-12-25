"""Read-only client for EWU (Erste Westernreiter Union, Germany's western riding association), ewu-bund.com.

Show results are PDFs ("Gesamtergebnisliste") linked from the yearly pages /turnierergebnisse-YYYY/. Each page of a
PDF is one class: show name, class, judge, then rows of place, start no, rider and rider no, level (LK), region,
nation, horse and horse no, sex, breed, age, points, score. robots.txt allows these paths. 1.5 second pause.
"""

import re
import subprocess
import time

import requests

SITE = "https://ewu-bund.com/"
PAUSE_SECONDS = 1.5
ROW = re.compile(
    r"^\s*(?P<place>\d+)\s+(?P<start>\d+)\s+(?P<rider>\S.*?)\s+(?P<rider_no>\d{4,8})\s+(?P<lk>LK\s?\S+)\s+"
    r"(?P<region>\S+)\s+(?P<nat>[A-Z]{1,3})\s+(?P<horse>\S.*?)\s+(?P<horse_no>\d{4,8})\s+(?P<sex>[A-Z])\s+"
    r"(?P<breed>\S+)\s+(?P<age>\d+)\s+(?P<points>[\d,]+)?\s+(?P<score>-?[\d,]+)\s*$"
)


def get(url):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(url, timeout=120, headers={"User-Agent": "Mozilla/5.0"})
    if resp.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {resp.status_code} {url}")
    resp.raise_for_status()
    return resp


def result_pdfs(year):
    resp = get(f"{SITE}turnierergebnisse-{year}/")
    return sorted(
        set(re.findall(r'href="(https://ewu-bund\.com/wp-content/uploads/[^"]+\.pdf)"', resp.text))
        - {u for u in re.findall(r'href="([^"]+\.pdf)"', resp.text) if "rgebnis" not in u}
    )


def pdf_text(path):
    return subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True, check=True).stdout


def num(v):
    return float(v.replace(",", ".")) if v else None


def rows(text):
    out, show, cls, judge = [], None, None, None
    for line in text.splitlines():
        if m := re.match(r"\s*EWU Turnier:\s*(.+?)\s{2,}", line):
            show = m.group(1).strip()
        elif m := re.match(r"\s*Ergebnis:\s*(.+?)(?:\s{2,}|$)", line):
            cls = m.group(1).strip()
        elif m := re.match(r"\s*Richter:\s*(.+?)(?:\s{2,}|$)", line):
            judge = m.group(1).strip()
        elif m := ROW.match(line):
            out.append(
                {
                    "show": show,
                    "class": cls,
                    "judge": judge,
                    "place": int(m["place"]),
                    "start_no": m["start"],
                    "rider": m["rider"].strip(),
                    "rider_no": m["rider_no"],
                    "level": m["lk"],
                    "region": m["region"],
                    "nation": m["nat"],
                    "horse": m["horse"].strip(),
                    "horse_no": m["horse_no"],
                    "sex": m["sex"],
                    "breed": m["breed"],
                    "age": int(m["age"]),
                    "points": num(m["points"]),
                    "score": num(m["score"]),
                }
            )
    return out
