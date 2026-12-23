#!/usr/bin/env python3
"""Dynamic Multi-Department Automated SaaS Audit CI/Preflight Gate for HorseGPT.

Loads every department and declarative static rule dynamically from
scripts/playbook/saas_departments.yaml at runtime (zero hardcoded department counts or rule
lists). Adding a new department or rule to scripts/playbook/saas_departments.yaml enforces it
automatically in scripts/preflight.py and .github/workflows/gate.yml.

Usage:
    python3 scripts/saas_dept_gate.py                  # check PR changed files vs origin/main
    python3 scripts/saas_dept_gate.py --files a.ts b.ts
    python3 scripts/saas_dept_gate.py --all            # check all web/src and web/app files
    python3 scripts/saas_dept_gate.py --registry path/to/custom.yaml
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REGISTRY = Path("scripts") / "playbook" / "saas_departments.yaml"
CODE_EXTS = {".ts", ".tsx", ".js", ".jsx", ".mjs"}


@dataclass(frozen=True)
class Rule:
    rule_id: str
    dept_id: str
    dept_name: str
    severity: str
    scope: str
    path_globs: tuple[str, ...]
    exclude_globs: tuple[str, ...]
    regex_forbidden: re.Pattern[str] | None
    regex_trigger: re.Pattern[str] | None
    regex_exempt: re.Pattern[str] | None
    requires_import: re.Pattern[str] | None
    requires_companion_file: tuple[str, ...]
    rationale: str


@dataclass(frozen=True)
class Department:
    dept_id: str
    name: str
    benchmark_companies: tuple[str, ...]
    rules: tuple[Rule, ...]


@dataclass(frozen=True)
class Violation:
    rule_id: str
    dept_id: str
    severity: str
    path: str
    line: int
    message: str


def _as_tuple(val: Any) -> tuple[str, ...]:
    if not val:
        return ()
    if isinstance(val, str):
        return (val,)
    return tuple(str(item) for item in val)


def _expand_braces(pattern: str) -> list[str]:
    match = re.search(r"\{([^{}]+)\}", pattern)
    if not match:
        return [pattern]
    prefix, suffix = pattern[: match.start()], pattern[match.end() :]
    out: list[str] = []
    for choice in match.group(1).split(","):
        out.extend(_expand_braces(f"{prefix}{choice}{suffix}"))
    return out


def _glob_to_regex(pattern: str) -> re.Pattern[str]:
    rx, idx = "", 0
    while idx < len(pattern):
        if pattern.startswith("**/", idx):
            rx, idx = rx + "(?:.*/)?", idx + 3
        elif pattern.startswith("**", idx):
            rx, idx = rx + ".*", idx + 2
        elif pattern[idx] == "*":
            rx, idx = rx + "[^/]*", idx + 1
        elif pattern[idx] == "?":
            rx, idx = rx + "[^/]", idx + 1
        else:
            rx, idx = rx + re.escape(pattern[idx]), idx + 1
    return re.compile(f"^{rx}$", re.I)


def path_matches_any(rel: str, globs: tuple[str, ...]) -> bool:
    for glob in globs:
        for expanded in _expand_braces(glob):
            if _glob_to_regex(expanded).match(rel):
                return True
    return False


def _compile_optional(raw: Any, flags: int = 0) -> re.Pattern[str] | None:
    if not raw:
        return None
    return re.compile(str(raw), flags)


def load_registry(registry_path: Path) -> list[Department]:
    if not registry_path.is_file():
        raise FileNotFoundError(f"SaaS department registry not found: {registry_path}")
    data = yaml.safe_load(registry_path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("departments"), list):
        raise ValueError(f"Invalid SaaS department registry format: {registry_path}")

    departments: list[Department] = []
    for raw_dept in data["departments"]:
        dept_id = str(raw_dept["id"])
        dept_name = str(raw_dept["name"])
        benchmarks = _as_tuple(raw_dept.get("benchmark_companies"))
        rules: list[Rule] = []
        for raw_rule in raw_dept.get("rules") or ():
            ci = re.I if raw_rule.get("case_insensitive") else 0
            imp_ci = re.I if (raw_rule.get("case_insensitive_import") or raw_rule.get("case_insensitive")) else 0
            has_file_check = bool(raw_rule.get("requires_import") or raw_rule.get("requires_companion_file"))
            scope = str(raw_rule.get("scope") or ("file" if has_file_check else "line"))
            rules.append(
                Rule(
                    rule_id=str(raw_rule["id"]),
                    dept_id=dept_id,
                    dept_name=dept_name,
                    severity=str(raw_rule.get("severity") or "error").lower(),
                    scope=scope,
                    path_globs=_as_tuple(raw_rule.get("path_glob") or "web/{src,app}/**/*.{ts,tsx,js,jsx,mjs}"),
                    exclude_globs=_as_tuple(raw_rule.get("exclude_path_glob")),
                    regex_forbidden=_compile_optional(raw_rule.get("regex_forbidden"), ci),
                    regex_trigger=_compile_optional(raw_rule.get("regex_trigger"), ci),
                    regex_exempt=_compile_optional(raw_rule.get("regex_exempt"), ci),
                    requires_import=_compile_optional(raw_rule.get("requires_import"), imp_ci),
                    requires_companion_file=_as_tuple(raw_rule.get("requires_companion_file")),
                    rationale=str(raw_rule.get("rationale") or f"Rule {raw_rule['id']} failed."),
                )
            )
        departments.append(Department(dept_id, dept_name, benchmarks, tuple(rules)))
    return departments


def is_test_or_script(rel: str) -> bool:
    return (
        "/tests/" in rel
        or ".test." in rel
        or ".spec." in rel
        or rel.startswith("web/tests/")
        or rel.startswith("scripts/")
    )


def git_changed_files(root: Path, base: str) -> list[str]:
    candidates = [
        ["git", "diff", "--name-only", "--diff-filter=ACMR", f"{base}...HEAD"],
        ["git", "diff", "--name-only", "--diff-filter=ACMR", "HEAD"],
        ["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR"],
    ]
    found: set[str] = set()
    for idx, cmd in enumerate(candidates):
        proc = subprocess.run(cmd, cwd=root, capture_output=True, text=True, check=False)
        if proc.returncode == 0:
            for line in proc.stdout.splitlines():
                if line.strip():
                    found.add(line.strip())
            if idx == 0 and found:
                break
    return sorted(found)


def all_web_files(root: Path) -> list[str]:
    out: list[str] = []
    for sub in ("web/src", "web/app"):
        base = root / sub
        if not base.exists():
            continue
        for path in base.rglob("*"):
            if path.is_file() and path.suffix in CODE_EXTS:
                out.append(path.relative_to(root).as_posix())
    return sorted(out)


def _evaluate_rule(rule: Rule, path: Path, rel: str, text: str, lines: list[str]) -> list[Violation]:
    if not path_matches_any(rel, rule.path_globs):
        return []
    if rule.exclude_globs and path_matches_any(rel, rule.exclude_globs):
        return []
    if rule.regex_trigger and not rule.regex_trigger.search(text):
        return []

    violations: list[Violation] = []
    if rule.requires_companion_file:
        if not (rule.regex_exempt and rule.regex_exempt.search(text)):
            route_dir = path.parent
            missing = [
                comp
                for comp in rule.requires_companion_file
                if not ((route_dir / comp).exists() or (route_dir.parent / comp).exists())
            ]
            if missing:
                violations.append(Violation(rule.rule_id, rule.dept_id, rule.severity, rel, 1, rule.rationale))
        return violations

    if rule.scope == "line" and rule.regex_forbidden:
        for lineno, line in enumerate(lines, start=1):
            if rule.regex_forbidden.search(line) and not (rule.regex_exempt and rule.regex_exempt.search(line)):
                violations.append(Violation(rule.rule_id, rule.dept_id, rule.severity, rel, lineno, rule.rationale))
        return violations

    forbidden_hit = bool(rule.regex_forbidden and rule.regex_forbidden.search(text))
    exempt_hit = bool(rule.regex_exempt and rule.regex_exempt.search(text))
    if rule.requires_import:
        should_check = forbidden_hit if rule.regex_forbidden else True
        if should_check and not exempt_hit and not rule.requires_import.search(text):
            violations.append(Violation(rule.rule_id, rule.dept_id, rule.severity, rel, 1, rule.rationale))
    elif forbidden_hit and not exempt_hit:
        violations.append(Violation(rule.rule_id, rule.dept_id, rule.severity, rel, 1, rule.rationale))
    return violations


def check_file(root: Path, rel: str, departments: list[Department] | None = None) -> list[Violation]:
    path = root / rel
    if not path.is_file() or path.suffix not in CODE_EXTS or is_test_or_script(rel):
        return []
    if not (rel.startswith("web/src/") or rel.startswith("web/app/")):
        return []

    active_depts = departments if departments is not None else load_registry(root / DEFAULT_REGISTRY)
    text = path.read_text(encoding="utf-8", errors="replace")
    lines = text.splitlines()
    violations: list[Violation] = []
    for dept in active_depts:
        for rule in dept.rules:
            violations.extend(_evaluate_rule(rule, path, rel, text, lines))
    return violations


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Dynamic Multi-Department SaaS Audit static PR gate.")
    parser.add_argument("--base", default="origin/main", help="Git base ref for changed-file diff.")
    parser.add_argument("--files", nargs="*", default=None, help="Explicit repo-relative files to check.")
    parser.add_argument("--all", action="store_true", help="Scan all web/src and web/app files.")
    parser.add_argument("--root", default=str(ROOT), help="Repository root override (for tests).")
    parser.add_argument("--registry", default=None, help="Path to SaaS departments YAML registry.")
    parser.add_argument("--strict", action="store_true", help="Treat warn-severity rules as blocking failures.")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    root = Path(args.root).resolve()
    registry_path = Path(args.registry).resolve() if args.registry else (root / DEFAULT_REGISTRY)
    departments = load_registry(registry_path)
    total_rules = sum(len(d.rules) for d in departments)

    if args.files is not None:
        files = args.files
    elif args.all:
        files = all_web_files(root)
    else:
        files = git_changed_files(root, args.base)

    violations: list[Violation] = []
    for rel in files:
        violations.extend(check_file(root, rel, departments))

    blocking = [v for v in violations if v.severity == "error" or args.strict]
    warnings = [v for v in violations if v not in blocking]
    for w in warnings:
        print(f"WARN [{w.rule_id}/{w.dept_id}] {w.path}:{w.line} — {w.message}")
    for v in blocking:
        print(f"FAIL [{v.rule_id}/{v.dept_id}] {v.path}:{v.line} — {v.message}")

    summary = f"{len(files)} file(s), {len(departments)} department(s), {total_rules} rule(s)"
    if blocking:
        print(f"saas-dept-gate: {len(blocking)} blocking violation(s), {len(warnings)} warning(s) ({summary})")
        return 1

    print(f"saas-dept-gate: 0 blocking violations, {len(warnings)} warning(s) ({summary})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
