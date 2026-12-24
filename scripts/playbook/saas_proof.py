"""Is a piece of evidence real? GitHub answers for jobs, git answers for commits. Used by saas_checks.py."""

import json
import os
import re
import urllib.request
from pathlib import Path

import yaml

from common import ROOT
from proof_check import PROOF_ONLY, git, names

SITE = "https://github.com/yall-technologies/horsegpt"
API = "repos/yall-technologies/horsegpt"
JOB_URL = re.compile(re.escape(SITE) + r"/actions/runs/(\d+)/job/(\d+)")
SESSION = re.compile(r"session_[A-Za-z0-9]{20,}")
TIMEOUT_SEC = 20
MIN_SEEN = 20


class OneKey(yaml.SafeLoader):
    """Refuses a key written twice: plain yaml silently keeps the last one, which can hide a fail."""


def _mapping(loader: OneKey, node: yaml.MappingNode) -> dict:
    keys = [loader.construct_object(k, deep=True) for k, _ in node.value]
    if twice := {str(k) for k in keys if keys.count(k) > 1}:
        raise yaml.YAMLError(f"written twice: {', '.join(sorted(twice))}")
    return {k: loader.construct_object(v, deep=True) for k, (_, v) in zip(keys, node.value, strict=True)}


OneKey.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _mapping)


def load_strict(path: Path) -> dict:
    data = yaml.load(path.read_text(), Loader=OneKey)  # noqa: S506 - OneKey is a SafeLoader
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
    return {**got, "path": str(get(f"{API}/actions/runs/{m[1]}").get("path") or "").split("@")[0]}, None


def commit_problem(sha: str, base: str) -> str | None:
    """Evidence counts only when it was made on this branch's own, current code."""
    in_branch = bool(sha) and git("merge-base", "--is-ancestor", sha, "HEAD").returncode == 0
    if not in_branch or git("merge-base", "--is-ancestor", sha, base).returncode == 0:
        return "that proof is not from this branch's own commits"
    later = names(sha, "HEAD")
    if later is None or any(not f.startswith(PROOF_ONLY) for f in later):
        return "code changed after that proof; run it again"
    return None


def seen(cid: str, proof: str) -> str:
    """What a proof file says was seen for one check, on that check's own line."""
    text = (ROOT / proof).read_text(errors="replace")
    if "saas_checks:" in text:
        return ""  # answers can't prove themselves
    said = re.search(rf"\b{re.escape(cid)}\b(.*)", text)
    return said[1].strip(" :-'\"").lower() if said else ""


def look_problem(cid: str, proof: str, files: set[str]) -> str | None:
    if proof not in files or not proof.startswith(PROOF_ONLY):
        return "needs a proof file"
    return None if len(seen(cid, proof)) >= MIN_SEEN else f"{proof} doesn't say what was seen for {cid}"


def people_problem(people: dict) -> str | None:
    built, reviewed = (str(people.get(k) or "") for k in ("built_by", "reviewed_by"))
    if not SESSION.fullmatch(built) or not SESSION.fullmatch(reviewed):
        return "saas_people must give the session ids of built_by and reviewed_by"
    return "the builder can't review their own work" if built == reviewed else None
