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
import re
import subprocess
import sys

from common import PRE_RUN, PROOF, ROOT, load_yaml, lock, path_match, playbooks, slug, template
from order import order_problem


def changed(base: str) -> list[str]:
    files = names(f"{base}...HEAD")
    if files is None:
        sys.exit(f"proof: git can't compare {base} with HEAD; fetch the base branch with full history")
    return sorted(files)


def triggered(files: list[str]) -> list[str]:
    hit = []
    for pid, book in playbooks().items():
        pats = (book.get("triggers") or {}).get("paths") or []
        if any(path_match(f, p) for f in files for p in pats):
            hit.append(pid)
    return hit


PROOF_ONLY = (".blueprint/proof/", ".blueprint/lessons/")
NA_FACTS = {  # skip reasons the machine can check against the PR's files
    "the PR has no database change file":
        lambda files: not any(f.startswith("web/supabase/migrations/") for f in files),
}


def git(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)


def names(*diff: str) -> set[str] | None:
    """File names a git diff touches (NUL-separated, renames as delete + add); None when git can't read the refs."""
    r = git("diff", "--name-only", "-z", "--no-renames", *diff)
    return None if r.returncode else {f for f in r.stdout.split("\0") if f}


def merge_base(a: str, b: str) -> str | None:
    r = git("merge-base", a, b)
    return r.stdout.strip() if r.returncode == 0 and r.stdout.strip() else None


def verdict_problem(text: str, base: str = "origin/main") -> str | None:
    """The verdict must read 'VERIFIED for commit <sha>' for HEAD, or for an ancestor followed only by proof files.
    Files that changed after <sha> only because the base branch was merged in don't count. A file counts when it is
    one of the PR's own changes now (base...HEAD) or was one at the inspected commit (base...sha), so a merge of main
    (or CI's merge commit) keeps the verdict, while an edit, add, delete or revert of the PR's own files voids it,
    and so does a merge that keeps old copies of files main changed, including the PR's own files (main changed one
    of them, yet HEAD still holds the inspected copy: main's change was dropped, by -s ours or a one-sided conflict)."""
    m = re.match(r"^VERIFIED for commit ([0-9a-f]{7,40})\b", text.strip())
    if not m:
        return "inspector verdict must start with 'VERIFIED for commit <sha>'"
    sha = m[1]
    if git("merge-base", "--is-ancestor", sha, "HEAD").returncode != 0:
        return f"inspector verdict names commit {sha}, which is not in this branch"
    now, then, later = names(f"{base}...HEAD"), names(f"{base}...{sha}"), names(sha, "HEAD")
    if now is None or then is None or later is None:
        return f"could not compare the inspected commit {sha} with {base}; check the base branch"
    if any(not f.startswith(PROOF_ONLY) for f in later & (now | then)):
        return f"code changed after the inspected commit {sha}; run the inspector again"
    if any(not f.startswith(PROOF_ONLY) for f in now - then):  # a merge that kept old copies of main's files
        return f"the branch now differs from {base} in files it didn't change at {sha}; merge {base} again cleanly"
    mb_then, mb_now = merge_base(base, sha), merge_base(base, "HEAD")
    main_moved = names(mb_then, mb_now) if mb_then and mb_now else None
    if main_moved is None:
        return f"could not find where {sha} and HEAD branch off {base}; check the base branch"
    if any(not f.startswith(PROOF_ONLY) for f in (main_moved & then) - later):  # main's edit to a PR file dropped
        return f"a merge dropped {base}'s changes to this PR's files; merge {base} again cleanly"
    return None


def uncovered(files: list[str]) -> list[str]:
    """Every changed file must fall under some playbook (proof and lessons files excepted)."""
    pats = [p for b in playbooks().values() for p in (b.get("triggers") or {}).get("paths") or []]
    return [f for f in files if not f.startswith(PROOF_ONLY) and not any(path_match(f, p) for p in pats)]


def step_problems(pid: str, record: dict, kinds: dict, files: list[str], base: str = "origin/main") -> list[str]:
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
            elif st["may_skip"] in NA_FACTS and not NA_FACTS[st["may_skip"]](files):
                out.append(f"{pid} {st['id']}: skipped as '{st['may_skip']}', but the PR's files say otherwise")
            continue
        if status != "done":
            # Proof stays open until the inspector and Kinnon grade it. The builder cannot self-grade
            # those steps, so a missing inspector or approval step is a listed gap, not a builder miss.
            if st["who"] in ("inspector", "kinnon") and status in ("missing", "unknown"):
                print(f"OPEN GAP {pid} {st['id']} {st['name'][:70]}: {status}")
                continue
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
            if e.get("kind") == "inspector_verdict" and (why := verdict_problem(str(e.get("verdict", "")), base)):
                out.append(f"{pid} {st['id']}: {why}")
    return out


def proof_file_problems(base: str, branch: str) -> list[str]:
    """Evidence is append-only: a proof file on the base branch never changes, and a PR adds only its own record
    (<playbook>/<branch>.yaml) or backfill records (<playbook>/backfill-*.yaml)."""
    out = []
    r = git("diff", "--name-status", "-z", "--no-renames", f"{base}...HEAD", "--", ".blueprint/proof")
    if r.returncode:
        return [f"proof: git can't compare {base} with HEAD"]
    fields = r.stdout.split("\0")
    for status, path in zip(fields[0::2], fields[1::2], strict=False):  # -z ends with a NUL
        name = path.rsplit("/", 1)[-1]
        if status[0] != "A":
            out.append(f"{path}: proof records are append-only; this PR changes or removes one ({status})")
        elif name != f"{slug(branch)}.yaml" and not name.startswith("backfill-"):
            out.append(f"{path}: a PR may add only its own record ({slug(branch)}.yaml) or backfill-* records")
    return out


def check_branch(branch: str, files: list[str], base: str = "origin/main") -> list[str]:
    kinds = template()["evidence_kinds"]
    gap = "no playbook covers this file (add its path to one through roadmap-change)"
    probs = proof_file_problems(base, branch) + [f"{f}: {gap}" for f in uncovered(files)]
    for pid in triggered(files):
        path = PROOF / pid / f"{slug(branch)}.yaml"
        if not path.exists():
            probs.append(f"{pid}: no proof record at {path.relative_to(ROOT)}")
            continue
        record = load_yaml(path)
        probs += step_problems(pid, record, kinds, files, base)
        why = order_problem(record.get("roadmap_item"), record.get("lane"))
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
    probs = check_branch(a.branch, files, a.base)
    for p in probs:
        print(p)
    print(f"proof: branch {a.branch}, {len(files)} files, playbooks {triggered(files)}, {len(probs)} problems")
    return 1 if probs else 0


if __name__ == "__main__":
    sys.exit(main())
