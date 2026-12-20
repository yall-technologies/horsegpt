"""Order law (Kinnon, Dec 19 18:06): work is refused unless it names a roadmap item that is next in order.
Reads horsegpt.roadmap_items from the live or CI database. Offline unit tests pass --fixture.
Never falls back to the seed SQL: a stale seed can name a story ACTIVE_BRANCH after live marked it DONE_LIVE."""

from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path

LAST = 10**9
MAX_DOING = 3
LANE = re.compile(r"lane=([a-z]+)")
GROUP = re.compile(r"parallel_group=([A-Za-z0-9_-]+)")
DONE = {"DONE_LIVE"}
DOING = {"ACTIVE_BRANCH"}
SKIP = {"PARKED"}
FIXTURE: str | None = None


class OrderError(Exception):
    pass


def _lane_of(spec: str) -> str:
    m = LANE.search(spec or "")
    return m.group(1) if m else ""


def _group_of(spec: str) -> str:
    m = GROUP.search(spec or "")
    return m.group(1) if m else ""


def db_url() -> str:
    """Live readonly first, then the owner URL, then the CI/local DATABASE_URL. Empty means no database."""
    for key in ("SUPABASE_DB_URL_READONLY", "SUPABASE_DB_URL", "DATABASE_URL", "DB_URL"):
        url = (os.environ.get(key) or "").strip()
        if url:
            return url
    return ""


def _row(item_id: str, kind: str, parent: str, order: int, spec: str, status: str) -> dict:
    return {
        "id": item_id, "kind": kind, "parent": parent, "order": int(order),
        "lane": _lane_of(spec), "parallel_group": _group_of(spec), "status": status, "spec": spec,
    }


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
        raise OrderError(run.stderr.strip() or "roadmap_items query failed")
    out = []
    for line in run.stdout.splitlines():
        item_id, kind, parent, order, spec, status = line.split("\t")
        out.append(_row(item_id, kind, parent, int(order), spec, status))
    return out


def _from_fixture(path: str) -> list[dict]:
    data = json.loads(Path(path).read_text())
    rows = data["items"] if isinstance(data, dict) else data
    out = []
    for raw in rows:
        spec = raw.get("spec") or f"lane={raw.get('lane', '')}"
        out.append(_row(raw["id"], raw.get("kind", "story"), raw.get("parent", ""),
                        int(raw.get("order", LAST)), spec, raw["status"]))
    return sorted(out, key=lambda i: i.get("order", LAST))


def items(fixture: str | None = None) -> list[dict]:
    path = fixture or FIXTURE or os.environ.get("PLAYBOOK_ORDER_FIXTURE") or ""
    if path:
        return _from_fixture(path)
    url = db_url()
    if not url:
        raise OrderError(
            "roadmap_items needs SUPABASE_DB_URL_READONLY, SUPABASE_DB_URL or DATABASE_URL; "
            "refusing to invent status from the seed SQL"
        )
    try:
        rows = _from_db(url)
    except OrderError:
        raise
    except Exception as err:
        raise OrderError(f"live roadmap_items cannot be reached: {err}") from err
    if not rows:
        raise OrderError("horsegpt.roadmap_items is empty; load the roadmap before merging")
    return rows


def allowed_in(rows: list[dict], lane: str) -> set[str]:
    mine = [i for i in rows if i.get("lane") == lane and i.get("status") not in DONE | SKIP
            and i.get("kind", "story") == "story"]
    heads = [i for i in mine if i.get("status") in DOING] + mine[:1]
    groups = {i.get("parallel_group") for i in heads if i.get("parallel_group")}
    return {i["id"] for i in heads} | {i["id"] for i in mine if i.get("parallel_group") in groups}


def order_problem(item: str | None, _lane: str | None = None) -> str | None:
    try:
        rows = items()
    except OrderError as err:
        return str(err)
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
