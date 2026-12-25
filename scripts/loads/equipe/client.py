"""Read-only client for Equipe Online (online.equipe.com), the show office system used across Europe and beyond.

Public JSON the site's own pages use: /api/v1/meetings (rolling list, about six weeks back and ahead),
/meetings/ID/schedule (classes and their sections), /class_sections/ID (every start with rider, horse, rank and
round results) and /meetings/ID/horses (breed, sire, dam, owner, born year). robots.txt allows these paths.
One request at a time with a 1 second pause.
"""
import time

import requests

BASE = "https://online.equipe.com/api/v1/"
PAUSE_SECONDS = 1.0


def api(path):
    time.sleep(PAUSE_SECONDS)
    url = BASE + path
    resp = requests.get(url, timeout=60, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
    if resp.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {resp.status_code} {url}")
    resp.raise_for_status()
    return resp.json(), url


def meetings():
    return api("meetings")[0]


def has_results(section):
    """True for a section marked as results, and for one the office never closed ("live") that ranks someone."""
    if section["state"] != "live":
        return section["state"] == "results"
    starts = section.get("starts") or []
    return any(s.get("rank") for start in starts for s in (start, *(start.get("starts") or [])))


def meeting(meeting_id):
    """Schedule, every class section with results and its starts, and the horse list for one meeting that is over."""
    schedule, url = api(f"meetings/{meeting_id}/schedule")
    sections = []
    for cls in schedule.get("meeting_classes") or []:
        for sec in cls.get("class_sections") or []:
            if sec.get("state") not in ("results", "live"):  # "starts" is a start list, without a rank in it
                continue
            section = api(f"class_sections/{sec['id']}")[0]
            if has_results(section):
                sections.append(section)
    horses = api(f"meetings/{meeting_id}/horses")[0]
    return {"schedule": schedule, "sections": sections, "horses": horses, "source_url": url}
