#!/usr/bin/env python3
"""Clone the lock pack into a new project, rewire names, and install hooks."""
from __future__ import annotations

import argparse
import json
import shutil
import stat
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / ".blueprint" / "starter" / "pack.yaml"
COPY = [
    ".cursor/hooks.json",
    "scripts/hooks/pre_tool.py",
    "scripts/hooks/after_edit.py",
    "scripts/hooks/stop.py",
    "scripts/hooks/hook_block_test.py",
    "scripts/portable_gate.sh",
    "scripts/claude_pre_tool.py",
    "scripts/clone_starter.py",
    ".githooks/pre-commit",
    ".githooks/pre-push",
    ".blueprint/starter/rules.yaml",
    ".blueprint/starter/ai-homes.yaml",
    ".blueprint/starter/pack.yaml",
    "README.yaml",
]


def rewire(text: str, project: str, schema: str, host: str) -> str:
    return (
        text.replace("horsegpt", schema)
        .replace("admin.<project>.com", host)
        .replace("first_project: starter", f"first_project: {project}")
        .replace("name: horsegpt", f"name: {project}")
    )


def copy_file(src: Path, dest: Path, project: str, schema: str, host: str) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if src.suffix in {".yaml", ".json", ".py", ".sh"} or src.name in {"pre-commit", "pre-push"}:
        dest.write_text(rewire(src.read_text(), project, schema, host))
    else:
        shutil.copy2(src, dest)
    dest.chmod(dest.stat().st_mode | stat.S_IEXEC)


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


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("--project", required=True)
    parser.add_argument("--schema", required=True)
    parser.add_argument("--host", required=True)
    args = parser.parse_args()
    target = Path(args.target).resolve()
    target.mkdir(parents=True, exist_ok=True)
    if not PACK.is_file():
        raise SystemExit("pack.yaml is missing")
    for rel in COPY:
        src = ROOT / rel
        if not src.is_file():
            raise SystemExit(f"missing pack file {rel}")
        copy_file(src, target / rel, args.project, args.schema, args.host)
    gate = target / "scripts" / "gate.sh"
    if not gate.exists():
        copy_file(ROOT / "scripts" / "portable_gate.sh", gate, args.project, args.schema, args.host)
    install_git_hooks(target)
    install_claude(target)
    print(f"cloned lock pack into {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
