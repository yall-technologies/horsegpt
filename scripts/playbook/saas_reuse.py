"""Kept proof: a check about the whole app proven once, and used again until something it covers changes.
One file per check and proving, .blueprint/proof/whole-app/SAAS-040/<branch-slug>.yaml, the last seen on main counts:
  check: SAAS-040
  commit: <the commit it was proven on, 40 letters>
  seen_at: 2026-12-29T18:00:00Z
  look: "holds | where: tracker:Handoffs | saw: the backup of Dec 29 restored to an empty copy, every count the same"
  evidence: [https://...]
  built_by: session_...
  reviewed_by: session_...
A record then answers { status: reused, proof: <that file> }. The rules are in whole_app.yaml, never in the proof.
So does a change to the check's own row in saas_departments.yaml. A kept file is never changed or removed.
Whatever can't be read, dated or placed makes a proof stale. A check that a GitHub job covers is never reused."""

import re
from datetime import UTC, datetime, timedelta
from functools import cache
from pathlib import Path

import yaml

from common import load_yaml, path_match
from proof_check import PROOF_ONLY, git, names
from saas_look import HOLDS, OPEN, bare, judge_line
from saas_proof import OneKey, people_problem
from saas_signoff import vouch_problem

RULES = Path(__file__).with_name("whole_app.yaml")  # main's copy judges, never the one being checked
RULES_NAME = "scripts/playbook/whole_app.yaml"
KEPT = ".blueprint/proof/whole-app/"
LIST_NAME = "scripts/playbook/saas_departments.yaml"
KEYS = {"check", "commit", "seen_at", "look", "evidence", "built_by", "reviewed_by"}
RULE_KEYS = {"days", "cannot_touch", "because", "switches", "accounts"}
COMMIT = re.compile(r"[0-9a-f]{40}")
LINK = re.compile(r"https://\S{8,}")
MIN_BECAUSE = 20


def now() -> datetime:
    return datetime.now(UTC)


@cache
def rules() -> dict:
    return load_yaml(RULES) if RULES.exists() else {}


def rule_problems(book: dict, checks: dict[str, dict], by_job: tuple[str, ...]) -> list[str]:
    """Mistakes in whole_app.yaml itself. One mistake and nothing can be reused."""
    out, limits, areas = [], book.get("limits") or {}, book.get("areas") or {}
    for cid, rule in (book.get("checks") or {}).items():
        check, extra = checks.get(cid), set(rule) - RULE_KEYS
        most = min([limits.get("days", 0), *(limits.get(k, 0) for k in ("switches", "accounts") if rule.get(k))])
        if check is None or not cid.startswith("SAAS-") or check["enforced"] in by_job:
            out.append(f"{cid}: only a SaaS check that no GitHub job covers can be kept")
        if extra:
            out.append(f"{cid}: unknown words {', '.join(sorted(extra))}")
        if type(rule.get("days")) is not int or not 0 < rule["days"] <= most:
            out.append(f"{cid}: days must be 1 to {most}")
        if unknown := set(rule.get("cannot_touch") or []) - set(areas):
            out.append(f"{cid}: no area called {', '.join(sorted(unknown))}")
        if len(str(rule.get("because") or "")) < MIN_BECAUSE:
            out.append(f"{cid}: because must say why those areas can't touch it")
    return [f"whole_app.yaml {p}" for p in out]


def touched(files: set[str] | None, rule: dict, areas: dict) -> str | None:
    """The first change that could undo a proof. A file no area names could be anything, so it counts."""
    if files is None:
        return "git can't tell what changed since"
    harmless = set(rule.get("cannot_touch") or [])
    for f in sorted(f for f in files if not f.startswith(PROOF_ONLY)):
        inside = {a for a, globs in areas.items() if any(path_match(f, g) for g in globs)}
        if not inside:
            return f"{f} changed since, and no area names it"
        if inside - harmless:
            return f"{f} changed since ({', '.join(sorted(inside - harmless))})"
    return None


def when(value) -> datetime | None:
    """A time with its zone. One without a zone could be hours off, so it doesn't count."""
    try:
        got = value if isinstance(value, datetime) else datetime.fromisoformat(str(value))
    except ValueError:
        return None
    return got if got.tzinfo else None


def parse(text: str) -> dict:
    loader = OneKey(text)
    try:
        data = loader.get_single_data()
    except (yaml.YAMLError, ValueError, TypeError):  # a date that doesn't exist, or a list as a key
        return {}
    finally:
        loader.dispose()
    return data if isinstance(data, dict) else {}


def check_of(path: str) -> str:
    """The check a kept proof's folder names."""
    return path.removeprefix(KEPT).split("/")[0]


def words(cid: str, ref: str, path: str) -> str:
    """What a kept proof says was seen, as it stands at ref."""
    look = str(parse(git("show", f"{ref}:{path}").stdout).get("look"))
    return judge_line(cid, look, path, set(), True)[0]


@cache
def rows(sha: str) -> dict:
    """Each check's row in the check list at one commit, without what says how far it has got."""
    try:
        data = yaml.safe_load(git("show", f"{sha}:{LIST_NAME}").stdout)
        return {c["id"]: {k: v for k, v in c.items() if k not in ("state", "proof")} for c in data["checks"]}
    except (yaml.YAMLError, ValueError, TypeError, KeyError, AttributeError):
        return {}


def shape_problem(path: str, kept: dict) -> str | None:
    """Is this a whole proof of the check its folder names?"""
    cid = check_of(path)
    if set(kept) != KEYS:
        return f"a kept proof holds exactly {', '.join(sorted(KEYS))}"
    if kept["check"] != cid:
        return f"the proof is about {kept['check']}, not {cid}"
    if not COMMIT.fullmatch(str(kept["commit"])):
        return "commit must be a full commit id"
    links = kept["evidence"]
    if not isinstance(links, list) or not links or not all(LINK.fullmatch(str(e)) for e in links):
        return "evidence must be a list of links"
    return people_problem(kept) or judge_line(cid, str(kept["look"]), path, set(), True)[1]


def stale(kept: dict, rule: dict, areas: dict, head: str, landed: datetime) -> str | None:
    """Why a proof no longer counts at head. landed is when it reached main, which its writer can't choose."""
    commit, seen = str(kept["commit"]), when(kept["seen_at"])
    if git("merge-base", "--is-ancestor", commit, head).returncode:
        return "it was made on a commit that is not in this code"
    made = when(git("show", "-s", "--format=%cI", commit).stdout.strip())
    if seen is None or made is None or not made <= seen <= min(landed, now()):
        return "seen_at must be a time with its zone, after its commit and before it reached main"
    if now() - seen > timedelta(days=rule["days"]):
        return f"it is older than {rule['days']} days"
    row = rows(commit).get(kept["check"])
    if row is None or row != rows(git("rev-parse", head).stdout.strip()).get(kept["check"]):
        return "the check's own wording changed since, or the check list can't be read"
    return touched(names(commit, head), rule, areas)


def kept_ids(base: str) -> set[str]:
    """The checks with any kept proof on main."""
    paths = git("ls-tree", "-r", "--name-only", "-z", base, "--", KEPT).stdout.split("\0")
    return {check_of(p) for p in paths if p}


def newest(cid: str, base: str) -> tuple[str, dict, datetime] | None:
    """The proof of a check seen last, good or bad. An older good one never stands in for it.
    A look counts from when it was seen, or from when it reached main if that is earlier or its date can't be read:
    so an unreadable date still beats every older look, yet a later good look can replace it. Counting it as newest of
    all would leave the check stuck for good, as a kept file can't be removed."""
    found = []
    for path in git("ls-tree", "-r", "--name-only", "-z", base, "--", f"{KEPT}{cid}/").stdout.split("\0"):
        if path:
            log = git("log", "-1", "--first-parent", "-m", "--format=%cI", base, "--", path).stdout
            landed = when(log.strip()) or datetime.min.replace(tzinfo=UTC)
            kept = parse(git("show", f"{base}:{path}").stdout)
            found.append((min(when(kept.get("seen_at")) or landed, landed), landed, path, kept))
    if not found:
        return None
    _, landed, path, kept = max(found, key=lambda f: f[:3])
    return path, kept, landed


def kept_problem(cid: str, base: str, head: str, book: dict) -> tuple[str, str | None]:
    """The newest proof of a check, and why it can't be used at head."""
    rule = (book.get("checks") or {}).get(cid)
    if rule is None:
        return "", "whole_app.yaml doesn't list it, so its proof can't be kept"
    if (got := newest(cid, base)) is None:
        return "", "no kept proof of it is on main"
    path, kept, landed = got
    why = shape_problem(path, kept)
    if not why and not str(kept["look"]).lower().startswith(HOLDS):
        why = f"the newest look says {OPEN}"
    return path, why or stale(kept, rule, book.get("areas") or {}, head, landed)


def reuse_problem(cid: str, proof: str, base: str, book: dict) -> str | None:
    """Why a reused answer doesn't count."""
    path, why = kept_problem(cid, base, "HEAD", book)
    if path and proof != path:
        return f"the newest kept proof is {path}, not {proof or 'nothing'}"
    return f"the kept proof can't be reused: {why}" if why else None


def added_problems(added: set[str], base: str, book: dict, record: dict) -> list[str]:
    """Proofs this pull request wants to keep. Each good one is signed for by name by the inspector."""
    out = []
    for path in sorted(p for p in added if p.startswith(KEPT)):
        cid = check_of(path)
        rule, kept = (book.get("checks") or {}).get(cid), parse(git("show", f"HEAD:{path}").stdout)
        why = None if rule and path.count("/") == KEPT.count("/") + 1 else "whole_app.yaml doesn't list that check"
        why = why or shape_problem(path, kept) or stale(kept, rule, book.get("areas") or {}, "HEAD", now())
        if not why and str(kept["look"]).lower().startswith(HOLDS):
            why = vouch_problem(record, base, path, str(kept["built_by"]))
        out += [f"{path}: {why}"] if why else []
    return out


def kept_edits(base: str) -> list[str]:
    """Kept proofs on main that this pull request changes or removes. No signature excuses it."""
    other = names("--diff-filter=a", f"{base}...HEAD") or set()  # a small a: everything but added
    return [f"{f}: a kept proof on main is never changed or removed; add a new one"
            for f in sorted(other) if f.startswith(KEPT)]


def kept_looks(reasons: dict[str, set[str]], added: set[str], base: str, checks: dict[str, dict]) -> None:
    """Count the words of added kept proofs, and of main's newest ones that say the same as an added one."""
    new = set()
    for path in (p for p in added if p.startswith(KEPT) and check_of(p) in checks):
        check = checks[check_of(path)]
        if said := bare(words(check["id"], "HEAD", path), check):
            new.add(said)
            reasons[said].add(check["dept"])
    for cid in kept_ids(base) & set(checks):  # two old copies on main alone never join: only new words are matched
        if (said := bare(words(cid, base, newest(cid, base)[0]), checks[cid])) in new:
            reasons[said].add(checks[cid]["dept"])
