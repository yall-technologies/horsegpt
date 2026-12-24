"""Does a typed look say what was seen, or only fill the space? Used by saas_checks.py.
A look is one line in a proof file:  SAAS-014: holds | where: /horses | saw: the list painted in 1.1s on a phone
Only 'holds' is accepted. Partly, broken or unchecked are honest answers, and each one blocks: a step or check that
isn't met stops the work. where is a page address, a file in this repository, or tracker:<tab>."""

import re

from common import ROOT
from proof_check import PROOF_ONLY

HOLDS = "holds"
MIN_SAW = 20
LINE = re.compile(r"([a-z-]+)\s*\|\s*where:\s*([^|]+?)\s*\|\s*saw:\s*(.+)", re.IGNORECASE)
PLACE = re.compile(r"/\S*|tracker:\S.*|https://(?:\w+\.)?horsegpt\.com\S*|https://github\.com/yall-technologies/horsegpt/\S+")
DOUBT = re.compile(
    r"\b(?:not|never|n't|nobody|no one|without)\s+(?:\w+\s+)?(?:check|look|test|open|review|ran|run|seen|inspect|tried)"
    r"|\bdidn'?t (?:check|look|test|open|review|run)|\bun(?:checked|tested|seen|reviewed)\b"
    r"|\bbroken\b|\bfail(?:s|ed|ing)?\b|\bpartly\b|\bnot (?:fully )?met\b|\bskipped\b", re.IGNORECASE)


def read_look(cid: str, proof: str, files: set[str], places: set[str] | None = None) -> tuple[str, str | None]:
    """What was seen for one check, and why it doesn't count. files may hold the look; places may be looked at."""
    if proof not in files or not proof.startswith(PROOF_ONLY):
        return "", "needs a proof file"
    text = (ROOT / proof).read_text(errors="replace")
    said = [] if "saas_checks:" in text else re.findall(rf"^{re.escape(cid)}:[ \t]*(.*)$", text, re.MULTILINE)
    if not said:  # a record of answers can't prove itself
        return "", f"{proof} doesn't say what was seen for {cid}"
    if len(said) > 1:
        return "", f"{proof} speaks about {cid} twice"
    m = LINE.fullmatch(said[0].strip())
    if not m:
        return "", f"{proof} must say '{cid}: holds | where: <place> | saw: <what>'"
    result, where, saw = m[1].lower(), m[2], m[3].strip()
    if result != HOLDS:
        return "", f"the look says {result}: {saw}"
    if where not in (places or files) and not PLACE.fullmatch(where):
        return "", f"'{where}' is not a page address, a file here or a tracker tab"
    if len(saw) < MIN_SAW:
        return "", f"{proof} doesn't say what was seen for {cid}"
    if doubt := DOUBT.search(saw):
        return "", f"says it holds, and also '{doubt[0]}'"
    return saw, None


def bare(saw: str, check: dict) -> str:
    """The look without the check's own id and name, so one sentence can't be stretched over many checks."""
    out = saw.lower().replace(check["id"].lower(), "").replace(check["name"].lower(), "")
    return re.sub(r"[^a-z]+", " ", out).strip()
