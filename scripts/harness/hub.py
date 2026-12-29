"""What GitHub says, asked through its own tool (gh), for confidence_gate.py and batch_merge.py.
Anything that can't be read is Trouble, never a yes."""

import json
import re
import subprocess
from pathlib import Path

from confidence_gate import ITSELF, SETTINGS, hit, with_history
from pieces import PROOF, Piece, Trouble, git, md_files, papers_missing, says, slug, touched, words_in

MAIN, PAGE, OPEN_PAGES = "main", 100, 10
GATE, ANSWERS_STEP = "gate", "All SaaS checks and steps answered"  # the one step that waits for the owner's yes
TITLE, RED = "Together: ", "Result: red"
PIECE_LINE = re.compile(r"^Piece: #(\d+) ([0-9a-f]{40})$", re.M)
REVIEWED = re.compile(r"VERIFIED for commit ([0-9a-f]{40})\b")
TRUSTED = ("OWNER", "MEMBER", "COLLABORATOR")
OK, WAIT, BAD = "green", "still running", "red"


def ask_gh(method: str, path: str, body: dict | None = None):
    feed = None if body is None else json.dumps(body)
    got = subprocess.run(["gh", "api", "-X", method, path, *(["--input", "-"] if body is not None else [])],
                         capture_output=True, text=True, input=feed)
    if got.returncode:
        raise Trouble(f"GitHub didn't do {method} {path.split('?')[0]}: {got.stderr.strip()[-200:]}")
    return json.loads(got.stdout or "null")


class Hub:
    def __init__(self, root: Path, ask=ask_gh, judge=papers_missing) -> None:
        self.root, self.ask, self.judge = root, ask, judge
        where = git(root, "remote", "get-url", "origin").strip()
        self.repo = "repos/" + "/".join(re.split(r"[:/]", where.removesuffix(".git"))[-2:])
        self.base = f"origin/{MAIN}"

    def get(self, path: str):
        return self.ask("GET", f"{self.repo}/{path}")

    def pages(self, path: str, key: str | None = None) -> list[dict]:
        out: list[dict] = []
        for page in range(1, OPEN_PAGES + 1):
            got = self.get(f"{path}{'&' if '?' in path else '?'}per_page={PAGE}&page={page}")
            got = got[key] if key else got
            out += got
            if len(got) < PAGE:
                return out
        raise Trouble(f"GitHub has more than {PAGE * OPEN_PAGES} of {path}")

    def refresh(self, *commits: str) -> None:
        git(self.root, "fetch", "--quiet", "origin", f"+refs/heads/{MAIN}:refs/remotes/origin/{MAIN}", *commits)

    # checks

    def required(self) -> set[str]:
        rules = self.get(f"rules/branches/{MAIN}")
        names = {c["context"] for r in rules if r["type"] == "required_status_checks"
                 for c in r["parameters"]["required_status_checks"]}
        if GATE not in names:
            raise Trouble("GitHub no longer requires the gate on main")
        return names

    def checks(self, commit: str) -> dict[str, dict]:
        """The newest run of each check GitHub Actions made on this exact commit."""
        runs: dict[str, dict] = {}
        for r in self.pages(f"commits/{commit}/check-runs", "check_runs"):
            if (r.get("app") or {}).get("slug") == "github-actions" and r["head_sha"] == commit:
                if r["name"] not in runs or r["id"] > runs[r["name"]]["id"]:
                    runs[r["name"]] = r
        return runs

    def state(self, commit: str, yes_may_be_missing: bool) -> tuple[str, list[str]]:
        """Whether every check main needs is green on this commit, and the ones that aren't."""
        runs, waiting, bad = self.checks(commit), [], []
        for name in sorted(self.required()):
            r = runs.get(name)
            if r is None or r["status"] != "completed":
                waiting.append(f"GitHub's check '{name}' has not finished")
            elif r["conclusion"] != "success" and not (
                    name == GATE and yes_may_be_missing and self.only_answers_red(r["id"])):
                bad.append(f"GitHub's check '{name}' is not green")
        return (BAD if bad else WAIT if waiting else OK), bad + waiting

    def only_answers_red(self, job: int) -> bool:
        steps = self.get(f"actions/jobs/{job}")["steps"]
        red = [s["name"] for s in steps if s["conclusion"] != "success"]
        return bool(red) and all(n.startswith(ANSWERS_STEP) for n in red)

    # pieces

    def piece(self, pull: dict, rules: dict, rows: list | None, known: str = "") -> Piece:
        """One pull request with everything against it, stopping at the first group of reasons to save time."""
        number, commit, branch = pull["number"], pull["head"]["sha"], pull["head"]["ref"]
        blank = Piece(number, pull["title"], branch, commit)

        def no(*why: str) -> Piece:
            return Piece(number, pull["title"], branch, commit, waits_for=why)

        if pull["state"] != "open" or pull["base"]["ref"] != MAIN:
            return no("it isn't open for main")
        if (pull["head"]["repo"] or {}).get("id") != pull["base"]["repo"]["id"]:
            return no("it comes from another copy of the repository")
        if known and commit != known:
            return no("it has a new commit")
        if not says(self.root, "cat-file", "-e", f"{commit}^{{commit}}"):
            self.refresh(commit)
        record = self.record(commit, branch)
        found = set(REVIEWED.findall(record))
        if len(found) != 1:
            return no("no outside review says VERIFIED in its record")
        state, why = self.state(commit, yes_may_be_missing=True)
        if state != OK:
            return no(*why)
        if md := md_files(self.root, self.base, commit):
            return no(f"it has an .md file ({md[0]})")
        if papers := self.judge(self.root, self.base, commit, branch):
            return no(*papers)
        files, lines = touched(self.root, self.base, commit)
        words = words_in(self.root, self.base, commit, rules["points_off"]["risky"]["words"])
        full = Piece(blank.number, blank.title, branch, commit, files, lines, words)
        return with_history(full, rows, self.base, found.pop(), self.root)

    def record(self, commit: str, branch: str) -> str:
        """The text of the record this branch adds, or nothing."""
        names = git(self.root, "diff", "--name-only", "-z", "--diff-filter=A", f"{self.base}...{commit}", "--", PROOF)
        mine = [n for n in names.split("\0") if n.endswith(f"/{slug(branch)}.yaml")]
        return "\n".join(git(self.root, "show", f"{commit}:{n}") for n in mine)

    def pieces(self, rules: dict, rows: list | None) -> list[Piece]:
        self.refresh()
        pulls = [p for p in self.pages("pulls?state=open&sort=created&direction=asc")
                 if not p["title"].startswith(TITLE)]
        out = []
        for p in pulls:
            try:
                out.append(self.piece(p, rules, rows))
            except Trouble as err:
                out.append(Piece(p["number"], p["title"], p["head"]["ref"], p["head"]["sha"], waits_for=(str(err),)))
        return out

    # batches made earlier

    def red_before(self) -> list[list[str]]:
        """The commits in each batch that failed. Read from GitHub, so every machine knows it."""
        closed = self.get(f"pulls?state=closed&sort=updated&direction=desc&per_page={PAGE}")
        return [[c for _, c in PIECE_LINE.findall(p["body"] or "")] for p in closed
                if p["title"].startswith(TITLE) and not p.get("merged_at") and RED in (p["body"] or "")]

    def split_before(self) -> frozenset[str]:
        return frozenset(c for group in self.red_before() for c in group)

    # the switch

    def switch(self, rules: dict) -> int | None:
        """The number of the one open switch issue, opened by someone who may write here."""
        found = [i for i in self.get(f"issues?state=open&labels={rules['switch_label']}&per_page={PAGE}")
                 if "pull_request" not in i and i.get("author_association") in TRUSTED]
        return found[0]["number"] if len(found) == 1 else None

    def why_off(self, rules: dict) -> str | None:
        """Why nothing may go live by itself now, or None when it may."""
        ours = SETTINGS.relative_to(SETTINGS.parents[2]).as_posix()
        if not says(self.root, "cat-file", "-e", f"{self.base}:{ours}"):
            return "OFF: the script isn't live yet"
        changed = git(self.root, "diff", "--name-only", self.base, "--", "scripts/harness", "scripts/playbook", ours)
        if own := hit(changed.split(), ITSELF):
            return f"OFF: {own} here is not the copy on main"
        try:
            return None if self.switch(rules) else "OFF: there is no open switch issue"
        except Trouble as err:
            return f"OFF: the switch could not be read ({err})"
