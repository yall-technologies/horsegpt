#!/usr/bin/env python3
"""Installs the superpowers skills (obra/superpowers, MIT licence) for Claude Code on this machine, at one exact commit
that was read before it was allowed. Nothing goes into this repository: its skills are .md files.
A cloud machine forgets it, so run this again there. To move to a newer version, read the change first, then edit PIN.
Usage: python3 scripts/harness/superpowers.py"""

import subprocess
import sys
from pathlib import Path

SOURCE = "https://github.com/obra/superpowers"
PIN = "522986dabe61efd8bee711a6ffe30df679cf6195"  # v7.1.0, read 2026-12-29
HOME = Path.home() / ".local/share/horsegpt-tools/superpowers"


def run(*command: str) -> str:
    done = subprocess.run(command, capture_output=True, text=True)
    if done.returncode:
        sys.exit(f"superpowers: {' '.join(command[:4])} failed: {(done.stderr or done.stdout)[-400:]}")
    return done.stdout.strip()


def main() -> int:
    if not (HOME / ".git").is_dir():
        HOME.mkdir(parents=True, exist_ok=True)
        run("git", "init", "--quiet", str(HOME))
    git = ("git", "-C", str(HOME))
    run(*git, "fetch", "--quiet", "--depth=1", SOURCE, PIN)
    run(*git, "checkout", "--quiet", "--force", "--detach", PIN)
    if run(*git, "rev-parse", "HEAD") != PIN or run(*git, "status", "--porcelain"):
        sys.exit("superpowers: the files are not the ones that were read, so nothing was installed")
    run("claude", "plugin", "marketplace", "add", str(HOME))
    run("claude", "plugin", "install", "superpowers@superpowers-dev")
    print(f"superpowers is installed at {PIN[:8]}. It starts with the next Claude Code session on this machine.")
    print("Set SUPERPOWERS_DISABLE_TELEMETRY=1 there, so its optional drawing page loads nothing from outside.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
