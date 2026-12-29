#!/usr/bin/env python3
"""Two separate questions for every check in saas_departments.yaml (tracker tab "SaaS Dept Audit"):
1. Is it finished across the whole app? The registry's state says so. proven needs a proof link; nothing else counts.
2. Does this pull request touch it? The PR's own new record, .blueprint/proof/<playbook>/<branch-slug>.yaml, says:
  saas_checks:
    SAAS-132: { status: tested, proof: https://github.com/yall-technologies/horsegpt/actions/runs/123/job/456 }
    SAAS-040: { status: reused, proof: .blueprint/proof/whole-app/SAAS-040/<the branch that proved it>.yaml }
    SAAS-055: { status: untouched, why: "no sale, price or checkout changes in this pull request" }
  saas_people: { built_by: session_..., reviewed_by: session_... }
  saas_commit: the commit the answers were made on; code changed after it makes them all stale
tested needs a green GitHub job of the kind that covers the check, run on this branch's current code. looked is for
checks no job covers: a proof file added here must say, on that check's own line, what was seen. untouched is refused
when the changed files are ones the check covers. reused is a kept proof of the whole app (saas_reuse.py): refused once
anything it covers changed, or its days ran out. A kept proof on main is never changed or removed. fail blocks.
No answer is called a pass, and looked is not Verified.
This repository is public: never write how a protection can be got past. Put that in the tracker and name its row.
Usage: python3 scripts/playbook/saas_checks.py [--base origin/main] [--branch NAME] [--list]"""

import argparse
import os
import re
import sys
import urllib.error
from collections import Counter, defaultdict
from functools import cache
from pathlib import Path

import yaml

from common import ROOT, load_yaml, slug
from proof_check import PROOF_ONLY, git, names
from saas_look import bare, is_open, read_look
from saas_loosen import package_changes, registry_cuts, rule_rows, settings, test_cuts, unsigned
from saas_proof import commit_problem, fetch, gate_ran, job_facts, load_strict, people_problem
from saas_reuse import (
    KEPT, RULES_NAME, added_problems, check_of, kept_ids, kept_problem, newest, reuse_problem, rule_problems, rules,
    words)
from saas_screens import download, screen_problems
from saas_signoff import merge_problems, signed, signoff_problems

REGISTRY = Path(__file__).with_name("saas_departments.yaml")  # main's copy judges, never the one being checked
BY_JOB = ("full", "part")
THIS_JOB = "gate"
PLAN_JOB = "plan"  # the database pipeline: it runs no checks itself, so it asks GitHub for the gate's
AFTER = "after"
STEPS = "STEPS"
STATUSES = ("tested", "looked", "reused", "untouched", "fail")
STATES = ("proven", "unfinished")
MIN_WHY = 20


def kind_of(check: dict, registry: dict) -> dict:
    """The jobs behind a check, and the folders they cover."""
    return registry["proof_jobs"].get(str(check.get("by") or "").split(" ")[0].rstrip(":;,")) or {}


def proof_problem(check: dict, kind: dict, proof, mixed: bool, on_branch, get=fetch) -> str | None:
    """Why a tested answer doesn't count. Where every job of a kind is needed, proof is a list of links."""
    if check["enforced"] not in BY_JOB:
        return "no job covers this; use looked, with what was seen"
    jobs, shown = kind.get("jobs") or {}, set()
    if list(jobs) == [THIS_JOB] and proof == "this job":
        here = os.environ.get("GITHUB_JOB")
        if here == THIS_JOB:
            return None  # GitHub needs the whole gate job green to merge, so these can't merge red
        if here == PLAN_JOB:
            return gate_ran(git("rev-parse", "HEAD").stdout.strip(), get)
    links = proof if isinstance(proof, list) else [proof]
    if not links:
        return "tested needs a job link"
    for link in links:
        try:
            got, why = job_facts(str(link or "").strip(), get)
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            return f"GitHub could not show that proof ({err})"
        if why:
            return why
        file = f".github/workflows/{jobs.get(got.get('name'))}"
        if got["path"] != file:
            return f"the job '{got.get('name')}' in {got['path']} doesn't cover this check (needs {', '.join(jobs)})"
        if mixed:
            return "the checks are changed here too, so their jobs can't prove this pull request's other work"
        if why := on_branch(str(got.get("head_sha"))):
            return why
        shown.add(got["name"])
    missing = set(jobs) - shown if kind.get("all") else set()
    return f"also needs {', '.join(sorted(missing))}" if missing else None


def rule_book(registry: dict) -> dict:
    """Main's rules for kept proofs. A book with a mistake in it lets nothing be reused."""
    return {} if rule_problems(rules(), {c["id"]: c for c in registry["checks"]}, BY_JOB) else rules()


def book_problems(record: dict, base: str, checks: list[dict]) -> list[str]:
    """This branch's own copy of those rules: an edit needs the inspector's signature, and no mistake may be in it."""
    edited = git("diff", "--quiet", f"{base}...HEAD", "--", RULES_NAME).returncode
    out = unsigned({RULES_NAME: "what makes a kept proof stale was changed"}, signed(record, base)) if edited else []
    mine = load_yaml(ROOT / RULES_NAME) if (ROOT / RULES_NAME).exists() else {}
    return out + rule_problems(mine, {c["id"]: c for c in checks}, BY_JOB)


def proven(registry: dict, base: str, book: dict) -> set[str]:
    """Proven across the app today: by a kept proof, or for a check GitHub tests, by the registry's state."""
    typed = {c["id"] for c in registry["checks"] if c["enforced"] in BY_JOB and c.get("state") == "proven"}
    return typed | {cid for cid in kept_ids(base) if kept_problem(cid, base, base, book)[1] is None}


def state_problems(registry: dict, files: set[str]) -> list[str]:
    """Whole-app states: proven only with a proof file, and unfinished ones block unless Kinnon allows them."""
    out = []
    for c in registry["checks"]:
        if c["dept"] == STEPS:
            continue
        state = c.get("state")
        if state not in STATES:
            out.append(f"{c['id']} {c['name']}: state must be one of {', '.join(STATES)}")
        elif state == "proven" and c["enforced"] not in BY_JOB:
            out.append(f"{c['id']} {c['name']}: its proof is kept in .blueprint/proof/whole-app/, not typed here")
        elif state == "proven" and (bad := read_look(c["id"], str(c.get("proof") or ""), files)[1]):
            out.append(f"{c['id']} {c['name']}: proven {bad}")
        elif state != "proven" and not registry.get("allow_unfinished"):
            out.append(f"{c['id']} {c['name']}: {state} across the app")
    return out


def own_record(branch: str, base: str) -> tuple[dict, str | None]:
    """The saas_checks answers from the one record this PR adds; a reused branch's older record never counts."""
    mine = f"/{slug(branch)}.yaml"
    own = [ROOT / p for p in added_files(base) if p.startswith(".blueprint/proof/") and p.endswith(mine)]
    try:
        found = [d for p in own if isinstance((d := load_strict(p)).get("saas_checks"), dict)]
    except yaml.YAMLError as err:
        return {}, f"the record can't be read: {err}"
    if len(found) != 1:
        where = f".blueprint/proof/<playbook>/{slug(branch)}.yaml"
        return {}, f"expected one new record with saas_checks at {where}, found {len(found)}"
    return found[0], None


def tracked() -> set[str]:
    return set(git("ls-files", "-z").stdout.split("\0")) - {""}


def added_files(base: str) -> set[str]:
    return names("--diff-filter=A", f"{base}...HEAD") or set()


def rule_problem(changed: set[str], registry: dict, also: set[str]) -> str | None:
    """The checks can't be edited in the same pull request as the work they judge."""
    ours = {f for f in changed if f.startswith(tuple(registry["rule_files"]))} | also
    other = {f for f in changed - ours if not f.startswith(".blueprint/")}
    return f"{', '.join(sorted(ours))}: a change to these checks needs its own pull request" if ours and other else None


def answer_problem(check: dict, got: dict, ctx: dict) -> str | None:
    """Why one answer can't be accepted."""
    status, why, kind = got["status"], str(got.get("why") or "").strip(), kind_of(check, ctx["registry"])
    if status == "fail":
        return f"FAIL {why}"
    if status == "tested":
        return proof_problem(check, kind, got.get("proof"), ctx["mixed"], ctx["on_branch"], ctx["get"])
    if status == "reused":
        if check["enforced"] in BY_JOB:
            return "a GitHub job covers this, and its test runs on every change"
        return reuse_problem(check["id"], str(got.get("proof") or "").strip(), ctx["base"], ctx["book"])
    if len(why) < MIN_WHY:
        return f"{status} needs a real reason"
    if status == "looked":
        if check["enforced"] in BY_JOB:
            return "a GitHub job covers this, so looking is not enough"
        may_be_open = check["dept"] != STEPS and check["id"] not in ctx["proven"]
        return read_look(check["id"], str(got.get("proof") or "").strip(), ctx["added"], ctx["files"], may_be_open)[1]
    covers = tuple(check.get("covers") or (kind.get("covers") if check["enforced"] in BY_JOB
                                           else check["dept"] != STEPS and ctx["registry"]["look_covers"]) or ())
    if check["dept"] == STEPS and not covers:
        return "a step can't be untouched"
    if hit := sorted(f for f in ctx["changed"] if covers and f.startswith(covers)):
        return f"untouched is wrong: {hit[0]} is covered by this check"
    return None


def kept_edits(base: str) -> list[str]:
    """Kept proofs on main that this pull request changes or removes. No signature excuses it."""
    other = names("--diff-filter=a", f"{base}...HEAD") or set()  # a small a: everything but added
    return [f"{f}: a kept proof on main is never changed or removed; add a new one"
            for f in sorted(other) if f.startswith(KEPT)]


def kept_looks(reasons: dict[str, set[str]], added: set[str], base: str, checks: dict[str, dict]) -> None:
    """Count the words of added kept proofs, and of main's newest ones that say the same as an added one."""
    new = set()
    for path in (p for p in added if p.startswith(KEPT) and check_of(p) in checks):
        check = checks[check_of(path)]
        if said := bare(words(check["id"], "HEAD", path), check):
            new.add(said)
            reasons[said].add(check["dept"])
    for cid in kept_ids(base) & set(checks):  # two old copies on main alone never join: only new words are matched
        if (said := bare(words(cid, base, newest(cid, base)[0]), checks[cid])) in new:
            reasons[said].add(checks[cid]["dept"])


def problems(registry: dict, record: dict, base: str, get=fetch, grab=download) -> list[str]:
    answers, changed = record.get("saas_checks") or {}, names(f"{base}...HEAD") or set()
    changed = {f for f in changed if not f.startswith(PROOF_ONLY)}
    checks = {c["id"]: c for c in registry["checks"]}
    on_branch = cache(lambda sha: commit_problem(sha, base))
    cuts, ok = test_cuts(changed, registry, base), signed(record, base)
    rows = rule_rows(changed, base)
    also = (set(cuts) - ok) | package_changes(changed, base) | settings(changed, registry)
    rules = rule_problem(changed, registry, also)
    out = state_problems(registry, tracked()) + unsigned({**cuts, **rows}, ok)
    out += signoff_problems(record, base) + kept_edits(base)
    out += [f"{i}: not a check in the registry" for i in answers if i not in checks]
    whole = (rules, people_problem(record.get("saas_people") or {}))
    out += [w for w in whole if w]
    if stale := on_branch(str(record.get("saas_commit") or "")):
        out.append(f"saas_commit, the commit these answers were made on: {stale}")
    out += screen_problems(record, changed, base, on_branch, cache(get), grab)
    book = rule_book(registry)
    out += added_problems(added_files(base), base, book, record)
    ctx = {"registry": registry, "base": base, "book": book, "proven": proven(registry, base, book),
           "changed": changed, "mixed": bool(rules),
           "added": added_files(base), "files": tracked(),
           "on_branch": on_branch, "get": cache(get)}  # many checks share one job: ask GitHub once
    reasons: dict[str, set[str]] = defaultdict(set)
    for cid, check in checks.items():
        if check["enforced"] == AFTER:
            continue
        got = answers.get(cid)
        if not isinstance(got, dict) or got.get("status") not in STATUSES:
            out.append(f"{cid} {check['name']}: not answered")
            continue
        if bad := answer_problem(check, got, ctx):
            out.append(f"{cid} {check['name']}: {bad}")
        elif got["status"] == "looked":
            saw, _ = read_look(cid, str(got["proof"]).strip(), ctx["added"], ctx["files"], True)
            reasons[bare(saw, check)].add(check["dept"])
        elif got["status"] == "reused":
            reasons[bare(words(cid, base, str(got["proof"]).strip()), check)].add(check["dept"])
    kept_looks(reasons, ctx["added"], base, checks)
    out += [f"one look copied across {len(d)} departments: '{w[:60]}'" for w, d in reasons.items() if len(d) > 1]
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="origin/main")
    ap.add_argument("--branch", default=git("rev-parse", "--abbrev-ref", "HEAD").stdout.strip())
    ap.add_argument("--list", action="store_true", help="print every check and what enforces it")
    a = ap.parse_args()
    registry = load_yaml(REGISTRY)
    checks = registry["checks"]
    if len({c["id"] for c in checks}) != len(checks):
        sys.exit("saas-checks: an id is listed twice")
    ours = load_yaml(ROOT / "scripts" / "playbook" / REGISTRY.name)
    here = ours.get("checks") or []
    old = git("show", f"{a.base}:scripts/playbook/{REGISTRY.name}").stdout
    gone = set(re.findall(r"\{ id: ([A-Z]+-\d+),", old)) - {c["id"] for c in here}
    if gone:
        sys.exit(f"saas-checks: checks may be added, never removed: {', '.join(sorted(gone))}")
    if a.list:
        for c in checks:
            print(f"{c['id']}  {c.get('state', 'step'):<10} {c['enforced']:<5} {c['name']}  [{c.get('by') or '-'}]")
        print(dict(Counter(c["enforced"] for c in checks)))
        return 0
    record, why = own_record(a.branch, a.base)
    answers, people = record.get("saas_checks") or {}, record.get("saas_people") or {}
    probs = [why] if why else problems(registry, record, a.base)
    probs += merge_problems(a.branch, sorted(names(f"{a.base}...HEAD") or ()), a.base)
    if ours != (before := yaml.safe_load(old) if old else {}):
        probs += unsigned(registry_cuts(before, ours), signed(record, a.base))
    probs += book_problems(record, a.base, here)
    for p in probs:
        print(p)
    owed = [f"{c['id']} {c['name']}" for c in checks if c["enforced"] == AFTER]
    print("still owed after the merge: " + "; ".join(owed))
    tally = Counter(v.get("status") for v in answers.values() if isinstance(v, dict))
    book, whole = rule_book(registry), [c for c in checks if c["dept"] != STEPS]
    good = sorted(proven(registry, a.base, book))
    print(f"WHOLE APP: {len(good)} of {len(whole)} checks proven working end to end {', '.join(good)}")
    for cid in sorted(kept_ids(a.base)):
        path, bad = kept_problem(cid, a.base, "HEAD", book)
        print(f"kept proof of {cid}: {'look again, ' + bad if bad else 'good to reuse, ' + path}")
    who = [people.get(k) or "UNKNOWN" for k in ("built_by", "reviewed_by")]
    print(f"built by {who[0]}, reviewed by {who[1]}. "
          "GitHub can't prove these are different: every session uses one account. Looked is not Verified.")
    looks = [(i, str(v.get("proof") or "").strip()) for i, v in answers.items()
             if isinstance(v, dict) and v.get("status") == "looked"]
    left = [i for i, proof in looks if is_open(i, proof, tracked())]
    print(f"looked at and still unfinished in the app: {len(left)} {', '.join(left)}")
    print(f"THIS CHANGE (says nothing about the whole app): {dict(tally)}, {len(probs)} problems")
    return 1 if probs else 0


if __name__ == "__main__":
    sys.exit(main())
