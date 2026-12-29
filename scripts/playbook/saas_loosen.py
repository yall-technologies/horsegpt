"""Was a check made easier to pass? Compares tests, settings and the registry with the base branch, for saas_checks.py.
Each one found blocks unless the inspector's verdict signs for it by name (saas_signoff.py)."""

import ast
import json
import re
import sys

from proof_check import git, merge_base

RANK = {"after": 0, "owner": 1, "read": 1, "part": 2, "full": 3}
LISTS = ("rule_files", "guard_names", "test_folders", "look_covers")
PY_TEST = "_test.py"
PACKAGE, LOCKFILE = "web/package.json", "web/package-lock.json"
UNREAD = {"node_modules", ".next", "eslint", "__pycache__"}  # folders the scans skip, so nothing may be saved in one
MIGRATIONS = "web/supabase/migrations/"
# Read four ways, with and without each kind of note, so a quoted '--' can't hide the words after it.
SQL_NOTES = [re.compile(n, re.DOTALL) for n in (r"(?!)", r"/\*.*?\*/", r"--[^\n]*", r"--[^\n]*|/\*.*?\*/")]
ROWS = r"\s+(?:only\s+|if\s+exists\s+)*(?:\"?horsegpt\"?\s*\.\s*)?\"?(?:feature_flags|system_settings)\b"
RULE_ROWS = re.compile(  # names a check's row or its reader, or changes those two tables other than by a plain insert
    r"'(?:stale_)?guard[_%]|'rule[_%]|\bstarter_(?:switch_on|rule_mode)\b"
    r"|\b(?:update|delete\s+from|truncate(?:\s+table)?|alter\s+table|drop\s+table|merge\s+into|on)" + ROWS
    + r"|\binsert\s+into" + ROWS + r"[^;]*\bdo\s+update\b", re.IGNORECASE)
APP_PART = "dependencies"  # the one part of package.json that is plain app work; the rest steers the checks
IMPORTED = sys.stdlib_module_names | {"yaml"}  # a file of this name in scripts/ would be loaded in its place


NAMES_FILE, MADE_FILE = "scripts/blueprint/store.py", "web/src/features/catalog.ts"
ROWS_OF = {"_VISIBLE": (8, 7), "_HIDDEN": (3, 2)}  # how long a row is, and where its address is; name and tagline lead
PLAIN = re.compile(rb'"[^"\\\n]*"')
INSIDE = re.compile(rb'"/(?:[a-z0-9-]+(?:/[a-z0-9-]+)*)?"')


def text_at(ref: str, path: str) -> str | None:
    got = git("show", f"{ref}:{path}")
    return None if got.returncode else got.stdout


def test_cuts(changed: set[str], registry: dict, base: str) -> dict[str, str]:
    """Tests that were there before and were touched at all, as one added line can empty a file. New files are free."""
    root, out = merge_base(base, "HEAD") or base, {}
    tests = tuple(registry["test_folders"])
    for path in sorted(f for f in changed if f.startswith(tests) or f.endswith(PY_TEST)):
        if text_at(root, path) is not None:
            out[path] = "this test was removed" if text_at("HEAD", path) is None else "this existing test was edited"
    return out


def rule_rows(changed: set[str], base: str) -> dict[str, str]:
    """Database changes that could switch a check off for every later pull request, once they are on main."""
    root, out = merge_base(base, "HEAD") or base, {}
    for path in sorted(f for f in changed if f.startswith(MIGRATIONS)):
        sides = [text_at(ref, path) or "" for ref in (root, "HEAD")]
        if any(RULE_ROWS.search(note.sub(" ", side)) for side in sides for note in SQL_NOTES):
            out[path] = "this database change can alter the rows the checks read their rules from"
    return out


def package_changes(changed: set[str], base: str) -> set[str]:
    """package.json holds the commands and tools GitHub runs, so anything but the app's own packages is a check."""
    if PACKAGE not in changed:
        return changed & {LOCKFILE}  # new contents for the same packages
    sides = [json.loads(text_at(ref, PACKAGE) or "{}") for ref in (merge_base(base, "HEAD") or base, "HEAD")]
    old, new = ({k: v for k, v in side.items() if k != APP_PART} for side in sides)
    return set() if old == new else {PACKAGE}


def settings(changed: set[str], registry: dict) -> set[str]:
    """Files a checking tool reads by name wherever they lie, new ones too, files that would replace a module, and
    files in a folder the scans skip."""
    named = re.compile("|".join(registry["guard_names"]))
    out = {f for f in changed - {PACKAGE} if named.fullmatch(f.rsplit("/", 1)[-1])}
    out |= {f for f in changed if UNREAD & set(f.split("/")[:-1])}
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
        elif before and any(c.get(k) != before.get(k) for k in ("covers", "dept")):
            out[c["id"]] = "covers something else than before"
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


def without_names(text: str) -> bytes | None:
    """The app names file with each app's name, tagline and address cut out; None when one isn't plain text, or an
    address leaves our own site. The file is read and never run, and every other byte stays, notes included."""
    raw = text.encode()
    try:
        lists = {t.id: a.value for a in ast.parse(raw).body if isinstance(a, ast.Assign)
                 for t in a.targets if isinstance(t, ast.Name)}
        rows = [(r, *size) for name, size in ROWS_OF.items() for r in lists[name].values]
        cells = [(r.elts[i], INSIDE if i == address else PLAIN) for r, _, address in rows for i in (0, 1, address)]
    except (SyntaxError, ValueError, KeyError, AttributeError, IndexError):
        return None
    if any(len(r.elts) != size for r, size, _ in rows):
        return None
    cells = [c for c in cells if not (c[1] is INSIDE and ast.unparse(c[0]) == "''")]  # no address: it stays that way
    starts = [0]
    for line in raw.split(b"\n"):
        starts.append(starts[-1] + len(line) + 1)
    for cell, allowed in sorted(cells, key=lambda c: (c[0].lineno, c[0].col_offset), reverse=True):
        start, end = starts[cell.lineno - 1] + cell.col_offset, starts[cell.end_lineno - 1] + cell.end_col_offset
        if not allowed.fullmatch(raw[start:end]):
            return None
        raw = raw[:start] + raw[end:]
    return raw


def only_names(base: str) -> bool:
    """Is every edit to the app names file a name, a tagline or an address inside our own site?"""
    old, new = (text_at(ref, NAMES_FILE) for ref in (merge_base(base, "HEAD") or base, "HEAD"))
    if old is None or new is None:
        return False
    kept = without_names(new)
    return kept is not None and kept == without_names(old)
