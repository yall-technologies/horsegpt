#!/usr/bin/env python3
"""Works through small tasks, each in a fresh context, and stops by itself. Nobody has to watch it.
Each round: a throwaway copy of the last commit, one new Claude that sees only that task, then this script (not
Claude) runs the task's own test and the preflight. Green is saved as the local branch loop/<task>. Red twice is
BLOCKED and the loop goes on to the next task.
What it can't do: the copy has no link to GitHub, no keys are passed on, no connectors are loaded, and Claude may only
edit files there and run the commands in MAY. So it can't push, merge, reach the live site or change a database.
Permission prompts are not skipped: whatever is not in MAY is refused. It does use up plan usage, so it stops at
--rounds, --minutes a round and --dollars a round. Review and the go-live yes come after it, like for any other work.
It needs a machine where Claude Code is signed in, like a laptop. The cloud threads' machines are not (tried 2026-12-29).
The preflight reads its rules from a database, so DATABASE_URL must point at a test one on this machine.
Tasks file (yaml): tasks: [{id: short-name, do: "what to build", prove: "command that must pass"}]
Usage: python3 scripts/harness/loop.py tasks.yaml --rounds 4 --minutes 20 --dollars 5"""

import argparse
import os
import re
import shlex
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

import yaml

ROOT = Path(__file__).resolve().parents[2]
MOST_ROUNDS, MOST_MINUTES, MOST_DOLLARS, TRIES = 10, 45, 20, 2
SEC_PER_MIN = 60
KEEP_ENV = ("PATH", "HOME", "LANG", "TERM", "TMPDIR", "SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS", "HTTPS_PROXY",
            "NO_PROXY")  # nothing with a key in it; Claude's own sign-in is added by its prefix
MAY = ("Read", "Edit", "Write", "Grep", "Glob", "Bash(git status:*)", "Bash(git diff:*)",
       "Bash(python3 scripts/preflight.py:*)", "Bash(npm run test:unit:*)", "Bash(npm run typecheck:*)")
NEVER = ("Bash(git push:*)", "Bash(gh:*)", "Bash(curl:*)", "WebFetch", "Edit(.claude/**)",
         "Edit(.github/**)")  # an Edit rule covers every tool that changes a file
ASK = """Do this one task and nothing else: {do}
Read AGENTS.yaml first. Look for what already exists before writing anything new. Write the test first and see it fail.
It counts as done only when this passes: {prove}
Leave no placeholder, sample data or half-wired part. Don't commit; the loop does that. {again}"""


def run(command: list[str], where: Path, **more) -> subprocess.CompletedProcess:
    return subprocess.run(command, cwd=where, stdin=subprocess.DEVNULL, capture_output=True, text=True, **more)


def must(command: list[str], where: Path) -> str:
    done = run(command, where)
    if done.returncode:
        raise SystemExit(f"loop: {shlex.join(command)} failed\n{done.stderr[-500:]}")
    return done.stdout.strip()


def tasks(file: Path) -> list[dict]:
    found = (yaml.safe_load(file.read_text()) or {}).get("tasks") or []
    for t in found:
        if not all(str(t.get(k) or "").strip() for k in ("id", "do", "prove")):
            raise SystemExit(f"loop: every task needs id, do and prove: {t}")
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,50}", t["id"]):
            raise SystemExit(f"loop: a task id is small letters, numbers and dashes: {t['id']}")
    if len({t["id"] for t in found}) != len(found):
        raise SystemExit("loop: two tasks have the same id")
    return found


def clean_env() -> dict[str, str]:
    """No keys, except Claude's own sign-in and the address of a test database on this same machine."""
    here = urlsplit(os.environ.get("DATABASE_URL", "")).hostname in ("localhost", "127.0.0.1")
    return {k: v for k, v in os.environ.items() if k in KEEP_ENV or k.startswith(("CLAUDE_CODE_", "ANTHROPIC_"))
            or (k == "DATABASE_URL" and here)}


def one_round(task: dict, again: str, claude: str, minutes: int, dollars: float) -> str | None:
    """Why the round failed, or None when it is green and saved."""
    with tempfile.TemporaryDirectory(prefix="loop-") as held:
        copy = Path(held) / "copy"
        must(["git", "clone", "--quiet", "--no-hardlinks", str(ROOT), str(copy)], ROOT)
        must(["git", "remote", "remove", "origin"], copy)
        if (ROOT / "web/node_modules").is_dir():
            (copy / "web/node_modules").symlink_to(ROOT / "web/node_modules")
        start = must(["git", "rev-parse", "HEAD"], copy)
        ask = ASK.format(do=task["do"], prove=task["prove"], again=again)
        try:
            done = run([claude, "-p", ask, "--strict-mcp-config", "--max-budget-usd", str(dollars),
                        "--allowedTools", *MAY, "--disallowedTools", *NEVER], copy, env=clean_env(),
                       timeout=minutes * SEC_PER_MIN)
            if done.returncode:
                return f"Claude stopped with an error: {(done.stderr + done.stdout)[-600:]}"
            must(["git", "add", "-A", "--", ".", ":!web/node_modules"], copy)
            if not must(["git", "diff", "--cached", "--name-only", start], copy):
                return "nothing was changed"
            must(["git", "commit", "--quiet", "--no-verify", "-m", f"Loop: {task['id']}"], copy)  # gates run just below
            for name, gate in (("its test", ["bash", "-c", task["prove"]]),
                               ("preflight", [sys.executable, "scripts/preflight.py"])):
                got = run(gate, copy, env=clean_env(), timeout=minutes * SEC_PER_MIN)
                if got.returncode:
                    return f"{name} failed: {(got.stdout + got.stderr)[-1500:]}"
        except subprocess.TimeoutExpired:
            return f"it took more than {minutes} minutes"
        must(["git", "fetch", "--quiet", str(copy), f"HEAD:refs/heads/loop/{task['id']}"], ROOT)
    return None


def has_branch(name: str) -> bool:
    return run(["git", "rev-parse", "--verify", "--quiet", f"refs/heads/loop/{name}"], ROOT).returncode == 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("file", type=Path)
    ap.add_argument("--rounds", type=int, choices=range(1, MOST_ROUNDS + 1), required=True)
    ap.add_argument("--minutes", type=int, choices=range(1, MOST_MINUTES + 1), required=True)
    ap.add_argument("--dollars", type=float, required=True)
    ap.add_argument("--claude", default="claude")
    a = ap.parse_args()
    if not 0 < a.dollars <= MOST_DOLLARS:
        ap.error(f"--dollars is more than 0 and at most {MOST_DOLLARS}")
    left = [t for t in tasks(a.file) if not has_branch(t["id"])]
    tried, why, blocked = Counter(), {}, []
    for n in range(1, a.rounds + 1):
        if not left:
            break
        task = left[0]
        tried[task["id"]] += 1
        again = f"The last try failed: {why[task['id']]}" if task["id"] in why else ""
        problem = one_round(task, again, a.claude, a.minutes, a.dollars)
        print(f"round {n}: {task['id']}: {problem or 'green, saved as loop/' + task['id']}", flush=True)
        why[task["id"]] = problem or ""
        if not problem or tried[task["id"]] == TRIES:
            left.pop(0)
            if problem:
                blocked.append(task["id"])
                print(f"BLOCKED: {task['id']} failed {TRIES} times. The next task starts.")
    print(f"loop: stopped. Blocked: {', '.join(blocked) or 'none'}. Not finished: "
          f"{', '.join(t['id'] for t in left) or 'none'}. Nothing was pushed.")
    return 1 if left or blocked else 0


if __name__ == "__main__":
    sys.exit(main())
