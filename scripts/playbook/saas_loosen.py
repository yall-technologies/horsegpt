"""Was a check made easier to pass? Compares the tests and the registry with the base branch. Used by saas_checks.py.
Each one found blocks unless the inspector's verdict signs for it by name (saas_signoff.py)."""

import json
import re
from collections import Counter

from proof_check import git, merge_base

RANK = {"after": 0, "owner": 1, "read": 1, "part": 2, "full": 3}
LISTS = ("rule_files", "test_folders", "guarded_tests", "look_covers")
ASSERTS = re.compile(
    r"\b(?:assert|expect|check|deny|must|test|it|ok|equal|throws|rejects)\w*(?:\.\w+)*\s*\(|raise exception",
    re.IGNORECASE)
BAIL = re.compile(
    r"process\.exit|\bexit\s*\(?\s*0|^\s*return\s*;|\bskip\b|\btodo\b|\bonly\s*\(|\bif\s*\(\s*false|\\q\b",
    re.IGNORECASE | re.MULTILINE)


def text_at(ref: str, path: str) -> str | None:
    got = git("show", f"{ref}:{path}")
    return None if got.returncode else got.stdout


def guarded(path: str, registry: dict) -> bool:
    """Tests a check names as its proof, and the row security tests: no line may go."""
    stem = path.rsplit("/", 1)[-1].split(".")[0]
    named = any(stem in re.findall(r"[\w-]+", str(c.get("by") or "")) for c in registry["checks"])
    return named or path.startswith(tuple(registry["guarded_tests"]))


def test_cuts(changed: set[str], registry: dict, base: str) -> dict[str, str]:
    """Tests that prove less than they did, by file."""
    root, out = merge_base(base, "HEAD") or base, {}
    for path in sorted(f for f in changed if f.startswith(tuple(registry["test_folders"]))):
        old, new = text_at(root, path), text_at("HEAD", path)
        if old is None:
            continue
        if new is None:
            out[path] = "this test was removed"
        elif len(BAIL.findall(new)) > len(BAIL.findall(old)):
            out[path] = "this test can now stop early or skip"
        elif len(ASSERTS.findall(new)) < len(ASSERTS.findall(old)):
            out[path] = "this test checks fewer things than before"
        elif guarded(path, registry) and Counter(old.splitlines()) - Counter(new.splitlines()):
            out[path] = "lines were changed or removed in a test that proves a check"
    return out


def script_changes(changed: set[str], base: str) -> set[str]:
    """package.json is app work, but its commands are what GitHub runs, so a changed command counts as a check."""
    path = "web/package.json"
    if path not in changed:
        return set()
    sides = [text_at(ref, path) for ref in (merge_base(base, "HEAD") or base, "HEAD")]
    old, new = (json.loads(t).get("scripts") if t else None for t in sides)
    return set() if old == new else {path}


def registry_cuts(old: dict, new: dict) -> dict[str, str]:
    """Checks newly called proven, checks that ask for less, and lists that lost an entry."""
    was, out = {c["id"]: c for c in old.get("checks") or []}, {}
    for c in new.get("checks") or []:
        before = was.get(c["id"]) or {}
        if c.get("state") == "proven" and before.get("state") != "proven":
            out[c["id"]] = "newly called proven"
        elif before and RANK.get(c["enforced"], 0) < RANK[before["enforced"]]:
            out[c["id"]] = f"went from {before['enforced']} to {c['enforced']}"
        elif before and before.get("by") and c.get("by") != before["by"]:
            out[c["id"]] = "is proven by something else than before"
    for name in LISTS:
        if gone := set(old.get(name) or []) - set(new.get(name) or []):
            out[name] = f"no longer lists {', '.join(sorted(gone))}"
    for kind, rule in (old.get("proof_jobs") or {}).items():
        if (new.get("proof_jobs") or {}).get(kind) != rule:
            out[f"proof_jobs.{kind}"] = "covers or needs something else than before"
    return out


def unsigned(cuts: dict[str, str], names: set[str]) -> list[str]:
    must = "the inspector's verdict must sign for it by name"
    return [f"{k}: {why}; {must}" for k, why in cuts.items() if k not in names]
