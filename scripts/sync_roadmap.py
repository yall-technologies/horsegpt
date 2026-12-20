"""Sync .blueprint/roadmap YAML into horsegpt.roadmap_items.

  python3 scripts/sync_roadmap.py --check     dry-run drift report (exit 1 on drift)
  python3 scripts/sync_roadmap.py --apply     write catalog fields, then re-check

Never writes DONE_LIVE verification columns: schema_migrated, ui_wired, e2e_tested,
gate_sh_passed, prod_sha_verified, live_commit_sha. A DONE_LIVE status stays DONE_LIVE.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

import roadmap_yaml as road

PROTECTED = (
    "schema_migrated", "ui_wired", "e2e_tested", "gate_sh_passed", "prod_sha_verified", "live_commit_sha",
)
CATALOG = ("kind", "parent_id", "sequence_order", "pillar", "title", "spec")
CITATION = "git-tag:archive/blueprint/roadmap-20261219"
COLS = (
    "item_id", "kind", "parent_id", "sequence_order", "pillar", "title", "spec", "source_citation", "status",
    *PROTECTED,
)


def spec_of(raw: dict) -> str:
    parts = []
    if raw.get("app"):
        parts.append(f"app={raw['app']}")
    parts.append(f"lane={raw.get('lane') or ''}")
    if raw.get("owner"):
        parts.append(f"owner={raw['owner']}")
    if raw.get("playbook"):
        parts.append(f"playbook={raw['playbook']}")
    return " | ".join(parts)


def insert_status(raw: dict) -> str:
    if raw.get("status") == "done":
        return "APPROVED_FOR_BUILD"
    if raw.get("state") == "not_started":
        return "IDEA_BACKLOG"
    return "APPROVED_FOR_BUILD"


def desired_rows() -> list[dict]:
    _, items = road.load_items()
    out = []
    for raw in items:
        out.append({
            "item_id": str(raw["id"]),
            "kind": raw["kind"],
            "parent_id": raw.get("parent") or None,
            "sequence_order": int(raw["order"]),
            "pillar": str(raw.get("phase") or ""),
            "title": str(raw["title"]),
            "spec": spec_of(raw),
            "source_citation": CITATION,
            "yaml_status": raw.get("status"),
            "yaml_state": raw.get("state"),
            "insert_status": insert_status(raw),
        })
    return sorted(out, key=lambda r: (r["sequence_order"], r["item_id"]))


def catalog_diff(want: dict, got: dict) -> list[str]:
    bad = []
    for key in CATALOG:
        left, right = want.get(key), got.get(key)
        if key == "parent_id":
            left, right = left or None, right or None
        if left != right:
            bad.append(f"{want['item_id']}: {key} yaml={left!r} db={right!r}")
    return bad


def drift(want: list[dict], have: list[dict]) -> tuple[list[str], list[str]]:
    by_id = {r["item_id"]: r for r in have}
    want_ids = {r["item_id"] for r in want}
    bad: list[str] = []
    pending: list[str] = []
    for row in want:
        got = by_id.get(row["item_id"])
        if got is None:
            bad.append(f"missing in database: {row['item_id']}")
            continue
        bad += catalog_diff(row, got)
        if got.get("status") == "DONE_LIVE" and (row["yaml_status"] != "done" or row["yaml_state"] != "live"):
            bad.append(f"{row['item_id']}: database DONE_LIVE but YAML is {row['yaml_status']}/{row['yaml_state']}")
        if row["yaml_status"] == "done" and row["yaml_state"] == "live" and got.get("status") != "DONE_LIVE":
            pending.append(
                f"{row['item_id']}: YAML done/live; database status {got.get('status')} waits for the DONE_LIVE gates"
            )
    for item_id in sorted(set(by_id) - want_ids):
        bad.append(f"extra in database: {item_id}")
    return bad, pending


def plan(want: list[dict], have: list[dict]) -> dict:
    by_id = {r["item_id"]: r for r in have}
    inserts, updates, skipped = [], [], []
    for row in want:
        got = by_id.get(row["item_id"])
        if got is None:
            inserts.append(row)
            continue
        changes = {k: row[k] for k in CATALOG if (row.get(k) or None) != (got.get(k) or None)}
        if got.get("status") == "DONE_LIVE":
            skipped.append(row["item_id"])
        if changes:
            updates.append({
                "item_id": row["item_id"], "changes": changes,
                "keep_done_live": got.get("status") == "DONE_LIVE",
            })
    return {"inserts": inserts, "updates": updates, "protected_done_live": skipped}


def apply_plan(want: list[dict], have: list[dict]) -> list[dict]:
    """Return the table after an in-memory apply. Used by unit tests and --apply --memory."""
    by_id = {r["item_id"]: dict(r) for r in have}
    for row in want:
        got = by_id.get(row["item_id"])
        if got is None:
            fresh = {k: row[k] for k in ("item_id", *CATALOG, "source_citation")}
            fresh["status"] = row["insert_status"]
            for key in PROTECTED:
                fresh[key] = False if key != "live_commit_sha" else None
            by_id[row["item_id"]] = fresh
            continue
        for key in CATALOG:
            got[key] = row[key]
        if got.get("status") != "DONE_LIVE":
            pass  # status stays as the tracker recorded it; YAML never promotes DONE_LIVE
    return [by_id[k] for k in sorted(by_id)]


def db_url() -> str:
    for key in ("SUPABASE_DB_URL", "DATABASE_URL", "DB_URL", "SUPABASE_DB_URL_READONLY"):
        url = (os.environ.get(key) or "").strip()
        if url:
            return url
    return ""


def load_db(url: str) -> list[dict]:
    sql = (
        "select item_id, kind, coalesce(parent_id,''), sequence_order, pillar, title, spec, "
        "source_citation, status, schema_migrated, ui_wired, e2e_tested, gate_sh_passed, "
        "prod_sha_verified, coalesce(live_commit_sha,'') from horsegpt.roadmap_items "
        "order by sequence_order, item_id"
    )
    run = subprocess.run(
        ["psql", url, "-At", "-F", "\t", "-v", "ON_ERROR_STOP=1", "-c", sql],
        capture_output=True, text=True,
    )
    if run.returncode:
        raise SystemExit(run.stderr.strip() or "roadmap_items query failed")
    rows = []
    for line in run.stdout.splitlines():
        vals = line.split("\t")
        row = dict(zip(COLS, vals, strict=True))
        row["parent_id"] = row["parent_id"] or None
        row["sequence_order"] = int(row["sequence_order"])
        for key in PROTECTED:
            if key == "live_commit_sha":
                row[key] = row[key] or None
            else:
                row[key] = row[key] in {"t", "true", "True"}
        rows.append(row)
    return rows


def apply_db(url: str, want: list[dict], have: list[dict]) -> None:
    planned = plan(want, have)
    payload = json.dumps({"inserts": planned["inserts"], "updates": planned["updates"]})
    env = os.environ.copy()
    env["DATABASE_URL"] = url
    script = Path(__file__).resolve().parents[1] / "web" / "scripts" / "sync-roadmap-apply.mjs"
    run = subprocess.run(
        ["node", str(script)],
        input=payload, capture_output=True, text=True, env=env,
        cwd=str(script.parent.parent),
    )
    if run.returncode:
        raise SystemExit((run.stderr or run.stdout).strip() or "roadmap sync apply failed")


def load_json(path: str) -> list[dict]:
    data = json.loads(Path(path).read_text())
    return data["items"] if isinstance(data, dict) else data


def report(mode: str, want: list[dict], have: list[dict]) -> int:
    planned = plan(want, have)
    problems, pending = drift(want, have)
    print(
        f"sync_roadmap {mode}: yaml {len(want)} db {len(have)} "
        f"inserts {len(planned['inserts'])} updates {len(planned['updates'])} "
        f"protected_done_live {len(planned['protected_done_live'])} "
        f"drift {len(problems)} pending_live {len(pending)}"
    )
    for line in problems + pending:
        print(line)
    return 1 if problems else 0


def main_with(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--apply", action="store_true")
    ap.add_argument("--fixture", default="", help="JSON table snapshot for offline runs")
    ap.add_argument("--write-fixture", default="", help="write the post-apply snapshot (offline --apply)")
    args = ap.parse_args(argv)
    want = desired_rows()
    if args.fixture:
        have = load_json(args.fixture)
        if args.apply:
            have = apply_plan(want, have)
            if args.write_fixture:
                Path(args.write_fixture).write_text(json.dumps({"items": have}, indent=2) + "\n")
        return report("apply" if args.apply else "check", want, have)
    url = db_url()
    if not url:
        raise SystemExit("sync_roadmap needs DATABASE_URL, SUPABASE_DB_URL or --fixture")
    have = load_db(url)
    if args.apply:
        apply_db(url, want, have)
        have = load_db(url)
    return report("apply" if args.apply else "check", want, have)


def main() -> int:
    return main_with()


if __name__ == "__main__":
    sys.exit(main())
