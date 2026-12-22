#!/usr/bin/env python3
"""Fast Stage-0 pre-flight runner for HorseGPT.

Runs deterministic repo checks in one command and prints a PASS/FAIL/SKIP table.
Exit code is 0 only when every executed check passes.

Usage:
    python3 scripts/preflight.py          # run all fast Stage-0 checks
    python3 scripts/preflight.py --fix    # sync web/src/features/catalog.ts first
    python3 scripts/preflight.py -v       # print output even for passing checks
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
TAIL_LINES = 15


@dataclass(frozen=True)
class CheckSpec:
    name: str
    cmd: list[str]
    cwd: Path
    optional_tool: str | None = None


@dataclass(frozen=True)
class CheckResult:
    name: str
    status: str
    elapsed_s: float
    summary: str
    detail: str


def build_specs() -> list[CheckSpec]:
    py = sys.executable
    return [
        CheckSpec("line-law", [py, str(ROOT / "scripts" / "line_law.py")], ROOT),
        CheckSpec("magic-numbers", ["node", "scripts/magic-numbers.mjs"], WEB),
        CheckSpec("uuid-graph-guard", [py, str(ROOT / "scripts" / "uuid_graph_guard.py")], ROOT),
        CheckSpec("deadends", [py, str(ROOT / "scripts" / "deadends" / "check.py")], ROOT),
        CheckSpec("catalog-ts", [py, str(ROOT / "scripts" / "blueprint" / "catalog_ts.py"), "--check"], ROOT),
        CheckSpec("no-md-files", [py, str(ROOT / "scripts" / "no_md.py")], ROOT),
        CheckSpec("ruff", ["ruff", "check", str(ROOT)], ROOT, optional_tool="ruff"),
    ]


def summarize(output: str, fallback: str) -> str:
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    return lines[-1][:72] if lines else fallback


def tail_output(output: str) -> str:
    lines = [line for line in output.splitlines() if line.strip()]
    return "\n".join(lines[-TAIL_LINES:])


def run_check(spec: CheckSpec) -> CheckResult:
    if spec.optional_tool and shutil.which(spec.optional_tool) is None:
        return CheckResult(spec.name, "SKIP", 0.0, f"{spec.optional_tool} not installed", "")
    binary = spec.cmd[0]
    if not Path(binary).exists() and shutil.which(binary) is None:
        return CheckResult(spec.name, "FAIL", 0.0, f"{binary} not found on PATH", "")
    start = time.monotonic()
    proc = subprocess.run(spec.cmd, cwd=spec.cwd, capture_output=True, text=True, check=False)
    elapsed = time.monotonic() - start
    combined = "\n".join(part for part in (proc.stdout.strip(), proc.stderr.strip()) if part)
    if proc.returncode == 0:
        return CheckResult(spec.name, "PASS", elapsed, summarize(combined, "ok"), combined)
    return CheckResult(
        spec.name,
        "FAIL",
        elapsed,
        summarize(combined, f"exit {proc.returncode}"),
        tail_output(combined),
    )


def run_autofix() -> bool:
    cmd = [sys.executable, str(ROOT / "scripts" / "blueprint" / "catalog_ts.py")]
    proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, check=False)
    combined = "\n".join(part for part in (proc.stdout.strip(), proc.stderr.strip()) if part)
    if proc.returncode != 0:
        print("AUTOFIX FAIL (catalog_ts.py):")
        print(combined or f"exit {proc.returncode}")
        return False
    print(f"AUTOFIX OK: {summarize(combined, 'catalog.ts refreshed')}")
    return True


def print_table(results: list[CheckResult], verbose: bool) -> None:
    header = f"{'CHECK':<18} {'STATUS':<6} {'TIME':>6}  SUMMARY"
    print(header)
    print("-" * len(header) + "-" * 32)
    for res in results:
        print(f"{res.name:<18} {res.status:<6} {res.elapsed_s:>5.2f}s  {res.summary}")
    for res in results:
        if res.status == "FAIL" and res.detail:
            print(f"\n--- {res.name} failure output ---")
            print(res.detail)
        elif verbose and res.status == "PASS" and res.detail:
            print(f"\n--- {res.name} output ---")
            print(res.detail)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run fast Stage-0 pre-flight checks for HorseGPT.")
    parser.add_argument(
        "--fix",
        action="store_true",
        help="Auto-run scripts/blueprint/catalog_ts.py before checking.",
    )
    parser.add_argument(
        "-v",
        "--verbose",
        action="store_true",
        help="Print full command output for passing checks too.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if args.fix and not run_autofix():
        return 1
    results = [run_check(spec) for spec in build_specs()]
    print_table(results, verbose=args.verbose)
    failed = [res.name for res in results if res.status == "FAIL"]
    passed = sum(1 for res in results if res.status == "PASS")
    skipped = sum(1 for res in results if res.status == "SKIP")
    print(f"\nPREFLIGHT: {passed} passed, {len(failed)} failed, {skipped} skipped")
    if failed:
        print(f"FAILED CHECKS: {', '.join(failed)}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
