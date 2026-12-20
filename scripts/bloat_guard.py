#!/usr/bin/env python3
"""Bloat guard: blocks oversized files and single-line mega-JSON payloads from entering the repo."""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

TEXT_LIMIT_BYTES = 100 * 1024
BINARY_LIMIT_BYTES = 500 * 1024
JSON_SINGLE_LINE_LIMIT = 2000

BINARY_EXTS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".pdf",
    ".woff", ".woff2", ".ttf", ".otf", ".zip", ".gz", ".tar", ".mp4", ".mov",
}

ALLOWLIST_PREFIXES = (
    "web/supabase/migrations/",
    "web/scripts/mock-schema.json",
    "web/package-lock.json",
)


def is_allowlisted(rel_path: str) -> bool:
    norm = rel_path.replace("\\", "/").lstrip("./")
    return any(norm == p or norm.startswith(p) for p in ALLOWLIST_PREFIXES)


def is_binary_file(path: Path) -> bool:
    if path.suffix.lower() in BINARY_EXTS:
        return True
    try:
        chunk = path.read_bytes()[:4096]
    except OSError:
        return False
    return b"\x00" in chunk


def check_file(path: Path, rel_path: str | None = None) -> list[str]:
    label = rel_path or str(path)
    if not path.is_file() or is_allowlisted(label):
        return []
    violations: list[str] = []
    size = path.stat().st_size
    binary = is_binary_file(path)
    limit = BINARY_LIMIT_BYTES if binary else TEXT_LIMIT_BYTES
    if size > limit:
        kind = "binary" if binary else "text"
        violations.append(f"{label}: {kind} file is {size} bytes (limit {limit} bytes)")
    if not binary and path.suffix.lower() == ".json":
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


def changed_files(root: Path, base_ref: str) -> list[Path]:
    cmd = ["git", "diff", "--name-only", "--diff-filter=AM", f"{base_ref}...HEAD"]
    res = subprocess.run(cmd, cwd=root, capture_output=True, text=True, check=False)
    if res.returncode != 0:
        return []
    return [root / line.strip() for line in res.stdout.splitlines() if line.strip()]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check files for repo bloat.")
    parser.add_argument("paths", nargs="*", help="Files to check (defaults to git diff vs origin/main)")
    parser.add_argument("--base", default="origin/main", help="Git base ref when no paths given")
    args = parser.parse_args(argv)

    root = Path(__file__).resolve().parent.parent
    targets = [Path(p) for p in args.paths] if args.paths else changed_files(root, args.base)
    violations: list[str] = []
    for target in targets:
        try:
            rel = str(target.resolve().relative_to(root.resolve()))
        except ValueError:
            rel = str(target)
        violations.extend(check_file(target, rel))

    if violations:
        print(f"BLOAT GUARD FAIL ({len(violations)} violation(s)):")
        for v in violations:
            print(f"  - {v}")
        return 1
    print(f"BLOAT GUARD PASS ({len(targets)} file(s) checked)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
