"""The logged way past a live look that is still owed. Used by saas_screens.py.
A security fix or a database run can't always wait until someone has looked at the last screen change on the live site.
Its own record then says so. The gate prints it, its own pictures are still needed, and the look stays owed:
  urgent: { kind: security, approval: cmsg_..., why: "what can't wait, in words that give nothing away" }
Kinnon's yes has to be for going ahead of the look, not only for going live, so a finished step holds it by itself:
  - { kind: approval, covers: urgent, ref: cmsg_... }
Only one change may go ahead of the same look. That a change really is a security fix, and that the words in Kinnon's
message are a yes to this, can't be told from here: the inspector reads both."""

import re

from changed_screens import CODE_LINE, lines
from common import APPROVAL_ID
from proof_check import git
from saas_signoff import evidence

KINDS = {"security": None, "database": "web/supabase/migrations/"}  # and the files such a change must hold
FEWEST_WORDS = 5
WORD = re.compile(r"[A-Za-z]{3,}")


def asked_well(record: dict, changed: set[str], base: str) -> str | None:
    """What is wrong with this record's own request, if anything."""
    asked = record.get("urgent")
    said = asked if isinstance(asked, dict) else {}
    kind, yes = said.get("kind"), str(said.get("approval") or "")
    if kind not in KINDS:
        return f"urgent: kind must be {' or '.join(KINDS)}"
    if KINDS[kind] and not any(f.startswith(KINDS[kind]) and CODE_LINE.search(lines(base, f)) for f in changed):
        return f"urgent: this changes nothing in {KINDS[kind]}, so it is not a {kind} run"
    if len({w.lower() for w in WORD.findall(str(said.get("why") or ""))}) < FEWEST_WORDS:
        return "urgent: why must say in real words what can't wait"
    named = {e.get("ref") for e in evidence(record, "approval") if e.get("covers") == "urgent"}
    if not APPROVAL_ID.fullmatch(yes) or yes not in named:
        return "urgent: no finished step holds Kinnon's yes to going ahead of the look (kind approval, covers urgent)"
    return None


def merged_before(record: str, other: str, base: str) -> bool:
    """Was one record already on main when another one arrived there?"""
    came = git("log", "--first-parent", "-m", "--diff-filter=A", "--format=%H", base, "--", other).stdout.split()
    return bool(came) and git("cat-file", "-e", f"{came[-1]}^1:{record}").returncode == 0


def went_ahead(urgents: dict[str, dict], owed: list[str], base: str) -> str | None:
    """An earlier urgent change that already passed over a look which is still owed."""
    return next((u for u in urgents for look in owed if merged_before(look, u, base)), None)


def urgent_problem(record: dict, changed: set[str], urgents: dict[str, dict], owed: list[str], base: str) -> str | None:
    if why := asked_well(record, changed, base):
        return why
    if first := went_ahead(urgents, owed, base):
        return f"urgent: {first} already went ahead of a look that is still owed; look at the live site first"
    return None
