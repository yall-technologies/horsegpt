#!/usr/bin/env python3
"""Bloat guard: fail when git-tracked source or generated text is oversized.

Default scan is every path from `git ls-files`. Untracked local files are ignored.
Fails if `.blueprint/refactor-map.yaml` is tracked, even when it is small.
Text files over 100 KB fail unless they are lockfiles, binaries/assets, or on the
documented allowlist of existing large files already on main.

Allowlist (legitimate files already over 100 KB on main):
- web/package-lock.json: npm lockfile
- web/scripts/mock-schema.json: generated mock database schema
- web/src/core/i18n/es-ui.json: generated Spanish UI strings
- web/supabase/migrations/: applied SQL history
- web/supabase/bundles/: historical SQL bundles
- web/supabase/yalls-backend/: schema snapshots

`--stale-base origin/main` runs the stale-overwrite guard instead: it fails when this branch wipes out most of
what a recent main commit added to a file, which is what happens when an AI pastes back an old copy.
How new, how many lines and what share count are Admin settings (stale_guard_*), read like the other rule rows.
Meant to? Say so in a commit message on the branch, one line per wiped commit:
    Replaces-Work: <main commit id> <why the newer work is being replaced>
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "starter"))
from policy_db import PolicyError, number  # noqa: E402

TEXT_LIMIT_BYTES = 100 * 1024
JSON_SINGLE_LINE_LIMIT = 2000
STALE_SKIP_PREFIXES = (".blueprint/", "web/src/features/catalog.ts")  # generated or append-only records
REPLACES = re.compile(r"^Replaces-Work:\s*([0-9a-f]{7,40})\s+(\S.{14,})$", re.MULTILINE)
FORBIDDEN_TRACKED = (".blueprint/refactor-map.yaml",)

LOCKFILE_NAMES = {
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "Cargo.lock",
    "poetry.lock",
    "Pipfile.lock",
    "composer.lock",
    "go.sum",
}

ASSET_EXTS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".pdf",
    ".woff", ".woff2", ".ttf", ".otf", ".zip", ".gz", ".tar",
    ".mp4", ".mov", ".onnx", ".wasm", ".bin",
}

# Documented allowlist: existing large text files that current main must keep.
ALLOWLIST_PATHS = (
    "web/package-lock.json",
    "web/scripts/mock-schema.json",
    "web/src/core/i18n/es-ui.json",
)
ALLOWLIST_PREFIXES = (
    "web/supabase/migrations/",
    "web/supabase/bundles/",
    "web/supabase/yalls-backend/",
)


def repo_root() -> Path:
    return Path(__file__).resolve().parent.parent


def normalize(rel_path: str) -> str:
    norm = rel_path.replace("\\", "/")
    while norm.startswith("./"):
        norm = norm[2:]
    return norm


def is_allowlisted(rel_path: str) -> bool:
    norm = normalize(rel_path)
    if norm in ALLOWLIST_PATHS:
        return True
    return any(norm == prefix.rstrip("/") or norm.startswith(prefix) for prefix in ALLOWLIST_PREFIXES)


def is_lockfile(rel_path: str) -> bool:
    return Path(normalize(rel_path)).name in LOCKFILE_NAMES


def is_asset(rel_path: str) -> bool:
    return Path(normalize(rel_path)).suffix.lower() in ASSET_EXTS


def is_binary_file(path: Path) -> bool:
    if is_asset(path.name) or path.suffix.lower() in ASSET_EXTS:
        return True
    try:
        chunk = path.read_bytes()[:4096]
    except OSError:
        return False
    return b"\x00" in chunk


def check_file(path: Path, rel_path: str | None = None) -> list[str]:
    label = normalize(rel_path or str(path))
    if label in FORBIDDEN_TRACKED:
        size = path.stat().st_size if path.is_file() else 0
        return [f"{label}: generated refactor map is tracked ({size} bytes); keep it local-only"]
    if not path.is_file() or is_allowlisted(label) or is_lockfile(label) or is_asset(label):
        return []
    if is_binary_file(path):
        return []
    violations: list[str] = []
    size = path.stat().st_size
    if size > TEXT_LIMIT_BYTES:
        violations.append(f"{label}: text file is {size} bytes (limit {TEXT_LIMIT_BYTES} bytes)")
    if path.suffix.lower() == ".json":
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            text = ""
        lines = text.splitlines()
        if len(lines) <= 1 and len(text.strip()) > JSON_SINGLE_LINE_LIMIT:
            violations.append(
                f"{label}: single-line JSON is {len(text.strip())} chars (limit {JSON_SINGLE_LINE_LIMIT})"
            )
    return violations


def tracked_files(root: Path) -> list[str]:
    res = subprocess.run(
        ["git", "-C", str(root), "ls-files", "-z"],
        capture_output=True,
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="replace") or "git ls-files failed")
    return [item for item in res.stdout.decode("utf-8", errors="replace").split("\0") if item]


def check_tracked(root: Path) -> tuple[int, list[str]]:
    violations: list[str] = []
    files = tracked_files(root)
    for rel in files:
        path = root / rel
        if not path.is_file():
            violations.append(f"{rel}: tracked file is missing from the working tree")
            continue
        violations.extend(check_file(path, rel))
    return len(files), violations


def git_out(root: Path, *args: str) -> str:
    res = subprocess.run(["git", "-C", str(root), *args], capture_output=True, check=False)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="replace") or f"git {args[0]} failed")
    return res.stdout.decode("utf-8", errors="replace")


def removed_lines(diff: str) -> tuple[dict[str, dict[int, str]], set[str]]:
    """Old-side line numbers this branch removes, per file, and every line it adds (so moved code is not 'wiped')."""
    removed: dict[str, dict[int, str]] = {}
    added: set[str] = set()
    path, old_no, old_left, new_left = "", 0, 0, 0
    for line in diff.splitlines():
        if old_left > 0 and line.startswith("-"):
            removed.setdefault(path, {})[old_no] = line[1:].strip()
            old_no, old_left = old_no + 1, old_left - 1
        elif new_left > 0 and line.startswith("+"):
            added.add(line[1:].strip())
            new_left -= 1
        elif line.startswith("--- "):
            path = line[6:].rstrip("\t") if line.startswith("--- a/") else ""
        elif hunk := re.match(r"@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@", line):
            old_no = int(hunk[1])
            old_left, new_left = (int(n) if n is not None else 1 for n in (hunk[2], hunk[3]))
    return removed, added


def line_owners(root: Path, base: str, path: str, since: int) -> dict[int, str]:
    """Line number -> main commit that wrote it, for non-blank lines written since `since` (unix time)."""
    owners: dict[int, str] = {}
    sha, number, when = "", 0, 0
    for line in git_out(root, "blame", "--line-porcelain", base, "--", path).split("\n"):
        if head := re.match(r"([0-9a-f]{40}) \d+ (\d+)", line):
            sha, number = head[1], int(head[2])
        elif line.startswith("committer-time "):
            when = int(line.split()[1])
        elif line.startswith("\t") and line.strip() and when >= since:
            owners[number] = sha
    return owners


@dataclass(frozen=True)
class StaleLimits:
    """Admin settings: main commits newer than `days` are protected; smaller or partial edits than these are normal."""

    days: int
    min_lines: int
    share_percent: int


def stale_limits() -> StaleLimits:
    return StaleLimits(number("stale_guard_days"), number("stale_guard_min_lines"), number("stale_guard_share_percent"))


def check_stale(root: Path, base_ref: str, limits: StaleLimits) -> list[str]:
    base = git_out(root, "merge-base", base_ref, "HEAD").strip()
    since = int(git_out(root, "log", "-1", "--format=%ct", base)) - limits.days * 86400
    diff = git_out(root, "-c", "core.quotepath=off", "diff", "-U0", "-M", "--no-ext-diff", "--no-color", base, "HEAD")
    removed, added = removed_lines(diff)
    explained = [sha for sha, _why in REPLACES.findall(git_out(root, "log", "--format=%B", f"{base}..HEAD"))]
    problems: list[str] = []
    for path, gone in sorted(removed.items()):
        if len(gone) < limits.min_lines or is_lockfile(path) or path.startswith(STALE_SKIP_PREFIXES):
            continue
        owners = line_owners(root, base, path, since)
        total = Counter(owners.values())
        wiped = Counter(owners[n] for n, text in gone.items() if n in owners and text not in added)
        for sha, count in wiped.items():
            if count < limits.min_lines or count * 100 < limits.share_percent * total[sha]:
                continue
            if not any(sha.startswith(known) for known in explained):
                title = git_out(root, "log", "-1", "--format=%s", sha).strip()
                problems.append(f"{path}: removes {count} of {total[sha]} lines added by {sha[:10]} ({title[:70]})")
    return problems


def run_stale(root: Path, base_ref: str) -> int:
    try:
        problems = check_stale(root, base_ref, stale_limits())
    except (RuntimeError, PolicyError) as exc:
        print(f"STALE GUARD FAIL: {exc}")
        return 1
    for item in problems:
        print(f"  - {item}")
    if problems:
        print("Start again from today's main and keep that work, or add 'Replaces-Work: <commit> <why>' to a commit.")
        print(f"STALE GUARD FAIL ({len(problems)} place(s) where newer work is wiped out)")
        return 1
    print(f"STALE GUARD PASS (no newer work from {base_ref} is wiped out)")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check git-tracked files for repo bloat.")
    parser.add_argument("paths", nargs="*", help="Optional files to check instead of git ls-files")
    parser.add_argument("--root", default=str(repo_root()), help="Repository root (defaults to this repo)")
    parser.add_argument("--stale-base", default="", help="Run only the stale-overwrite guard against this git ref")
    args = parser.parse_args(argv)

    root = Path(args.root).resolve()
    if args.stale_base:
        return run_stale(root, args.stale_base)
    violations: list[str] = []
    checked = 0
    if args.paths:
        for raw in args.paths:
            target = Path(raw)
            path = target if target.is_absolute() else (root / target)
            try:
                rel = str(path.resolve().relative_to(root))
            except ValueError:
                rel = str(path)
            checked += 1
            violations.extend(check_file(path, rel))
    else:
        try:
            checked, violations = check_tracked(root)
        except RuntimeError as exc:
            print(f"BLOAT GUARD FAIL: {exc}")
            return 1

    if violations:
        print(f"BLOAT GUARD FAIL ({len(violations)} violation(s)):")
        for item in violations:
            print(f"  - {item}")
        return 1
    print(f"BLOAT GUARD PASS ({checked} tracked file(s) checked)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
