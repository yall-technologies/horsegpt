"""Order gate: a PR, apply or load may name only the next roadmap story, unless Kinnon approved an override.

Reads .blueprint/roadmap/*.yaml. A story may run when it is doing, the lowest-order story in its
lane that is not done, or shares a parallel_group with one of those. DONE_LIVE / YAML done items
cannot be named again unless an approved override is present.

  python3 scripts/roadmap_order_gate.py --item S-0-04-03
  python3 scripts/roadmap_order_gate.py --item S-0-04-05 --override-approved --override-reason "Kinnon yes"
"""

from __future__ import annotations

import argparse
import os
import sys

import roadmap_yaml as road

DONE = {"done"}
DOING = {"doing"}


def stories(items: list[dict] | None = None) -> list[dict]:
    if items is None:
        _, items = road.load_items()
    rows = [i for i in items if i.get("kind") == "story"]
    return sorted(rows, key=lambda i: (int(i.get("order") or 0), str(i.get("id"))))


def allowed_in(rows: list[dict], lane: str) -> set[str]:
    mine = [i for i in rows if i.get("lane") == lane and i.get("status") not in DONE]
    heads = [i for i in mine if i.get("status") in DOING] + mine[:1]
    # lane-* names the queue itself; only wave-* groups run in parallel with the head.
    groups = {
        i.get("parallel_group") for i in heads
        if str(i.get("parallel_group") or "").startswith("wave-")
    }
    return {str(i["id"]) for i in heads} | {
        str(i["id"]) for i in mine if i.get("parallel_group") in groups
    }


def declared_ids(cli_items: list[str]) -> list[str]:
    found = [x.strip() for x in cli_items if x.strip()]
    for key in ("ROADMAP_ITEM", "ROADMAP_ITEMS"):
        raw = (os.environ.get(key) or "").strip()
        if raw:
            found += [p.strip() for p in raw.replace(";", ",").split(",") if p.strip()]
    if not [x.strip() for x in cli_items if x.strip()]:
        branch = (os.environ.get("GITHUB_HEAD_REF") or os.environ.get("BRANCH_NAME") or "").strip()
        if branch:
            found += ids_from_branch(branch)
    # keep order, drop duplicates
    out: list[str] = []
    for item in found:
        if item not in out:
            out.append(item)
    return out


def ids_from_branch(branch: str) -> list[str]:
    text = branch.lower().replace("_", "-")
    hits = []
    _, items = road.load_items()
    for raw in items:
        if raw.get("kind") != "story":
            continue
        item_id = str(raw.get("id") or "")
        slug = item_id.lower()
        if slug and slug in text:
            hits.append(item_id)
    return hits


def override_ok(approved: bool, reason: str, approved_by: str) -> str | None:
    if not approved:
        return None
    if approved_by.strip().lower() != "kinnon":
        return "override needs approved_by=kinnon"
    if len(reason.strip()) < 8:
        return "override needs a reason of at least 8 letters"
    return ""


def problems(
    item_ids: list[str],
    rows: list[dict] | None = None,
    approved: bool = False,
    reason: str = "",
    approved_by: str = "",
) -> list[str]:
    rows = stories(rows)
    by_id = {str(i["id"]): i for i in rows}
    bad: list[str] = []
    if not item_ids:
        return ["no roadmap story id named; pass --item or ROADMAP_ITEM"]
    why = override_ok(approved, reason, approved_by)
    if why:
        bad.append(why)
        approved = False
    elif why == "":
        approved = True
    for item_id in item_ids:
        found = by_id.get(item_id)
        if found is None:
            bad.append(f"unknown story id {item_id}")
            continue
        if found.get("status") in DONE and not approved:
            bad.append(f"{item_id} is already done/live; naming it again needs an approved override")
            continue
        ok = allowed_in(rows, str(found.get("lane") or ""))
        if item_id not in ok and not approved:
            bad.append(
                f"{item_id} is not next in lane {found.get('lane')} (allowed now: {sorted(ok)})"
            )
    return bad


def main_with(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--item", action="append", default=[])
    ap.add_argument("--override-approved", action="store_true")
    ap.add_argument("--override-reason", default="")
    ap.add_argument("--override-approved-by", default="")
    args = ap.parse_args(argv)
    ids = declared_ids(args.item)
    bad = problems(
        ids,
        approved=args.override_approved,
        reason=args.override_reason,
        approved_by=args.override_approved_by or ("kinnon" if args.override_approved else ""),
    )
    for line in bad:
        print(line)
    print(f"roadmap order gate: {len(ids)} id(s), {len(bad)} problem(s)")
    return 1 if bad else 0


def main() -> int:
    return main_with()


if __name__ == "__main__":
    sys.exit(main())
