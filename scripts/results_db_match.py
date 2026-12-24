"""The results database (yalls-backend) matches the repo, and nothing in it is broken (SYNC-1, SAAS-035). Read-only.
Compares three things: its list of changes with the change files, its structure with the fingerprint saved after the
last approved change, and its open alerts, late pulls and failed nightly jobs. Prints names and counts, never a row.
Needs the GitHub secret YALLS_BACKEND_DB_URL_READONLY. A missing secret is a miss, not a pass.
Usage: python3 scripts/results_db_match.py [--structure]   (--structure prints what to save after an approved change)"""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import yaml

SUPABASE = Path(__file__).resolve().parents[1] / "web/supabase"
STATE = SUPABASE / "yalls-backend/live_state.yaml"
QUERIES = Path(__file__).resolve().parent / "results_db"
URL_NAME = "YALLS_BACKEND_DB_URL_READONLY"


def plain(name: str) -> str:
    """A change's name without its date: the same change was saved as 20261215_x in the repo and x in the database."""
    return re.sub(r"^\d{8}[a-z]?_", "", name)


def change_files() -> set[str]:
    """Every results database change file, by plain name."""
    return {plain(f.stem) for d in ("yalls-backend", "registry") for f in (SUPABASE / d).glob("2*.sql")}


def ask(url: str, query: str) -> dict:
    out = subprocess.run(
        ["psql", url, "-qAtX", "-v", "ON_ERROR_STOP=1", "-f", str(QUERIES / query)],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(out.stdout)


def list_misses(files: set[str], entries: set[str], state: dict) -> list[str]:
    no_file, no_entry, waiting = (set(state[k] or []) for k in ("entry_without_file", "file_without_entry", "waiting"))
    return (
        [f"{n}: live, but no change file in the repo" for n in sorted(entries - files - no_file)]
        + [f"{n}: change file never recorded live" for n in sorted(files - entries - no_entry - waiting)]
        + [
            f"{n}: listed as an old gap, but it isn't one any more; take it off live_state.yaml"
            for n in sorted(
                (no_file & files)
                | (no_file - entries)
                | ((no_entry | waiting) & entries)
                | ((no_entry | waiting) - files)
            )
        ]
    )


def structure_misses(live: dict, saved: dict) -> list[str]:
    return [
        f"structure of '{s}' is not what was last approved: saved {saved.get(s)}, live {live.get(s)}"
        for s in sorted(live.keys() | saved.keys())
        if live.get(s) != saved.get(s)
    ]


def health_misses(health: dict) -> list[str]:
    late = health["late_pulls"]
    return (
        [f"{n} open alert(s): {kind}" for kind, n in sorted(health["open_alerts"].items())]
        + ([f"{late} data pulls are more than a day late; the last one ran {health['last_pull']}"] if late else [])
        + ([] if health["jobs_seen"] else ["no nightly job can be seen; the read-only login needs to read cron.job"])
        + [f"nightly job failed on its last run: {j}" for j in health["failed_jobs"]]
    )


def main() -> int:
    url = os.environ.get(URL_NAME, "")
    if not url:
        print(f"results database match: secret {URL_NAME} is missing, so nothing was checked")
        return 1
    try:
        structure, health = ask(url, "structure.sql"), ask(url, "health.sql")
    except subprocess.CalledProcessError:  # psql's own words can hold the address, so they are not printed
        print("results database match: the database could not be read")
        return 1
    if "--structure" in sys.argv:
        print(yaml.safe_dump({"structure": structure}, sort_keys=True))
        return 0
    state = yaml.safe_load(STATE.read_text())
    misses = (
        list_misses(change_files(), {plain(n) for n in health["entries"]}, state)
        + structure_misses(structure, state["structure"])
        + health_misses(health)
    )
    print(*misses, sep="\n", end="\n" if misses else "")
    old = len(state["entry_without_file"]) + len(state["file_without_entry"])
    print(f"results database match: {len(misses)} miss(es); {old} old gaps between the list and the repo stay named")
    return 1 if misses else 0


if __name__ == "__main__":
    sys.exit(main())
