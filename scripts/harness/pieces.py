"""What git says about one finished pull request, a "piece", and how pieces are put together. No network here.
Used by confidence_gate.py, batch_merge.py and GitHub's gate (batch_checks.py)."""

import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

PROOF = ".blueprint/proof/"
JUDGE = Path(__file__).resolve().parents[1] / "playbook" / "saas_checks.py"
NO_MD = (".md", ".mdx", ".markdown")
ME = {f"GIT_{who}_{what}": to for who in ("AUTHOR", "COMMITTER")
      for what, to in (("NAME", "HorseGPT batches"), ("EMAIL", "noreply@anthropic.com"))}
JUDGE_ENDS = "still owed after the merge:"  # saas_checks.py prints its problems, then this line
# Lines that only say the owner's yes isn't in the piece's own record. The batch paper holds it instead.
ONLY_THE_YES = re.compile(r"(?:STEP-15\b|new-playbook NP-5\b)")
JUDGE_MINUTES = 10


def slug(text: str) -> str:
    """The same as in scripts/playbook/common.py: how a branch name becomes a file name."""
    return "".join(c if c.isalnum() else "-" for c in text.lower()).strip("-")


class Trouble(Exception):
    """Something could not be read or done, so the answer is no."""


@dataclass(frozen=True)
class Piece:
    number: int
    title: str
    branch: str
    commit: str
    files: frozenset[str] = frozenset()
    lines: int = 0
    words: tuple[str, ...] = ()
    failed: int | None = None  # reviews that said no; None when nobody could tell
    waits_for: tuple[str, ...] = field(default=())  # what keeps it from being finished
    letters: int = 0  # added plus removed, so one endless line isn't small
    needs_person: tuple[str, ...] = ("nobody looked at what it changes",)  # why no score is enough for it


def git(where: Path, *args: str, env: dict | None = None, feed: str | None = None) -> str:
    got = subprocess.run(["git", *args], cwd=where, capture_output=True, text=True, errors="replace", input=feed,
                         env={**os.environ, **(env or {})})
    if got.returncode:
        raise Trouble(f"git {args[0]}: {(got.stderr or got.stdout).strip()[-300:]}")
    return got.stdout


def says(where: Path, *args: str) -> bool:
    return subprocess.run(["git", *args], cwd=where, capture_output=True).returncode == 0


def touched(where: Path, base: str, head: str) -> tuple[frozenset[str], int]:
    """Every file and line a piece changes. A renamed file counts under both names. Proof papers don't count."""
    files, lines = set(), 0
    for row in git(where, "diff", "--numstat", "-z", "--no-renames", f"{base}...{head}").split("\0"):
        if row:
            added, removed, name = row.split("\t", 2)
            if not name.startswith(PROOF):
                files.add(name)
                lines += sum(int(n) for n in (added, removed) if n != "-")
    return frozenset(files), lines


def changed_lines(where: Path, base: str, head: str) -> str:
    """Every added or removed line. Only a newline ends a line: other odd breaks could hide the rest of it."""
    text = git(where, "diff", "-U0", "--no-renames", "--no-ext-diff", "--text", f"{base}...{head}", "--", ".",
               f":(exclude){PROOF}")
    out, inside = [], False
    for x in text.split("\n"):
        inside = x.startswith("@@") or (inside and not x.startswith("diff --git "))
        if inside and x[:1] in ("+", "-"):
            out.append(x[1:])
    return "\n".join(out)


def words_in(where: Path, base: str, head: str, looked_for: list[str]) -> tuple[str, ...]:
    lines = changed_lines(where, base, head)
    return tuple(w for w in looked_for if re.search(w, lines, re.I))


def md_files(where: Path, base: str, head: str) -> list[str]:
    names = git(where, "diff", "--name-only", "-z", "--no-renames", "--diff-filter=d", f"{base}...{head}").split("\0")
    return [n for n in names if n.lower().endswith(NO_MD)]


def share(a: frozenset[str], b: frozenset[str]) -> str | None:
    """A file both change. Big and small letters are the same file on a Mac, and a file can sit where a folder was."""
    one, two = {f.casefold() for f in a}, {f.casefold() for f in b}
    for f in sorted(one):
        if f in two:
            return f
    for mine, other in ((one, two), (two, one)):
        for f in sorted(mine):
            if any(str(up) in other for up in Path(f).parents):
                return f
    return None


def together(where: Path, base: str, commits: list[tuple[int, str]]) -> str:
    """One commit that holds main and every piece, merged in order. Touches no working copy. A clash is Trouble."""
    tip = git(where, "rev-parse", f"{base}^{{commit}}").strip()
    for number, commit in commits:
        try:
            tree = git(where, "merge-tree", "--write-tree", tip, commit).split()[0]
        except Trouble as err:
            raise Trouble(f"#{number} doesn't join cleanly: {err}") from err
        tip = git(where, "commit-tree", tree, "-p", tip, "-p", commit, "-m", f"Together: #{number}", env=ME).strip()
    return tip


def add_file(where: Path, tip: str, name: str, text: str, message: str) -> str:
    """A commit on top of tip that adds one file, again without a working copy."""
    with tempfile.TemporaryDirectory() as held:
        env = {**ME, "GIT_INDEX_FILE": str(Path(held) / "index")}
        blob = git(where, "hash-object", "-w", "--stdin", feed=text).strip()
        git(where, "read-tree", tip, env=env)
        git(where, "update-index", "--add", "--cacheinfo", f"100644,{blob},{name}", env=env)
        return git(where, "commit-tree", git(where, "write-tree", env=env).strip(), "-p", tip, "-m", message,
                   env=env).strip()


def differs(where: Path, a: str, b: str) -> set[str]:
    return {f for f in git(where, "diff", "--name-only", "-z", "--no-renames", a, b).split("\0") if f}


def papers_missing(where: Path, base: str, commit: str, branch: str, gate_seen: bool = False) -> list[str]:
    """The gate's own check of all the answers and the outside review, run on the piece's own commit.
    Many records prove a check with "this job", which means the gate. Outside it that proof is refused, unless the
    caller has just seen on GitHub that the gate's other steps are green on this very commit: gate_seen.
    Only a missing yes from the owner is let through here; whoever calls this must hold one, or the score."""
    main = git(where, "rev-parse", f"{base}^{{commit}}").strip()
    with tempfile.TemporaryDirectory(prefix="piece-") as held:
        copy = str(Path(held) / "copy")
        git(where, "worktree", "add", "--quiet", "--detach", copy, commit)
        try:
            got = subprocess.run([sys.executable, str(JUDGE), "--base", main, "--branch", branch], cwd=copy,
                                 capture_output=True, text=True, env={**os.environ, "PLAYBOOK_ROOT": copy,
                                                               **({"GITHUB_JOB": "gate"} if gate_seen else {})},
                                 timeout=JUDGE_MINUTES * 60)
        except subprocess.TimeoutExpired:
            return ["checking its papers took too long"]
        finally:
            git(where, "worktree", "remove", "--force", copy)
    said, ended, _ = got.stdout.partition(JUDGE_ENDS)
    if not ended:
        return [f"its papers could not be checked: {(got.stderr or got.stdout).strip()[-200:]}"]
    return [x for x in said.splitlines() if x.strip() and not ONLY_THE_YES.match(x)]
