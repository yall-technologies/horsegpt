"""Rule PB-3: a PR whose files trigger a playbook carries a complete proof record for it, and names the roadmap item
it serves, which must be next in order (Kinnon, Dec 19 18:06: nothing added unless it is on the list, in order).
A record lives at .blueprint/proof/<playbook>/<branch-slug>.yaml:
  playbook: mini-app
  playbook_hash: <hash from lock.yaml>
  subject: { kind: pr, ref: <branch> }
  roadmap_item: S-3-02-04
  steps:
    MA-1: { status: done, evidence: [{ kind: gate_log, ref: gate-logs/2026-12-19-x.txt }] }
    MA-10: { status: na, why: "the PR has no database change file" }
Steps marked after_merge or runtime are proven later in horsegpt.proof_runs (proof_sync.py).
Usage: python3 scripts/playbook/proof_check.py [--base origin/main] [--branch NAME] [--report]"""

import argparse
import fnmatch
import subprocess
import sys

from common import PRE_RUN, PROOF, ROOT, load_yaml, lock, playbooks, slug, template
from order import order_problem


def changed(base: str) -> list[str]:
    out = subprocess.run(["git", "diff", "--name-only", f"{base}...HEAD"], cwd=ROOT, capture_output=True, text=True)
    return [line for line in out.stdout.splitlines() if line]


def triggered(files: list[str]) -> list[str]:
    hit = []
    for pid, book in playbooks().items():
        pats = (book.get("triggers") or {}).get("paths") or []
        if any(fnmatch.fnmatch(f, p) for f in files for p in pats):
            hit.append(pid)
    return hit


def step_problems(pid: str, record: dict, kinds: dict) -> list[str]:
    out, book = [], playbooks()[pid]
    if record.get("playbook_hash") != lock().get("hashes", {}).get(pid):
        out.append(f"{pid}: playbook_hash is not the locked version")
    steps = record.get("steps") or {}
    for st in book["steps"]:
        if st["when"] not in PRE_RUN:
            continue
        got = steps.get(st["id"]) or {}
        status = got.get("status", "missing")
        if status == "na":
            if st["may_skip"] is False or got.get("why") != st["may_skip"]:
                out.append(f"{pid} {st['id']}: may not be skipped (allowed reason: {st['may_skip']})")
            continue
        if status != "done":
            out.append(f"{pid} {st['id']} {st['name'][:70]}: {status}")
            continue
        ev = got.get("evidence") or []
        have = {e.get("kind") for e in ev if e.get("ref")}
        for need in st["must_leave"]:
            if need not in have:
                out.append(f"{pid} {st['id']}: no {need} evidence")
        for e in ev:
            if e.get("kind") not in kinds:
                out.append(f"{pid} {st['id']}: unknown evidence kind {e.get('kind')}")
            if e.get("kind") == "inspector_verdict" and "VERIFIED" not in str(e.get("verdict", "")):
                out.append(f"{pid} {st['id']}: inspector verdict must say VERIFIED")
    return out


def check_branch(branch: str, files: list[str]) -> list[str]:
    kinds = template()["evidence_kinds"]
    probs = []
    for pid in triggered(files):
        path = PROOF / pid / f"{slug(branch)}.yaml"
        if not path.exists():
            probs.append(f"{pid}: no proof record at {path.relative_to(ROOT)}")
            continue
        record = load_yaml(path)
        probs += step_problems(pid, record, kinds)
        why = order_problem(record.get("roadmap_item"))
        if why:
            probs.append(f"{pid}: {why}")
    return probs


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="origin/main")
    ap.add_argument("--branch", default=subprocess.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=ROOT,
                                                       capture_output=True, text=True).stdout.strip())
    a = ap.parse_args()
    files = changed(a.base)
    probs = check_branch(a.branch, files)
    for p in probs:
        print(p)
    print(f"proof: branch {a.branch}, {len(files)} files, playbooks {triggered(files)}, {len(probs)} problems")
    return 1 if probs else 0


if __name__ == "__main__":
    sys.exit(main())
