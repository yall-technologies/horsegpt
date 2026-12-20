"""Order law (Kinnon, Dec 19 18:06): work is refused unless it names a roadmap item that is next in order.
Reads horsegpt.roadmap_items. Each lane is its own queue. Allowed in a lane: an item that is ACTIVE_BRANCH;
or the lowest-order item not DONE_LIVE and not PARKED; or an item sharing a parallel_group with one of those.
At most 3 ACTIVE_BRANCH stories at once (the 3-session rule)."""

from __future__ import annotations

import os
import re
import subprocess
from urllib.parse import urlparse

from common import ROOT

LAST = 10**9
MAX_DOING = 3
SEED = ROOT / "web" / "supabase" / "migrations" / "20261220073000_horsegpt_roadmap_items.sql"
LANE = re.compile(r"lane=([a-z]+)")
GROUP = re.compile(r"parallel_group=([A-Za-z0-9_-]+)")
DONE = {"DONE_LIVE"}
DOING = {"ACTIVE_BRANCH"}
SKIP = {"PARKED"}
STATUSES = "IDEA_BACKLOG|APPROVED_FOR_BUILD|ACTIVE_BRANCH|GATE_VERIFIED|DONE_LIVE|PARKED"
ROW = re.compile(
    r"\('([^']+)',\s*'(epic|story)',\s*(?:'([^']*)'|null),\s*(\d+),\s*'[^']*',\s*'((?:\\'|[^'])*)',\s*"
    r"'((?:\\'|[^'])*)',\s*'[^']*',\s*'(" + STATUSES + r")'"
)


def _lane_of(spec: str) -> str:
    m = LANE.search(spec or "")
    return m.group(1) if m else ""


def _group_of(spec: str) -> str:
    m = GROUP.search(spec or "")
    return m.group(1) if m else ""


def local_db_url() -> str:
    """Use DATABASE_URL only when it points at this machine. Never the live database."""
    url = os.environ.get("DATABASE_URL") or os.environ.get("DB_URL") or ""
    host = (urlparse(url).hostname or "").lower()
    return url if host in {"localhost", "127.0.0.1", "::1"} else ""


def _from_db(url: str) -> list[dict]:
    sql = (
        "select item_id, kind, coalesce(parent_id,''), sequence_order, spec, status "
        "from horsegpt.roadmap_items order by sequence_order, item_id"
    )
    run = subprocess.run(
        ["psql", url, "-At", "-F", "\t", "-v", "ON_ERROR_STOP=1", "-c", sql],
        capture_output=True, text=True,
    )
    if run.returncode:
        raise RuntimeError(run.stderr.strip() or "roadmap_items query failed")
    out = []
    for line in run.stdout.splitlines():
        item_id, kind, parent, order, spec, status = line.split("\t")
        out.append({
            "id": item_id, "kind": kind, "parent": parent, "order": int(order),
            "lane": _lane_of(spec), "parallel_group": _group_of(spec), "status": status, "spec": spec,
        })
    return out


def _from_seed() -> list[dict]:
    if not SEED.exists():
        return []
    out = []
    for m in ROW.finditer(SEED.read_text()):
        item_id, kind, parent, order, title, spec, status = m.groups()
        out.append({
            "id": item_id, "kind": kind, "parent": parent or "", "order": int(order),
            "lane": _lane_of(spec), "parallel_group": _group_of(spec), "status": status, "spec": spec,
            "title": title.replace("\\'", "'"),
        })
    return sorted(out, key=lambda i: i.get("order", LAST))


def items() -> list[dict]:
    url = local_db_url()
    if url:
        try:
            rows = _from_db(url)
            if rows:
                return rows
        except RuntimeError as err:
            print(f"order: local database read failed ({err}); falling back to the seed in git")
    return _from_seed()


def allowed_in(rows: list[dict], lane: str) -> set[str]:
    mine = [i for i in rows if i.get("lane") == lane and i.get("status") not in DONE | SKIP
            and i.get("kind", "story") == "story"]
    heads = [i for i in mine if i.get("status") in DOING] + mine[:1]
    groups = {i.get("parallel_group") for i in heads if i.get("parallel_group")}
    return {i["id"] for i in heads} | {i["id"] for i in mine if i.get("parallel_group") in groups}


def order_problem(item: str | None, _lane: str | None = None) -> str | None:
    rows = items()
    if not rows:
        return "roadmap_items is empty; load the roadmap before merging"
    if not item:
        return "no roadmap_item named; every PR, change file and load must name its roadmap item"
    found = next((i for i in rows if i["id"] == item), None)
    if found is None:
        return f"roadmap item {item} is not on the roadmap list (add it with the roadmap-change playbook first)"
    doing = [i["id"] for i in rows if i.get("status") in DOING and i.get("kind") == "story"]
    if len(doing) > MAX_DOING:
        return f"{len(doing)} roadmap items are doing at once ({doing}); the rule is at most {MAX_DOING}"
    if found.get("kind") == "epic":
        kids = [i["id"] for i in rows if i.get("parent") == item and i.get("kind") == "story"]
        ok = set()
        for kid in kids:
            child = next(i for i in rows if i["id"] == kid)
            ok |= allowed_in(rows, child.get("lane", ""))
        if not (set(kids) & ok) and item not in allowed_in(rows, found.get("lane", "")):
            return f"epic {item} has no story that is next in order"
        return None
    ok = allowed_in(rows, found.get("lane", ""))
    if item not in ok:
        return f"roadmap item {item} is not next in its lane {found.get('lane')} (allowed now: {sorted(ok)})"
    return None
