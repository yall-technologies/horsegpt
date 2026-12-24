#!/usr/bin/env python3
"""Every pull request answers every check in saas_departments.yaml (tracker tab "SaaS Dept Audit"), with proof.
The answers sit in the PR's own new proof record, .blueprint/proof/<playbook>/<branch-slug>.yaml:
  saas_checks:
    SAAS-001: { status: pass, proof: https://github.com/yall-technologies/horsegpt/actions/runs/123/job/456 }
    SAAS-055: { status: na, why: "no sale, price or checkout changes in this pull request" }
pass needs a green GitHub job of the kind that covers that check, run on this branch's current code. Where no job can
prove it (enforced: read, owner, none), pass needs an approving review by an account other than the pull request's
author: proof: https://github.com/yall-technologies/horsegpt/pull/12#pullrequestreview-345. na needs its own reason.
fail always blocks. open (it was not passing before either) blocks too, unless allow_open is true in the registry.
Usage: python3 scripts/playbook/saas_checks.py [--base origin/main] [--branch NAME] [--list]"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from functools import cache

from common import PROOF, ROOT, load_yaml, slug
from proof_check import PROOF_ONLY, git, names

REGISTRY = ROOT / "scripts" / "playbook" / "saas_departments.yaml"
SITE = r"https://github\.com/yall-technologies/horsegpt"
JOB_URL = re.compile(SITE + r"/actions/runs/(\d+)/job/(\d+)")
REVIEW_URL = re.compile(SITE + r"/pull/(\d+)#pullrequestreview-(\d+)")
API = "repos/yall-technologies/horsegpt"
BY_JOB = ("full", "part")
THIS_JOB = "gate"
STATUSES = ("pass", "fail", "na", "open")
MIN_WHY = 20
TIMEOUT_SEC = 20


def fetch(path: str) -> dict:
    """One run or job from GitHub. Raises OSError when it can't be read."""
    url = f"https://api.github.com/{path}"
    if not url.startswith("https://api.github.com/"):  # fixed https host only
        raise ValueError("unexpected GitHub URL")
    head = {"Accept": "application/vnd.github+json", "User-Agent": "horsegpt-saas-checks"}
    if token := os.environ.get("GITHUB_TOKEN"):
        head["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=head)
    https_only = urllib.request.build_opener(urllib.request.HTTPSHandler)  # no file: or other schemes
    with https_only.open(req, timeout=TIMEOUT_SEC) as resp:
        return json.load(resp)


def job_problem(proof: str, jobs: list[str], get) -> tuple[str, str | None]:
    """The commit a job ran on, and why it doesn't count. GitHub says if it passed, never the person who typed it."""
    m = JOB_URL.fullmatch(proof)
    if not m:
        return "", "proof must be a GitHub job link of this repository"
    got = get(f"{API}/actions/jobs/{m[2]}")
    if str(got.get("run_id")) != m[1]:
        return "", "that job belongs to another run"
    if got.get("name") not in jobs:
        return "", f"the job '{got.get('name')}' doesn't cover this check (needs {' or '.join(jobs)})"
    if got.get("conclusion") != "success":
        return "", f"that job did not pass (GitHub says {got.get('conclusion') or got.get('status')})"
    return str(got.get("head_sha")), None


def review_problem(proof: str, get) -> tuple[str, str | None]:
    """The commit a review read, and why it doesn't count: only an approval by someone other than the author does."""
    m = REVIEW_URL.fullmatch(proof)
    if not m:
        return "", "no job can prove this, so it needs an approving review link"
    review, pull = get(f"{API}/pulls/{m[1]}/reviews/{m[2]}"), get(f"{API}/pulls/{m[1]}")
    if review.get("state") != "APPROVED":
        return "", f"that review is not an approval (GitHub says {review.get('state')})"
    if (review.get("user") or {}).get("login") == (pull.get("user") or {}).get("login"):
        return "", "the builder can't review their own work"
    return str(review.get("commit_id")), None


def proof_problem(check: dict, proof: str, jobs: dict, on_branch, get=fetch) -> str | None:
    kind = str(check.get("by") or "").split(" ")[0].rstrip(":;,")
    if kind == THIS_JOB and proof == "this job" and os.environ.get("GITHUB_JOB") == THIS_JOB:
        return None  # runs as the gate job's last step, so every earlier gate check has just passed on this commit
    try:
        by_job = check["enforced"] in BY_JOB
        sha, why = job_problem(proof, jobs.get(kind) or [], get) if by_job else review_problem(proof, get)
    except (urllib.error.URLError, TimeoutError, OSError) as err:
        return f"GitHub could not show that proof ({err})"
    return why or on_branch(sha)


def commit_problem(sha: str, base: str) -> str | None:
    in_branch = git("merge-base", "--is-ancestor", sha, "HEAD").returncode == 0
    if not in_branch or git("merge-base", "--is-ancestor", sha, base).returncode == 0:
        return "that proof is not from this branch's own commits"
    later = names(sha, "HEAD")
    if later is None or any(not f.startswith(PROOF_ONLY) for f in later):
        return "code changed after that proof; run it again"
    return None


def own_answers(branch: str, base: str) -> tuple[dict, str | None]:
    """The saas_checks block from the one record this PR adds; a reused branch's older record never counts."""
    r = git("diff", "--name-only", "-z", "--diff-filter=A", f"{base}...HEAD", "--", ".blueprint/proof")
    if r.returncode:
        return {}, f"git can't compare {base} with HEAD"
    own = [ROOT / p for p in r.stdout.split("\0") if p and p.endswith(f"/{slug(branch)}.yaml")]
    found = [d["saas_checks"] for p in own if isinstance((d := load_yaml(p)).get("saas_checks"), dict)]
    if len(found) != 1:
        where = f"{PROOF.relative_to(ROOT)}/<playbook>/{slug(branch)}.yaml"
        return {}, f"expected one new record with saas_checks at {where}, found {len(found)}"
    return found[0], None


def problems(registry: dict, answers: dict, base: str, get=fetch) -> list[str]:
    checks = {c["id"]: c for c in registry["checks"]}
    out = [f"{i}: not a check in the registry" for i in answers if i not in checks]
    seen: dict[str, dict] = {}

    def once(url: str) -> dict:  # many checks share one job: ask GitHub once
        if url not in seen:
            seen[url] = get(url)
        return seen[url]

    @cache
    def on_branch(sha: str) -> str | None:
        return commit_problem(sha, base)

    reasons: dict[str, set[str]] = defaultdict(set)
    for cid, check in checks.items():
        got = answers.get(cid)
        tag = f"{cid} {check['name']}"
        if not isinstance(got, dict) or got.get("status") not in STATUSES:
            out.append(f"{tag}: not answered")
            continue
        status, why = got["status"], str(got.get("why") or "").strip()
        if status == "fail":
            out.append(f"{tag}: FAIL {why}")
        elif status == "pass":
            proof = str(got.get("proof") or "").strip()
            if bad := proof_problem(check, proof, registry["proof_jobs"], on_branch, once):
                out.append(f"{tag}: {bad}")
        elif len(why) < MIN_WHY:
            out.append(f"{tag}: {status} needs a real reason")
        elif status == "open" and (check["was"] == "pass" or not registry.get("allow_open")):
            out.append(f"{tag}: open is not accepted")
        else:
            reasons[why.lower()].add(check["dept"])
    out += [f"one reason copied across {len(d)} departments: '{w[:60]}'" for w, d in reasons.items() if len(d) > 1]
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
    old = git("show", f"{a.base}:{REGISTRY.relative_to(ROOT)}").stdout
    gone = set(re.findall(r"\bid: (SAAS-\d{3})\b", old)) - {c["id"] for c in checks}
    if gone:
        sys.exit(f"saas-checks: checks may be added, never removed: {', '.join(sorted(gone))}")
    if a.list:
        for c in checks:
            print(f"{c['id']}  {c['enforced']:<5} {c['name']}" + (f"  [{c['by']}]" if c.get("by") else ""))
        print(dict(Counter(c["enforced"] for c in checks)))
        return 0
    answers, why = own_answers(a.branch, a.base)
    probs = [why] if why else problems(registry, answers, a.base)
    for p in probs:
        print(p)
    tally = Counter(v.get("status") for v in answers.values() if isinstance(v, dict))
    print(f"saas-checks: {len(checks)} checks, answered {dict(tally)}, {len(probs)} problems")
    return 1 if probs else 0


if __name__ == "__main__":
    sys.exit(main())
