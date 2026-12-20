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
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

TEXT_LIMIT_BYTES = 100 * 1024
JSON_SINGLE_LINE_LIMIT = 2000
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


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check git-tracked files for repo bloat.")
    parser.add_argument("paths", nargs="*", help="Optional files to check instead of git ls-files")
    parser.add_argument("--root", default=str(repo_root()), help="Repository root (defaults to this repo)")
    args = parser.parse_args(argv)

    root = Path(args.root).resolve()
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
