#!/usr/bin/env python3
"""preToolUse hook. Reads the documented JSON input and writes permission allow or deny.

Docs: https://cursor.com/docs/agent/hooks
Input includes tool_name, tool_input, tool_use_id, cwd, model, model_id, model_params, agent_message.
Output: permission ("allow" | "deny"), optional user_message, optional agent_message.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

LOCK_FILES = {
    ".cursor/hooks.json",
    ".cursor/hooks.json.off",
    "scripts/gate.sh",
    "scripts/no_md.py",
    "scripts/line_law.py",
    "web/scripts/magic-numbers.mjs",
    ".blueprint/playbooks/lock.yaml",
}
LOCK_PREFIXES = (
    ".cursor/hooks/",
    "scripts/hooks/",
    "scripts/starter/",
)
EDIT_TOOLS = {"Write", "StrReplace", "Delete", "EditNotebook", "ApplyPatch"}


def emit(permission: str, message: str = "") -> None:
    payload = {"permission": permission}
    if message:
        payload["user_message"] = message
        payload["agent_message"] = message
    json.dump(payload, sys.stdout)
    sys.stdout.write("\n")


def relative(path: str, cwd: str) -> str:
    if not path:
        return ""
    raw = Path(path)
    base = Path(cwd) if cwd else Path.cwd()
    try:
        return str(raw.resolve().relative_to(base.resolve()))
    except (OSError, ValueError):
        text = path.replace("\\", "/")
        marker = "/horsegpt/"
        if marker in text:
            return text.split(marker, 1)[1]
        return text.lstrip("./")


def locked(path: str) -> bool:
    if path in LOCK_FILES:
        return True
    return any(path.startswith(prefix) for prefix in LOCK_PREFIXES)


def shell_touches_lock(command: str) -> bool:
    text = command.replace("\\", "/")
    needles = list(LOCK_FILES) + list(LOCK_PREFIXES)
    return any(needle in text for needle in needles)


def main() -> int:
    raw = json.load(sys.stdin)
    tool = str(raw.get("tool_name") or "")
    cwd = str(raw.get("cwd") or "")
    inp = raw.get("tool_input") or {}
    if not isinstance(inp, dict):
        emit("deny", "Hook could not read tool_input.")
        return 0
    if tool in EDIT_TOOLS:
        path = relative(str(inp.get("path") or inp.get("file_path") or ""), cwd)
        if locked(path):
            emit("deny", f"Locked file cannot be edited: {path}")
            return 0
    if tool == "Shell":
        command = str(inp.get("command") or "")
        if shell_touches_lock(command) and any(word in command for word in ("rm ", "mv ", ">", "tee ", "chmod ")):
            emit("deny", "Locked hook, gate, guard, or lock.yaml paths cannot be rewritten from the shell.")
            return 0
    emit("allow")
    return 0


if __name__ == "__main__":
    sys.exit(main())
