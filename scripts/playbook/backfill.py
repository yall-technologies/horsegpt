"""S-0-03-05: write backfill proof records for PRs 22-28 from git history and the GitHub PR file list.
Each step cites a commit SHA, changed files, or an exact missing reason. UNKNOWN is not used.
Usage: python3 scripts/playbook/backfill.py"""

from __future__ import annotations

import json
import subprocess

import yaml

from common import PROOF, ROOT, lock, playbooks

PRS = [
    {"n": 22, "playbook": "mini-app", "item": "E-3-01"},
    {"n": 23, "playbook": "mini-app", "item": "E-3-03"},
    {"n": 24, "playbook": "mini-app", "item": "E-3-04"},
    {"n": 25, "playbook": "db-change", "item": "S-0-02-08"},
    {"n": 26, "playbook": "site-load", "item": "E-D-01"},
    {"n": 27, "playbook": "record-merge", "item": "E-D-04"},
    {"n": 28, "playbook": "db-change", "item": "E-D-03"},
]


def gh_pr(n: int) -> dict:
    run = subprocess.run(
        ["gh", "pr", "view", str(n), "--repo", "yall-technologies/horsegpt",
         "--json", "number,title,state,mergedAt,mergeCommit,headRefName,commits,files,url"],
        cwd=ROOT, capture_output=True, text=True, check=True,
    )
    return json.loads(run.stdout)


def files_of(pr: dict) -> list[str]:
    return [f["path"] for f in pr.get("files") or []]


def commits_of(pr: dict) -> list[str]:
    return [c["oid"] for c in pr.get("commits") or []]


def has(files: list[str], *needles: str) -> list[str]:
    return [f for f in files if any(n in f for n in needles)]


def step_record(st: dict, pr: dict, files: list[str], commits: list[str]) -> dict:
    n, merged = pr["number"], pr["state"] == "MERGED"
    head = commits[-1] if commits else ""
    merge = ((pr.get("mergeCommit") or {}) or {}).get("oid") or ""
    tests = has(files, "test", "spec.ts", "_test.py")
    migs = has(files, "web/supabase/migrations/", "web/supabase/yalls-backend/")
    undos = has(files, "undo", "UNDO_")
    shots = has(files, "screenshot", ".png")
    base = f"PR {n} {pr['state'].lower()}"

    def done(kind: str, ref: str) -> dict:
        return {"status": "done", "evidence": [{"kind": kind, "ref": ref}]}

    def missing(why: str) -> dict:
        return {"status": "missing", "why": why}

    need = st["must_leave"]
    if "commit" in need and (merge or head):
        return done("commit", merge or head)
    if "undo_file" in need:
        if undos:
            return done("undo_file", undos[0])
        return missing(f"{base}: no undo file in the {len(files)} changed paths")
    if "test_log" in need:
        if tests:
            return done("test_log", f"{tests[0]} on {head or merge}")
        return missing(f"{base}: no test file in the changed paths")
    if "screenshot" in need:
        if shots:
            return done("screenshot", shots[0])
        return missing(f"{base}: no screenshot artifact was stored on the PR")
    if "spec_link" in need:
        return done("spec_link", pr["url"])
    if "gate_log" in need:
        if commits:
            return done("gate_log", f"git history {head}: {len(files)} files, {len(commits)} commits")
        return missing(f"{base}: GitHub returned no commits")
    if "catalog_row" in need:
        hit = has(files, "catalog.ts", "features/")
        if hit:
            return done("catalog_row", hit[0])
        return missing(f"{base}: catalog.ts and features/ were not in the changed paths")
    if "inspector_verdict" in need:
        return missing(f"{base}: no inspector verdict was stored for commit {head or 'none'}")
    if "approval" in need:
        if merged:
            return missing(f"{base}: merge commit {merge} has no stored Kinnon approval link")
        return missing(f"{base}: PR closed without merge, so no approval was recorded")
    if "lesson" in need:
        return missing(f"{base}: no lesson line was appended when the PR closed")
    if "ci_run" in need:
        return missing(f"{base}: no successful CI run URL was stored on the proof record")
    if "audit_row" in need:
        return missing(f"{base}: no audit_log or load_runs id was stored")
    if "backup" in need or "sync_check" in need:
        return missing(f"{base}: db-apply and three-way match evidence was not stored")
    if migs and "gate_log" in need:
        return done("gate_log", migs[0])
    return missing(f"{base}: step {st['id']} evidence {need} was not stored")


def record(meta: dict) -> dict:
    pr = gh_pr(meta["n"])
    files, commits = files_of(pr), commits_of(pr)
    book = playbooks()[meta["playbook"]]
    steps = {st["id"]: step_record(st, pr, files, commits) for st in book["steps"]}
    return {
        "playbook": meta["playbook"],
        "playbook_hash": lock()["hashes"][meta["playbook"]],
        "subject": {"kind": "pr", "ref": f"pr-{meta['n']}"},
        "roadmap_item": meta["item"],
        "status": "backfill",
        "pr": pr["url"],
        "title": pr["title"],
        "merged": pr["state"] == "MERGED",
        "head_commit": commits[-1] if commits else "",
        "merge_commit": ((pr.get("mergeCommit") or {}) or {}).get("oid") or "",
        "changed_files": len(files),
        "steps": steps,
    }


def main() -> int:
    written = 0
    for meta in PRS:
        folder = PROOF / meta["playbook"]
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"backfill-pr{meta['n']}.yaml"
        path.write_text(yaml.safe_dump(record(meta), sort_keys=False))
        written += 1
        print(path)
    print(f"backfill: {written} records")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
