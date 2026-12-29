"""Is a piece of evidence real? GitHub answers for jobs, git answers for commits. Used by saas_checks.py."""

import json
import os
import re
import urllib.request
from pathlib import Path
from urllib.parse import quote

import yaml

from proof_check import PROOF_ONLY, git, names

SITE = "https://github.com/yall-technologies/horsegpt"
OWNER = "yall-technologies"
API = f"repos/{OWNER}/horsegpt"
MAIN = "main"
MOVED = ("base_ref_changed", "automatic_base_change_succeeded")  # by a person, or by GitHub when that branch went
PAGE = 100
EVENTS = ("pull_request", "push")
CODE_STEP = "Run the gate: code checks"  # the step's name in gate.yml
JOB_URL = re.compile(re.escape(SITE) + r"/actions/runs/(\d+)/job/(\d+)")
SESSION = re.compile(r"session_[A-Za-z0-9]{20,}")
TIMEOUT_SEC = 20


class OneKey(yaml.SafeLoader):
    """Refuses a key written twice: plain yaml silently keeps the last one, which can hide a fail."""


def _mapping(loader: OneKey, node: yaml.MappingNode) -> dict:
    keys = [loader.construct_object(k, deep=True) for k, _ in node.value]
    if twice := {str(k) for k in keys if keys.count(k) > 1}:
        raise yaml.YAMLError(f"written twice: {', '.join(sorted(twice))}")
    return {k: loader.construct_object(v, deep=True) for k, (_, v) in zip(keys, node.value, strict=True)}


OneKey.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _mapping)


def load_strict(path: Path) -> dict:
    loader = OneKey(path.read_text())
    try:
        data = loader.get_single_data()
    finally:
        loader.dispose()
    return data if isinstance(data, dict) else {}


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


def history(number: int, get) -> list[dict]:
    """Everything that happened to one pull request, all pages."""
    out, page = [], 1
    while got := get(f"{API}/issues/{number}/events?per_page={PAGE}&page={page}"):
        out, page = out + got, page + 1
        if len(got) < PAGE:
            break
    return out


def base_problem(run: dict, get) -> str | None:
    """A run used the workflow of the branch it was for, so every pull request from its branch must be for main."""
    if run.get("event") not in EVENTS:
        return f"that job ran on '{run.get('event')}', not on this pull request"
    branch = str(run.get("head_branch") or "")
    pulls = get(f"{API}/pulls?state=all&per_page={PAGE}&head={OWNER}:{quote(branch, safe='')}")
    if not pulls:
        return "that job has no pull request into main"
    if other := sorted({str(p["base"]["ref"]) for p in pulls} - {MAIN}):
        return f"this branch also has a pull request into {', '.join(other)}; use a new branch"
    moved = [p["number"] for p in pulls if any(e.get("event") in MOVED for e in history(p["number"], get))]
    return f"pull request {moved[0]} was pointed at another branch at some time; use a new branch" if moved else None


def job_facts(proof: str, get) -> tuple[dict, str | None]:
    """What GitHub says about a linked job, and why it doesn't count. Never the word of the person who typed it."""
    m = JOB_URL.fullmatch(proof)
    if not m:
        return {}, "proof must be a GitHub job link of this repository"
    got = get(f"{API}/actions/jobs/{m[2]}")
    if str(got.get("run_id")) != m[1]:
        return {}, "that job belongs to another run"
    if got.get("conclusion") != "success":
        return {}, f"that job did not pass (GitHub says {got.get('conclusion') or got.get('status')})"
    run = get(f"{API}/actions/runs/{m[1]}")
    if why := base_problem(run, get):
        return {}, why
    return {**got, "path": str(run.get("path") or "").split("@")[0]}, None


def gate_ran(sha: str, get) -> str | None:
    """Before a database change the gate job can't be green yet (live doesn't match), so its code step must be."""
    asked = f"{API}/actions/workflows/gate.yml/runs?head_sha={sha}&event=pull_request&per_page=1"
    runs = get(asked).get("workflow_runs")
    if not runs:
        return "the gate has not run on this commit"
    if why := base_problem(runs[0], get):
        return why
    jobs = get(f"{API}/actions/runs/{runs[0]['id']}/jobs").get("jobs") or []
    steps = [s for j in jobs if j.get("name") == "gate" for s in j.get("steps") or [] if s.get("name") == CODE_STEP]
    ok = [s for s in steps if s.get("conclusion") == "success"]
    return None if ok else f"the gate's '{CODE_STEP}' step is not green on this commit"


def commit_problem(sha: str, base: str) -> str | None:
    """Evidence counts only when it was made on this branch's own, current code."""
    in_branch = bool(sha) and git("merge-base", "--is-ancestor", sha, "HEAD").returncode == 0
    if not in_branch or git("merge-base", "--is-ancestor", sha, base).returncode == 0:
        return "that proof is not from this branch's own commits"
    later = names(sha, "HEAD")
    if later is None or any(not f.startswith(PROOF_ONLY) for f in later):
        return "code changed after that proof; run it again"
    return None


def people_problem(people: dict) -> str | None:
    built, reviewed = (str(people.get(k) or "") for k in ("built_by", "reviewed_by"))
    if not SESSION.fullmatch(built) or not SESSION.fullmatch(reviewed):
        return "saas_people must give the session ids of built_by and reviewed_by"
    return "the builder can't review their own work" if built == reviewed else None
