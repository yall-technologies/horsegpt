"""Validate .blueprint/roadmap YAML: ids, order, parallel groups, parents, parked=0, tracker parity.

Reads every phase file listed in roadmap.yaml. Tracker seed IDs must match YAML IDs.
DONE_LIVE rows from live horsegpt.roadmap_items (when reachable) or the seed SQL must be YAML done/live.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

import yaml

import roadmap_tracker_parity as parity

ROOT = Path(__file__).resolve().parents[1]
ROADMAP = ROOT / ".blueprint" / "roadmap"
LANES = {"road", "planning", "rebuild", "data", "process"}
STATUSES = {"todo", "doing", "done", "blocked"}
STATES = {"live", "delivered", "built_not_live", "in_progress", "not_started", "waiting_kinnon"}
STATE_OK = {
    "live": {"done"},
    "delivered": {"done"},
    "built_not_live": {"doing", "todo"},
    "in_progress": {"doing", "todo"},
    "not_started": {"todo"},
    "waiting_kinnon": {"blocked"},
}
EPIC_ID = re.compile(r"^E-[0-9D]-[0-9]{2}$")
STORY_ID = re.compile(r"^S-[0-9D]-[0-9]{2}-[0-9]{2}$")
GROUP = re.compile(r"^(lane-(road|planning|rebuild|data|process)|wave-[0-9]+[a-z]?(-release)?)$")
SEED_STATUS = re.compile(
    r"^\('([^']+)', '(?:epic|story)'.*?"
    r"'(IDEA_BACKLOG|APPROVED_FOR_BUILD|ACTIVE_BRANCH|GATE_VERIFIED|DONE_LIVE|PARKED)'",
    re.M,
)
NEED = ("id", "kind", "order", "parallel_group", "lane", "title", "status", "state")


def load_items() -> tuple[dict, list[dict]]:
    idx = yaml.safe_load((ROADMAP / "roadmap.yaml").read_text()) or {}
    items: list[dict] = []
    for stem in idx.get("files") or []:
        body = yaml.safe_load((ROADMAP / f"{stem}.yaml").read_text()) or {}
        phase = str((body.get("phase") or {}).get("id") or "")
        for raw in body.get("items") or []:
            items.append({**raw, "phase": phase, "file": stem})
    return idx, items


def seed_done_live() -> set[str]:
    text = parity.SEED.read_text()
    return {item_id for item_id, status in SEED_STATUS.findall(text) if status == "DONE_LIVE"}


def live_done_live() -> set[str] | None:
    url = ""
    for key in ("SUPABASE_DB_URL_READONLY", "SUPABASE_DB_URL", "DATABASE_URL", "DB_URL"):
        url = (os.environ.get(key) or "").strip()
        if url:
            break
    if not url:
        return None
    env = os.environ.copy()
    env.setdefault("PGCONNECT_TIMEOUT", "3")
    run = subprocess.run(
        ["psql", url, "-Atc", "select item_id from horsegpt.roadmap_items where status = 'DONE_LIVE'"],
        capture_output=True, text=True, env=env,
    )
    if run.returncode:
        return None
    return {line.strip() for line in run.stdout.splitlines() if line.strip()}


def schema_problems(idx: dict, items: list[dict]) -> list[str]:
    bad: list[str] = []
    if not idx.get("files"):
        bad.append("roadmap.yaml files list is empty")
    ids = [str(i.get("id") or "") for i in items]
    for item_id, n in Counter(ids).items():
        if n > 1:
            bad.append(f"duplicate id {item_id}")
    orders = [i.get("order") for i in items]
    for order, n in Counter(orders).items():
        if n > 1:
            bad.append(f"duplicate order {order}")
    by_id = {str(i.get("id")): i for i in items}
    lanes = set(idx.get("lanes") or LANES)
    for raw in items:
        item_id = str(raw.get("id") or "?")
        for field in NEED:
            if raw.get(field) in (None, ""):
                bad.append(f"{item_id}: missing {field}")
        kind = raw.get("kind")
        if kind not in {"epic", "story"}:
            bad.append(f"{item_id}: kind must be epic or story")
        if kind == "epic" and not EPIC_ID.match(item_id):
            bad.append(f"{item_id}: epic id is not E-<phase>-<nn>")
        if kind == "story" and not STORY_ID.match(item_id):
            bad.append(f"{item_id}: story id is not S-<phase>-<nn>-<nn>")
        if kind == "story":
            parent = raw.get("parent")
            if not parent:
                bad.append(f"{item_id}: story missing parent")
            elif parent not in by_id:
                bad.append(f"{item_id}: parent {parent} is not on the roadmap")
            elif by_id[parent].get("kind") != "epic":
                bad.append(f"{item_id}: parent {parent} is not an epic")
        if kind == "epic" and raw.get("parent"):
            bad.append(f"{item_id}: epic must not have a parent")
        if not isinstance(raw.get("order"), int) or int(raw.get("order") or 0) < 1:
            bad.append(f"{item_id}: order must be a positive integer")
        lane = raw.get("lane")
        if lane not in lanes:
            bad.append(f"{item_id}: lane {lane} is not a known lane")
        group = str(raw.get("parallel_group") or "")
        if not GROUP.match(group):
            bad.append(f"{item_id}: parallel_group {group} is not valid")
        status, state = raw.get("status"), raw.get("state")
        if status not in STATUSES:
            bad.append(f"{item_id}: status {status} is not valid")
        if state not in STATES:
            bad.append(f"{item_id}: state {state} is not valid")
        elif status not in STATE_OK.get(str(state), set()):
            bad.append(f"{item_id}: state {state} cannot pair with status {status}")
        blob = f"{status} {state}".lower()
        if "park" in blob:
            bad.append(f"{item_id}: parked items are not allowed")
        if kind == "epic" and status == "doing":
            bad.append(f"{item_id}: epics never count as doing")
    by_lane: dict[str, list[int]] = defaultdict(list)
    for raw in items:
        if isinstance(raw.get("order"), int):
            by_lane[str(raw.get("lane"))].append(int(raw["order"]))
    for lane, values in by_lane.items():
        ordered = sorted(values)
        if ordered != sorted(set(ordered)):
            bad.append(f"lane {lane}: duplicate order")
        if any(nxt <= cur for cur, nxt in zip(ordered, ordered[1:], strict=False)):
            bad.append(f"lane {lane}: order is not strictly increasing")
    return bad


def live_problems(items: list[dict]) -> list[str]:
    done_live = live_done_live()
    source = "live"
    if done_live is None:
        done_live = seed_done_live()
        source = "seed"
    by_id = {str(i.get("id")): i for i in items}
    bad = []
    for item_id in sorted(done_live):
        raw = by_id.get(item_id)
        if raw is None:
            bad.append(f"{source} DONE_LIVE {item_id} is missing from YAML")
        elif raw.get("status") != "done" or raw.get("state") != "live":
            bad.append(f"{item_id}: {source} DONE_LIVE but YAML is {raw.get('status')}/{raw.get('state')}")
    return bad


def problems() -> list[str]:
    try:
        idx, items = load_items()
    except (OSError, yaml.YAMLError) as err:
        return [str(err)]
    bad = schema_problems(idx, items)
    bad += live_problems(items)
    bad += parity.problems()
    parked = [i.get("id") for i in items if "park" in f"{i.get('status')} {i.get('state')}".lower()]
    if parked:
        bad.append("parked YAML items: " + ", ".join(str(x) for x in parked))
    return bad


def main() -> int:
    bad = problems()
    for line in bad:
        print(line)
    try:
        _, items = load_items()
    except (OSError, yaml.YAMLError):
        items = []
    print(
        f"roadmap yaml: {len(items)} items, "
        f"{sum(1 for i in items if i.get('kind') == 'epic')} epics, "
        f"{sum(1 for i in items if i.get('kind') == 'story')} stories, "
        f"{sum(1 for i in items if i.get('status') == 'done' and i.get('state') == 'live')} done/live, "
        f"{len(bad)} problem(s)"
    )
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
