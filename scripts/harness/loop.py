#!/usr/bin/env python3
"""Works through small tasks, each in a fresh context, and stops by itself. Nobody has to watch it.
Each round has three copies in a folder that is thrown away. A new Claude that sees only this task edits the first; it
has no way to run a command there. The loop saves what changed in a second one that nothing else can reach. The task's
test and preflight.py then run on a clean third one, inside a box (box.py). Green becomes the local branch loop/<task>.
Red leaves nothing behind. Red twice is BLOCKED, and the next task starts.
What it can't do: push, merge, reach the live site or a database elsewhere, or change this folder's own files. A task
that changes the checks themselves, or whose test already passes, is refused.
Limits: --minutes and --dollars are for the WHOLE run. Each round gets an even share of what is left. A round that was
stopped, or doesn't say what it cost, counts as its full share. Claude's own limit is checked between its answers, so
the last answer can go a little over.
It needs a computer where Claude Code is signed in, like a laptop. Review and the go-live yes come after it.
Tasks file (yaml): tasks: [{id: short-name, do: "what to build", prove: "command that must pass"}]
Usage: python3 scripts/harness/loop.py tasks.yaml --rounds 4 --minutes 60 --dollars 5"""

import argparse
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

import box
import yaml

ROOT = Path(__file__).resolve().parents[2]
MOST_ROUNDS, MOST_MINUTES, MOST_DOLLARS, TRIES = 10, 240, 20, 2
SEC_PER_MIN = 60
GIT_SECONDS = 300
CENT = 0.01
PACKAGES = "web/node_modules"
PREFLIGHT = "scripts/harness/preflight.py"
KEEP_ENV = ("PATH", "LANG", "TERM", "SSL_CERT_FILE", "NODE_EXTRA_CA_CERTS")  # nothing with a key in it
CLAUDE_ENV = ("HOME", "TMPDIR", "HTTPS_PROXY", "NO_PROXY")  # Claude's own sign-in is added by its prefix
ONLY_FILES = ("--restricted", "--strict-mcp-config", "--no-session-persistence", "--tools", "Read,Edit,Write,Grep,Glob",
              "--permission-mode", "acceptEdits", "--output-format", "json")
# What judges the work. A task that could change it could pass itself.
JUDGES = re.compile(r"(scripts|\.github|\.claude|\.husky|\.blueprint/(playbooks|proof))/|web/(scripts|eslint)/|"
                    r"(.*/)?(\.git\w+|package(-lock)?\.json|\.npmrc|ruff\.toml|tsconfig[^/]*\.json|[^/]+\.config\.\w+)$|"
                    r"AGENTS\.yaml$", re.I)  # a Mac doesn't tell capitals apart
TESTS = re.compile(r"_test\.py$|\.(test|spec)\.\w+$|(^|/)tests?/")
LINKS = ("120000", "160000")  # git's marks for a link and for a folder that is its own repository
SAVED_BY = ("-c", "user.name=Claude", "-c", "user.email=noreply@anthropic.com", "-c", "core.hooksPath=/dev/null",
            "-c", "core.fsmonitor=false", "-c", "commit.gpgsign=false")
ASK = """Do this one task and nothing else: {do}
Read AGENTS.yaml first. Look for what already exists before writing anything new. Write the test too.
You can read and change files here, but not run anything. When you stop, this runs and must pass: {prove}
Then scripts/harness/preflight.py runs. Don't change what checks the work: scripts/, .github/, or any settings file.
Leave no placeholder, sample data or half-wired part. {again}"""


class Red(Exception):
    """This round failed. The loop goes on."""


class Refused(Red):
    """The task itself is wrong, so a second try can't help."""


@dataclass
class Left:
    """What the whole run may still use."""
    rounds: int
    until: float
    dollars: float

    def seconds(self) -> float:
        return self.until - time.monotonic()

    def spent(self) -> bool:
        return self.rounds < 1 or self.seconds() <= 0 or self.dollars < CENT


def run(command: list[str], where: Path, env: dict[str, str] | None = None,
        seconds: float = GIT_SECONDS) -> subprocess.CompletedProcess:
    """Runs it, and stops everything it started when the time is up or the loop itself is stopped."""
    if seconds <= 0:
        raise Red("the time for this round is up")
    going = subprocess.Popen(command, cwd=where, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                             stderr=subprocess.PIPE, text=True, errors="replace", start_new_session=True)
    try:
        out, err = going.communicate(timeout=seconds)
    except subprocess.TimeoutExpired:
        raise Red("it took longer than its share of the time") from None
    finally:
        try:
            os.killpg(going.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):  # nothing of it is left; macOS says "not permitted" for that
            pass
        going.wait()
        going.stdout.close()
        going.stderr.close()
    return subprocess.CompletedProcess(command, going.returncode, out, err)


def git(where: Path, *command: str) -> str:
    done = run(["git", *SAVED_BY, *command], where)
    if done.returncode:
        raise Red(f"git {command[0]} failed: {done.stderr[-500:]}")
    return done.stdout.strip()


def tasks(file: Path) -> list[dict]:
    found = (yaml.safe_load(file.read_text()) or {}).get("tasks") or []
    for t in found:
        if not all(isinstance(t.get(k), str) and t[k].strip() for k in ("id", "do", "prove")):
            raise SystemExit(f"loop: every task needs id, do and prove, in words: {t}")
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,50}", t["id"]):
            raise SystemExit(f"loop: a task id is small letters, numbers and dashes: {t['id']}")
    if len({t["id"] for t in found}) != len(found):
        raise SystemExit("loop: two tasks have the same id")
    return found


def clean_env(more: tuple[str, ...] = (), prefixes: tuple[str, ...] = ()) -> dict[str, str]:
    return {k: v for k, v in os.environ.items() if k in KEEP_ENV + more or (prefixes and k.startswith(prefixes))}


def box_env(scratch: Path) -> dict[str, str]:
    """No keys and an empty home folder. A test database counts only when it is on this same computer."""
    url = os.environ.get("DATABASE_URL", "")
    here = urlsplit(url).hostname in ("localhost", "127.0.0.1")
    return clean_env() | {"HOME": str(scratch), "TMPDIR": str(scratch)} | ({"DATABASE_URL": url} if here else {})


def own_files() -> tuple[str, str]:
    """What this folder looks like, to see afterwards that no round touched it."""
    return git(ROOT, "--no-optional-locks", "status", "--porcelain"), git(ROOT, "rev-parse", "HEAD")


def packages(copy: Path) -> None:
    """A real copy: through a link, a task's test could write in the original."""
    if (ROOT / PACKAGES).is_dir() and (copy / "web").is_dir():
        how = ["-cR"] if sys.platform == "darwin" else ["-a", "--reflink=auto"]
        if run(["cp", *how, str(ROOT / PACKAGES), str(copy / PACKAGES)], ROOT).returncode:
            raise Red("the installed packages couldn't be copied")


def fresh(held: Path, saved: Path, start: str) -> tuple[Path, Path]:
    """A clean checkout of what was saved, and an empty home folder for it."""
    room = Path(tempfile.mkdtemp(prefix="judge-", dir=held))
    copy, scratch = room / "copy", room / "home"
    scratch.mkdir()
    git(held, "clone", "--quiet", "--no-hardlinks", str(saved), str(copy))
    git(copy, "remote", "remove", "origin")
    git(copy, "update-ref", "refs/remotes/origin/main", start)  # what preflight compares with
    packages(copy)
    return copy, scratch


def judge(command: list[str], held: Path, saved: Path, start: str, seconds: float) -> subprocess.CompletedProcess:
    copy, scratch = fresh(held, saved, start)
    try:
        return run(box.boxed(command, copy, scratch, Path.home()), copy, box_env(scratch), seconds)
    finally:
        shutil.rmtree(copy.parent, ignore_errors=True)


def tail(done: subprocess.CompletedProcess) -> str:
    return (done.stdout + done.stderr)[-1500:]


def write(task: dict, again: str, claude: str, copy: Path, seconds: float, left: Left, dollars: float) -> None:
    """One new Claude edits the copy. Its cost comes off what is left, whatever happens."""
    cost = dollars
    try:
        ask = ASK.format(do=task["do"], prove=task["prove"], again=again)
        done = run([claude, "-p", ask, *ONLY_FILES, "--max-budget-usd", f"{dollars:.2f}"], copy,
                   clean_env(CLAUDE_ENV, ("CLAUDE_CODE_", "ANTHROPIC_")), seconds)
        try:
            said = json.loads(done.stdout)
            told = said.get("total_cost_usd")
        except (json.JSONDecodeError, AttributeError):
            said, told = {}, None
        if isinstance(told, int | float) and told >= 0:
            cost = told
        if done.returncode or said.get("is_error"):
            raise Red(f"Claude stopped with an error: {tail(done)[-600:]}")
    finally:
        left.dollars -= cost


def save(copy: Path, saved: Path, start: str, name: str) -> list[str]:
    """Keeps what changed where nothing the task wrote can reach. Gives the names of older tests it changed."""
    mine = ("--git-dir", str(saved), "--work-tree", str(copy))
    git(copy, *mine, "add", "-A")
    lines = git(copy, *mine, "diff", "--cached", "--raw", "--no-renames", start).splitlines()
    changed = [(line.split()[1], line.split()[4], line.split("\t", 1)[1]) for line in lines]
    if not changed:
        raise Red("nothing was changed")
    if bad := [f for _, _, f in changed if JUDGES.match(f.strip('"'))]:
        raise Red(f"it changed what checks the work: {', '.join(bad[:5])}")
    if bad := [f for mode, _, f in changed if mode in LINKS]:
        raise Red(f"it added a link or another repository: {', '.join(bad[:5])}")
    git(copy, *mine, "commit", "--quiet", "--no-verify", "-m", f"Loop: {name}")  # the checks run just after this
    return [f for _, how, f in changed if how != "A" and TESTS.search(f)]


def one_round(task: dict, again: str, claude: str, left: Left) -> str:
    """What to say about a green round, which is saved as a branch. Anything else raises Red and leaves nothing."""
    until = time.monotonic() + left.seconds() / left.rounds
    dollars = left.dollars / left.rounds
    left.rounds -= 1
    with tempfile.TemporaryDirectory(prefix="loop-", ignore_cleanup_errors=True) as name:
        held = Path(name).resolve()
        copy, saved, start = open_copy(held)
        prove = ["bash", "-c", task["prove"]]
        if not again and not judge(prove, held, saved, start, until - time.monotonic()).returncode:
            raise Refused("its test already passes before anything is built, so it would prove nothing")
        write(task, again, claude, copy, until - time.monotonic(), left, dollars)
        older = save(copy, saved, start, task["id"])
        done = judge(prove, held, saved, start, until - time.monotonic())
        if done.returncode:
            raise Red(f"its test failed: {tail(done)}")
        done = judge([sys.executable, PREFLIGHT], held, saved, start, until - time.monotonic())
        if done.returncode not in (0, 2):
            raise Red(f"preflight failed: {tail(done)}")
        git(ROOT, "fetch", "--quiet", "--no-tags", str(saved), f"HEAD:refs/heads/loop/{task['id']}")
    note = f". It changed older tests, read them: {', '.join(older)}" if older else ""
    return f"green, saved as loop/{task['id']}{note}"


def open_copy(held: Path) -> tuple[Path, Path, str]:
    """The copy Claude edits, the record it can't reach, and the commit both start from."""
    copy, saved = held / "copy", held / "saved.git"
    git(ROOT, "clone", "--quiet", "--no-hardlinks", str(ROOT), str(copy))
    git(copy, "remote", "remove", "origin")
    shutil.copytree(copy / ".git", saved)
    return copy, saved, git(copy, "rev-parse", "HEAD")


def ready(claude: str, left: Left) -> None:
    """Stops before any money is spent when no task could pass here."""
    box.kind()
    if shutil.which(claude) is None or "--restricted" not in run([claude, "--help"], ROOT).stdout:
        raise SystemExit("loop: Claude Code isn't here, or is too old to be kept to its own copy. Update it first.")
    with tempfile.TemporaryDirectory(prefix="loop-", ignore_cleanup_errors=True) as name:
        held = Path(name).resolve()
        _, saved, start = open_copy(held)
        done = judge([sys.executable, PREFLIGHT], held, saved, start, left.seconds())
    if done.returncode not in (0, 2):
        raise SystemExit(f"loop: the last commit doesn't pass preflight here, so no task could.\n{tail(done)}")
    if done.returncode:
        lacking = [line for line in done.stdout.splitlines() if line.startswith("NOT RUN HERE")]
        print("Some checks can't run on this computer, and GitHub has to run them later:\n" + "\n".join(lacking))


def has_branch(name: str) -> bool:
    return run(["git", "rev-parse", "--verify", "--quiet", f"refs/heads/loop/{name}"], ROOT).returncode == 0


def work(todo: list[dict], claude: str, left: Left) -> int:
    before, tried, why, blocked = own_files(), Counter(), {}, []
    while todo and not left.spent():
        task = todo[0]
        tried[task["id"]] += 1
        again = f"The last try failed: {why[task['id']]}" if task["id"] in why else ""
        try:
            said, why[task["id"]] = one_round(task, again, claude, left), ""
        except Red as problem:
            said = why[task["id"]] = str(problem)
            if isinstance(problem, Refused):
                tried[task["id"]] = TRIES
        print(f"{task['id']}: {said}", flush=True)
        if own_files() != before:
            raise SystemExit("loop: files in this folder changed while it ran. Stopped. Look at git status first.")
        if not why[task["id"]] or tried[task["id"]] == TRIES:
            todo.pop(0)
            if why[task["id"]]:
                blocked.append(task["id"])
                print(f"BLOCKED: {task['id']}. The reason is just above.")
    print(f"loop: stopped. Blocked: {', '.join(blocked) or 'none'}. "
          f"Not finished: {', '.join(t['id'] for t in todo) or 'none'}. Left over: {left.rounds} rounds, "
          f"{max(0, left.seconds()) / SEC_PER_MIN:.0f} minutes, {max(0, left.dollars):.2f} dollars. "
          "Nothing was pushed.")
    return 1 if todo or blocked else 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("file", type=Path)
    ap.add_argument("--rounds", type=int, choices=range(1, MOST_ROUNDS + 1), required=True)
    ap.add_argument("--minutes", type=float, required=True, help="for the whole run")
    ap.add_argument("--dollars", type=float, required=True, help="for the whole run")
    ap.add_argument("--claude", default="claude")
    a = ap.parse_args()
    if not 0 < a.dollars <= MOST_DOLLARS or not 0 < a.minutes <= MOST_MINUTES:
        ap.error(f"--dollars is at most {MOST_DOLLARS} and --minutes at most {MOST_MINUTES}, both for the whole run")
    signal.signal(signal.SIGTERM, lambda *_: sys.exit("loop: stopped from outside. Nothing was saved from this round."))
    left = Left(a.rounds, time.monotonic() + a.minutes * SEC_PER_MIN, a.dollars)
    try:
        todo = [t for t in tasks(a.file) if not has_branch(t["id"])]
        if todo:
            ready(a.claude, left)
        return work(todo, a.claude, left)
    except Red as problem:
        raise SystemExit(f"loop: stopped before a task began: {problem}") from None


if __name__ == "__main__":
    sys.exit(main())
