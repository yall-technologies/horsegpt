"""Was a check made easier to pass? Compares tests, settings and the registry with the base branch, for saas_checks.py.
Each one found blocks unless the inspector's verdict signs for it by name (saas_signoff.py)."""

import json
import re
import sys
from collections import Counter

from proof_check import git, merge_base

RANK = {"after": 0, "owner": 1, "read": 1, "part": 2, "full": 3}
LISTS = ("rule_files", "guard_names", "test_folders", "look_covers")
BAIL = re.compile(
    r"process\.exit|\bexit\s*\(?\s*0|^\s*return\s*;|\bskip\b|\btodo\b|\bonly\s*\(|\bif\s*\(\s*false|\\q\b",
    re.IGNORECASE | re.MULTILINE)
PY_TEST = "_test.py"
PACKAGE, LOCKFILE = "web/package.json", "web/package-lock.json"
APP_PART = "dependencies"  # the one part of package.json that is plain app work; the rest steers the checks
IMPORTED = sys.stdlib_module_names | {"yaml"}  # a file of this name in scripts/ would be loaded in its place


def text_at(ref: str, path: str) -> str | None:
    got = git("show", f"{ref}:{path}")
    return None if got.returncode else got.stdout


def test_cuts(changed: set[str], registry: dict, base: str) -> dict[str, str]:
    """Tests that were there before and lost or changed a line, or can now stop early. Adding is always fine."""
    root, out = merge_base(base, "HEAD") or base, {}
    tests = tuple(registry["test_folders"])
    for path in sorted(f for f in changed if f.startswith(tests) or f.endswith(PY_TEST)):
        old, new = text_at(root, path), text_at("HEAD", path)
        if old is None:
            continue
        if new is None:
            out[path] = "this test was removed"
        elif len(BAIL.findall(new)) > len(BAIL.findall(old)):
            out[path] = "this test can now stop early or skip"
        elif Counter(old.splitlines()) - Counter(new.splitlines()):
            out[path] = "lines of this test were changed or removed"
    return out


def package_changes(changed: set[str], base: str) -> set[str]:
    """package.json holds the commands and tools GitHub runs, so anything but the app's own packages is a check."""
    if PACKAGE not in changed:
        return changed & {LOCKFILE}  # new contents for the same packages
    sides = [json.loads(text_at(ref, PACKAGE) or "{}") for ref in (merge_base(base, "HEAD") or base, "HEAD")]
    old, new = ({k: v for k, v in side.items() if k != APP_PART} for side in sides)
    return set() if old == new else {PACKAGE}


def settings(changed: set[str], registry: dict) -> set[str]:
    """Files a checking tool reads by name wherever they lie, new ones too, and files that would replace a module."""
    named = re.compile("|".join(registry["guard_names"]))
    out = {f for f in changed - {PACKAGE} if named.fullmatch(f.rsplit("/", 1)[-1])}
    return out | {f for f in changed if f.startswith("scripts/") and f.split("/")[1].removesuffix(".py") in IMPORTED}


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
