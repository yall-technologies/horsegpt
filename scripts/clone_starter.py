#!/usr/bin/env python3
"""Clone the lock pack into a new project, ask for keys, rewire names, and install hooks."""
from __future__ import annotations

import argparse
import json
import shutil
import stat
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / ".blueprint" / "starter" / "pack.yaml"
REWIRE_SUFFIX = {".yaml", ".json", ".py", ".sh", ".sql"}
REWIRE_NAMES = {"pre-commit", "pre-push"}


def pack_copy_list(text: str) -> list[str]:
    items: list[str] = []
    in_copy = False
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].rstrip()
        if line == "copy:":
            in_copy = True
            continue
        if in_copy:
            if line.startswith("  - "):
                items.append(line[4:].strip())
                continue
            if line and not line.startswith(" "):
                break
    if not items:
        raise SystemExit("pack.yaml copy list is empty")
    return items


def rewire(text: str, project: str, schema: str, host: str) -> str:
    return (
        text.replace("horsegpt", schema)
        .replace("admin.<project>.com", host)
        .replace("first_project: starter", f"first_project: {project}")
        .replace("first_project: horsegpt", f"first_project: {project}")
        .replace("name: horsegpt", f"name: {project}")
    )


def copy_file(src: Path, dest: Path, project: str, schema: str, host: str) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if src.suffix in REWIRE_SUFFIX or src.name in REWIRE_NAMES:
        dest.write_text(rewire(src.read_text(), project, schema, host))
    else:
        shutil.copy2(src, dest)
    dest.chmod(dest.stat().st_mode | stat.S_IEXEC)


def copy_entry(src: Path, dest: Path, project: str, schema: str, host: str) -> None:
    if src.is_dir():
        for child in sorted(src.rglob("*")):
            if child.is_file():
                copy_file(child, dest / child.relative_to(src), project, schema, host)
        return
    if not src.is_file():
        raise SystemExit(f"missing pack file {src.relative_to(ROOT)}")
    copy_file(src, dest, project, schema, host)


def ensure_git(target: Path) -> None:
    if (target / ".git").is_dir():
        return
    subprocess.run(["git", "init"], cwd=target, check=True, capture_output=True)


def install_git_hooks(target: Path) -> None:
    git_hooks = target / ".git" / "hooks"
    if not git_hooks.is_dir():
        raise SystemExit(f"{target} is not a git repo")
    for name in ("pre-commit", "pre-push"):
        dest = git_hooks / name
        shutil.copy2(target / ".githooks" / name, dest)
        dest.chmod(dest.stat().st_mode | stat.S_IEXEC)


def install_claude(target: Path) -> None:
    path = target / ".claude" / "settings.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(path.read_text()) if path.exists() else {}
    hooks = data.setdefault("hooks", {})
    hooks["PreToolUse"] = [
        {
            "matcher": "Write|Edit|MultiEdit",
            "hooks": [{"type": "command", "command": "python3 scripts/claude_pre_tool.py", "timeout": 15}],
        }
    ]
    path.write_text(json.dumps(data, indent=2) + "\n")


def install_checks(target: Path, answers: str) -> str:
    """The list of checks every app must pass, sorted by what this one does. Made only where the list itself lives."""
    maker = ROOT / "scripts" / "playbook" / "saas_new_app.py"
    if not maker.is_file():
        return "checks: NOT installed, as this is a copy; run saas_new_app.py where the shared list lives"
    if not answers:
        return f"checks: NOT installed; fill in the form from '{maker.name} questions' and run it with --answers"
    done = subprocess.run([sys.executable, str(maker), "new", str(target), "--answers", answers],
                          capture_output=True, text=True)
    if done.returncode:
        raise SystemExit(f"checks: {done.stderr.strip() or done.stdout.strip()}")
    return f"checks: {done.stdout.strip()}"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("--project", required=True)
    parser.add_argument("--schema", required=True)
    parser.add_argument("--host", required=True)
    parser.add_argument("--from-env", action="store_true")
    parser.add_argument("--answers", default="",
                        help="the filled-in form from scripts/playbook/saas_new_app.py questions")
    args = parser.parse_args()
    target = Path(args.target).resolve()
    target.mkdir(parents=True, exist_ok=True)
    if not PACK.is_file():
        raise SystemExit("pack.yaml is missing")
    for rel in pack_copy_list(PACK.read_text()):
        copy_entry(ROOT / rel, target / rel, args.project, args.schema, args.host)
    gate = target / "scripts" / "gate.sh"
    if not gate.exists():
        copy_file(ROOT / "scripts" / "portable_gate.sh", gate, args.project, args.schema, args.host)
    print(install_checks(target, args.answers))  # before the keys, which can stop here
    ensure_git(target)
    install_git_hooks(target)
    install_claude(target)
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from clone_keys import install_keys
    install_keys(target, ask=not args.from_env)
    print(f"cloned lock pack into {target}")
    print(f"admin portal: https://{args.host}")
    print("database: owner db-apply pipeline only; clone never writes live")
    print("locks: git hooks installed; gate.sh is the checker")
    return 0


if __name__ == "__main__":
    sys.exit(main())
