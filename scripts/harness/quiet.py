#!/usr/bin/env python3
"""Runs a command and shows only what matters, so a long log doesn't fill up a thread. The whole log is kept in a file
and its place is printed. The command's own exit code is passed on, so a red test stays red.
Usage: python3 scripts/harness/quiet.py [--tail 15] -- npm run test:unit"""

import argparse
import re
import subprocess
import sys
import tempfile
import time

TROUBLE = re.compile(
    r"\b(?:errors?|fail(?:ed|s|ures?)?|not ok|refused|denied|traceback|exception|panic|warnings?)\b|✗|✘|×", re.I)
NOTHING_WRONG = re.compile(r"\b(?:0|no) (?:errors?|fail(?:ed|ures?)?|warnings?)\b", re.I)
PASSED = re.compile(r"\s*(?:ok \d|# Subtest:|✓|✔)")  # a passing test may have "fails" in its name
COLOUR = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")
MOST, WIDEST = 40, 300  # lines of trouble shown, letters of a line


def short(line: str) -> str:
    return line if len(line) <= WIDEST else line[:WIDEST] + f" ... ({len(line)} letters)"


def digest(text: str, tail: int, red: bool = True) -> list[str]:
    """The lines that say something is wrong, then the last ones. What is left out is counted, never hidden.
    When the command passed, the lines are only counted: a green test run is full of tests about failing."""
    lines = [line for raw in COLOUR.sub("", text).splitlines() if (line := raw.rstrip())]
    last = lines[-tail:] if tail else []
    bad = [line for line in lines[:len(lines) - len(last)]
           if TROUBLE.search(NOTHING_WRONG.sub("", line)) and not PASSED.match(line)]
    if not red:
        return [f"it passed; {len(bad)} lines mention an error or a warning", *map(short, last)]
    out = [short(line) for line in bad[:MOST]]
    if len(bad) > MOST:
        out.append(f"... {len(bad) - MOST} more lines like these are in the log")
    return [*out, f"--- last {len(last)} of {len(lines)} lines", *map(short, last)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tail", type=int, default=15)
    ap.add_argument("command", nargs=argparse.REMAINDER)
    a = ap.parse_args()
    command = a.command[1:] if a.command[:1] == ["--"] else a.command
    if not command:
        ap.error("no command given")
    start = time.monotonic()
    with tempfile.NamedTemporaryFile("w+", prefix="quiet-", suffix=".log", delete=False, errors="replace") as log:
        try:
            code = subprocess.run(command, stdout=log, stderr=subprocess.STDOUT).returncode
        except FileNotFoundError:
            print(f"quiet: there is no command {command[0]}")
            return 127
        log.seek(0)
        text = log.read()
    print("\n".join(digest(text, a.tail, code != 0)))
    print(f"quiet: exit {code} in {time.monotonic() - start:.1f}s, {len(text):,} letters, whole log: {log.name}")
    return code if code >= 0 else 128 - code


if __name__ == "__main__":
    sys.exit(main())
