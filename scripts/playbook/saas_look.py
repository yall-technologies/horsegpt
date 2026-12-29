"""Does a typed look say what was seen, or only fill the space? Used by saas_checks.py.
A look is one line in a proof file, in one of two forms:
  SAAS-014: holds | where: /horses | saw: the list painted in 1.1s on a phone
  SAAS-066: open | where: tracker:SaaS Dept Audit | saw: no outside security test yet | no worse: only a label changes
open is for an item the app hasn't finished: it is counted apart and never blocks, as Kinnon chose (2026-12-24), but
it must say why this change doesn't make the item worse. A step can't be open. Anything else blocks, partly included.
where is a page address, a file in this repository, or tracker:<tab>."""

import re

from common import ROOT
from proof_check import PROOF_ONLY

HOLDS, OPEN = "holds", "open"
MIN_SAW = 20
LINE = re.compile(
    r"([a-z-]+)\s*\|\s*where:\s*([^|]+?)\s*\|\s*saw:\s*([^|]+?)\s*(?:\|\s*no worse:\s*([^|]+))?", re.IGNORECASE)
PLACE = re.compile(r"/\S*|tracker:\S.*|https://(?:\w+\.)?horsegpt\.com\S*|https://github\.com/yall-technologies/horsegpt/\S+")
UNSEEN = re.compile(  # nobody looked: refused in every form
    r"\b(?:not|never|nobody|no one)\s+(?:\w+\s+)?(?:check|look|open|review|seen|inspect|tried)"
    r"|\b(?:didn'?t|did not|haven'?t) (?:\w+ )?(?:check|look|open|review|see|inspect|try)"
    r"|\bun(?:checked|seen|reviewed)\b"
    r"|\bassum|\bno time\b|\bprobably\b|\bshould be (?:fine|ok)|\bskipped\b", re.IGNORECASE)
UNMET = re.compile(  # seen, and not right: honest, so it can't be called holds
    r"\b(?:not|never|n't|nobody|no one|without)\s+(?:\w+\s+)?(?:test|ran|run|met|done|finished)|\buntested\b"
    r"|\bbroken\b|\bfail(?:s|ed|ing)?\b|\bpartly\b|\bunfinished\b", re.IGNORECASE)


def said_once(cid: str, proof: str, files: set[str]) -> tuple[str, str | None]:
    """The one line about a check in a proof file."""
    if proof not in files or not proof.startswith(PROOF_ONLY):
        return "", "needs a proof file"
    text = (ROOT / proof).read_text(errors="replace")
    said = [] if "saas_checks:" in text else re.findall(rf"^{re.escape(cid)}:[ \t]*(.*)$", text, re.MULTILINE)
    if len(said) == 1:
        return said[0].strip(), None
    return "", f"{proof} speaks about {cid} twice" if said else f"{proof} doesn't say what was seen for {cid}"


def read_look(cid: str, proof: str, files: set[str], places: set[str] | None = None,
              may_be_open: bool = False) -> tuple[str, str | None]:
    """What was seen for one check, and why it doesn't count. files may hold the look; places may be looked at."""
    line, why = said_once(cid, proof, files)
    return ("", why) if why else judge_line(cid, line, proof, places or files, may_be_open)


def judge_line(cid: str, line: str, proof: str, places: set[str], may_be_open: bool) -> tuple[str, str | None]:
    """The same, for a line already read."""
    m = LINE.fullmatch(line)
    if not m:
        return "", f"{proof} must say '{cid}: holds | where: <place> | saw: <what>'"
    result, where, saw, no_worse = m[1].lower(), m[2], m[3], (m[4] or "").strip()
    if result != HOLDS and not (result == OPEN and may_be_open):
        return "", f"the look says {result}: {saw}"
    if where not in places and not PLACE.fullmatch(where):
        return "", f"'{where}' is not a page address, a file here or a tracker tab"
    if len(saw) < MIN_SAW:
        return "", f"{proof} doesn't say what was seen for {cid}"
    if result == OPEN and len(no_worse) < MIN_SAW:
        return "", f"open needs '| no worse: <why this change leaves {cid} no worse>'"
    if doubt := UNSEEN.search(f"{saw} | {no_worse}") or (result == HOLDS and UNMET.search(saw)):
        return "", f"says it {result}, and also '{doubt[0]}'"
    return f"{saw} {no_worse}".strip(), None


def is_open(cid: str, proof: str, files: set[str]) -> bool:
    return said_once(cid, proof, files)[0].lower().startswith(OPEN)


def bare(saw: str, check: dict) -> str:
    """The look without the check's own id and name, so one sentence can't be stretched over many checks."""
    out = saw.lower().replace(check["id"].lower(), "").replace(check["name"].lower(), "")
    return re.sub(r"[^a-z]+", " ", out).strip()
