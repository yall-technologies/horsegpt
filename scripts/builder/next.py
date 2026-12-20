"""Continuous builder (S-0-03-08): print the next roadmap story and the playbook it must follow.
One at a time: if a story is already ACTIVE_BRANCH, that is the only item returned.
Usage: DATABASE_URL=... python3 scripts/builder/next.py
       DATABASE_URL=... python3 scripts/builder/next.py --claim --reason 'start the next approved story'"""

from __future__ import annotations

import argparse
import importlib
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "playbook"))
order = importlib.import_module("order")
items, db_url, OrderError = order.items, order.db_url, order.OrderError

BOOKS = Path(__file__).resolve().parents[2] / ".blueprint" / "playbooks"


def playbook_of(spec: str) -> str:
    for part in (spec or "").split("|"):
        part = part.strip()
        if part.startswith("playbook="):
            return part.split("=", 1)[1].strip()
    return "mini-app"


def next_item(rows: list[dict]) -> dict | None:
    active = [i for i in rows if i.get("kind") == "story" and i.get("status") == "ACTIVE_BRANCH"]
    if active:
        return sorted(active, key=lambda i: i.get("order", 10**9))[0]
    waiting = [i for i in rows if i.get("kind") == "story" and i.get("status") == "APPROVED_FOR_BUILD"]
    return sorted(waiting, key=lambda i: i.get("order", 10**9))[0] if waiting else None


def claim(url: str, reason: str) -> int:
    run = subprocess.run(
        ["psql", url, "-At", "-v", "ON_ERROR_STOP=1", "-c",
         "select horsegpt.builder_claim_next('" + reason.replace("'", "''") + "')"],
        capture_output=True, text=True,
    )
    print((run.stdout or run.stderr).strip())
    return run.returncode


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--claim", action="store_true")
    ap.add_argument("--reason", default="")
    ap.add_argument("--fixture", default="")
    a = ap.parse_args()
    if a.fixture:
        order.FIXTURE = a.fixture
    try:
        rows = items()
    except OrderError as err:
        print(f"builder: {err}")
        return 1
    item = next_item(rows)
    if item is None:
        print("builder: no approved story waiting")
        return 1
    book = playbook_of(item.get("spec", ""))
    path = BOOKS / f"{book}.yaml"
    print(f"item: {item['id']}")
    print(f"status: {item.get('status')}")
    print(f"lane: {item.get('lane')}")
    print(f"playbook: {book}")
    print(f"playbook_file: {path if path.exists() else 'MISSING'}")
    print(f"branch: feat/{item['id'].lower()}")
    if a.claim:
        url = db_url()
        if not url:
            print("REFUSED: SUPABASE_DB_URL or DATABASE_URL is required to claim")
            return 1
        if len(a.reason.strip()) < 5:
            print("REFUSED: --reason must be at least 5 letters")
            return 1
        return claim(url, a.reason.strip())
    return 0 if path.exists() else 1


if __name__ == "__main__":
    sys.exit(main())
