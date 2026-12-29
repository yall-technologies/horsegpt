#!/usr/bin/env python3
"""Two promises read from the app's own files, for SAAS-223 and SAAS-228. The gate runs it on every pull request.
1. No page, word list or badge says the company holds a certificate, report or standing it doesn't hold. A company can't
   give itself a SOC 2 report or an ISO certificate. What is really held is in saas_setup.yaml, certificates_held.
2. No screen or code takes a card number: people type it only into the payment provider's own page or box.
It reads files, so words in ads, emails sent by hand, store pages and drawn inside a picture still need a look, and so
does a claim put together from parts of two files. Honest words it refuses, like a plan for an audit, need rewording.
Usage: python3 scripts/playbook/saas_claims.py"""

import re
import sys
from pathlib import Path

from common import ROOT
from proof_check import git
from saas_groups import load
from saas_seen import BLOCK, inside_tags, line_of, opened_spaces, shown, tidy

CCPA = r"(?:ccpa|cpra(?! approved| sanctioned))"  # CPRA is a rodeo association too
STANDARDS = {
    "SOC 1": r"soc[\s_-]{0,9}1(?!\d)",
    "SOC 2": r"(?:soc[\s_-]{0,9}(?:2|ii|two)(?!\d)|type[\s_-]?(?:2|ii)[\s_-]soc)",
    "SOC 3": r"soc[\s_-]{0,9}3(?!\d)",
    "ISO 27001": r"iso(?:[\s/_-]?iec)?[\s_-]{0,9}27001",
    "ISO 42001": r"iso(?:[\s/_-]?iec)?[\s_-]{0,9}42001",
    "PCI DSS": r"pci(?:[\s_-]?dss)?",
    "HITRUST": r"hitrust",
    "HIPAA": r"hipaa",
    "GDPR": r"gdpr",
    "CCPA": CCPA,
}
LAWS = {"HIPAA", "GDPR", "CCPA"}  # nobody gives a report on these, and "report" beside one is an ordinary word
SAYS = (r"(?:certifi\w+|complian\w+|compl(?:y|ies)\b|accredit\w+|attest\w+|audited|approved(?!_for)"
        r"|verified(?! (?:accounts|members) only)|certificad\w+|cumpl\w+|conforme)")
# Words that make a claim only right beside the name: ordinary ones a sentence away say something else.
BESIDE = (r"(?:ready|registered|secured?|friendly|validated|aligned|badge|seal|meets?|exceeds?|follow(?:s|ed)?"
          r"|pass(?:ed|es)?)")
ANY = re.compile("|".join(STANDARDS.values()), re.I)
PAPER = rf"(?:{BESIDE}|reports?|audits?|type[\s_-]?(?:[12]|ii?)|level[\s_-]?(?:[1-4]|one)|h[oe]lds?|have|has|got)"
GAP = r"(?:[^.!?;{}]|\}\s*\{){0,40}?"  # the same sentence, or a heading and the words under it
NEAR = r"[\s,:_/\"'()-]{1,4}(?:\w+[\s_-]+){0,2}?"  # at most two words between
TICK = "[✓✔☑✅]"
YES = rf"(?:\s*{TICK}|\w*[\"']?\s*[:=]\s*[\"']?(?:true|yes)\b)"  # a row of ticks, or soc2: true
START = r"(?:(?<![a-z0-9])|(?-i:(?<=[a-z0-9])(?=[A-Z])))"  # a new word, isSoc2Certified included
END = r"(?:(?![a-z])|(?-i:(?=[A-Z][a-z])))"
OFF = re.compile(r"\w*[\"']?\s*[:=]\s*(?:false|null|undefined)\b", re.I)  # certified: false
NOT = re.compile(r"\b(not|never|neither|none|cannot|\w+n['’]t|without|ningún|sin|no)\b", re.I)
# A "not" counts only when nothing but these stand between it and the claim: "Don't worry, we're certified" is a claim.
ANY_NAME = "|".join(STANDARDS.values())
NOUN = rf"a|an|any|yet|currently|or|nor|dss|type|ii?|[12]|{ANY_NAME}|{SAYS}|{PAPER}"
JOIN = (rf"{NOUN}|the|to|be|been|being|is|are|was|were|we|it|that|this|for|with|by|claim|says?|said|have|has|had|holds?"
        r"|call|of|our|pages?|anything|something|ourselves|itself|un|una|el|la|con")
ONLY = {"no": re.compile(rf"(?:[\s\"'“”/-]|\b(?:{NOUN})\b)*", re.I)}  # "no" speaks only of the thing named next
LINK = re.compile(rf"(?:[\s\"'“”/-]|\b(?:{JOIN})\b)*", re.I)
# Another company's own standing may be said, when it alone is what the sentence is about.
OTHERS = re.compile(rf"(?:^|[.!?;:>\"“({BLOCK}]|\b(?:because|since)\b)\s*(?:Stripe|Supabase|Vercel|Twilio|Cloudflare"
                    r"|Plaid|Adyen|PayPal|Square|AWS|Amazon|Google Cloud|Microsoft Azure|GitHub)\s+"
                    r"(?:is|holds|has|keeps|stays)(?:\s+(?:a|an|the|its|fully))*\s*$")
AND_US = re.compile(r"\bwe(?:['’]re| are)\b|\b(?:so|as) (?:are|is|do|does)\b|\b(?:too|also|both|us|as well|like)\b",
                    re.I)
MAYBE = re.compile(r"soc|iso|pci|hipaa|gdpr|ccpa|cpra|hitrust", re.I)  # most files hold none, and are passed over fast
CARDS = re.compile(r"card|cc[\s_-]?n|cc-|cvc|cvv|tarjeta|\bpan\b|(?:[\d•*x#]{4}\W){3}[\d•*x#]{4}", re.I)
WORDS = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".html", ".vue", ".svelte", ".svg", ".txt", ".xml",
         ".sql", ".py",
         ".rb", ".php", ".swift", ".kt", ".dart", ".yaml", ".yml", ".css", ".strings", ".webmanifest", ".mdx"}
PICTURES = {".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".ico", ".pdf"}
# Test files aren't shown to anybody, but only at the top of an app's folder: any deeper it can be a page's address.
TESTS = re.compile(r"^(?:(?!(?:app|pages|public|static|routes|src|components|lib)/)[^/]+/)?(?:supabase/)?"
                   r"(?:tests?|__tests__|e2e)/|\.(?:test|spec)\.(?:[cm]?[jt]sx?|py)$")
NUMBER = r"(?:(?:credit|debit)[\s_-]?)?card[\s_-]?(?:number|num|no|cvc|cvv)|cc[\s_-]?(?:number|num|no|cvc|cvv)"
CARD = re.compile(  # names of boxes and of what is typed into them
    r"""auto-?complete\s*[=:]\s*[{]?["'`]cc-|\bcc-(?:number|csc|exp)\b|\[?\bcard\]?\[(?:number|cvc)\]"""
    rf"""|\b(?:name|id|htmlFor|for|key|type)\s*[=:]\s*[{{]?["'`](?:{NUMBER}|pan|cvc|cvv|(?:credit|debit)[_-]?card)\b"""
    rf"""|\b(?:{NUMBER.replace("[\\s_-]?", "_?")})\b["'`]?\s*[:=?,\])}}]"""
    r"""|\bset(?:credit|debit)?(?:card|cc)_?(?:number|num|no|cvc|cvv)\b"""
    r"""|\b(?:cvc|cvv)2?\b["'`]?\s*[:=,?})]|\.(?:cvc|cvv)\b|\bpan\s*=\s*\{"""
    r"""|placeholder\s*[=:]\s*[{]?["'`](?:[\d•*x#]{4}\W){3}[\d•*x#]{4}"""
    r"""|\bcard["']?\s*[:=]\s*\{(?=[^{}]*\bexp(?:_?month|_?year|iry)?\b)[^{}]*\bnumber\b""", re.I)
TYPED = re.compile(r"\bcard(?:Details|Data|Info|Form)?\??\.number\b|\.\.\.card\s*,\s*number\b", re.I)
# Another kind of card can have a number, so card.number counts only in a file that has a box to type in.
BOX = re.compile(r"<\s*(?:input|\w*(?:Input|Field|Box))\b")
# Words a person reads. Other kinds of card have numbers too, and "we never see your card number" is a promise.
WORD = (r"(?:(?<!punch )(?<!member )(?<!membership )(?<!race )(?<!score )(?<!horse )(?<!stall )(?<!id )(?<!gift )"
        r"(?<!report )(?<!business )\bcard[\s_-]*(?:number|num\b|no\b)|n[uú]mero de (?:la |su |tu )?tarjeta"
        r"|\bnumber on (?:the |your )?card\b|\b(?:cvc|cvv)\b)")
SAFE = re.compile(r"\b(?:never|not|nunca|no|\w+n['’]t)\b[^.]{0,25}\b(?:see|keep|store|share|ask|have|need|reach|touch"
                  r"|save|take|seen|kept|stored|shared|saved|asked|taken|ve|guarda|pide|sees|keeps|stores|shares|asks|takes)\b"
                  r"|\b(?:stays?|safe with|goes only|only to|is handled)\b", re.I)
SHORT = 60  # a label or a button is no longer than this; a longer line is a sentence about cards
LABELS = re.compile(r"<(label|legend|th|dt)\b.*?</\1\s*>", re.I | re.S)
NAMED = re.compile(r"""\b(?:aria-?label|label|placeholder|title|legend|hint|helper\w*|alt|caption|heading"""
                   r"""|prompt)["']?\s*[=:]\s*\{?\s*(?:t\(\s*)?(["'`])(.*?)\1""", re.I | re.S)
PIECE = re.compile(rf"""[^"`<>{{}}{BLOCK}]+""")  # one string, or one stretch of words between two tags


def denied(text: str, start: int, end: int) -> bool:
    """Is this the plain opposite of a claim? The "not" may stand before the name or between the two parts."""
    if OFF.match(text, end):
        return True
    for m in NOT.finditer(text, max(0, start - 60), end):
        between = text[m.end():start if m.end() <= start else end]
        if ONLY.get(m[1].lower(), LINK).fullmatch(between):
            return True
    return False


def of_another(text: str, start: int, end: int) -> bool:
    rest = re.split(rf"[.!?;{BLOCK}]", text[end:end + 200])[0]
    verb = re.match(r"(?:holds|has)\b", text[start:end], re.I)  # it may be the word the claim starts with
    head = text[max(0, start - 80):start + (verb.end() if verb else 0)]
    return bool(OTHERS.search(head)) and not AND_US.search(text[start:end] + rest)


def claims(text: str, held: set[str]) -> list[tuple[int, str]]:
    """Each place that says a standard is met or held, by line."""
    if not MAYBE.search(text):
        return []
    tidied, out = tidy(text), []
    # Looked at three ways, as "2</b>certified" is one word on the screen and two in the writer's mind.
    views = [v for v in dict.fromkeys((shown(tidied), shown(tidied, " "), inside_tags(tidied))) if ANY.search(v)]
    for name, words in STANDARDS.items():
        if name in held or not any(re.search(words, v, re.I) for v in views):
            continue
        it, tight = rf"{START}{words}{END}", BESIDE if name in LAWS else PAPER
        near = it.replace(CCPA, "ccpa")
        for both in (rf"{it}{GAP}{START}{SAYS}|{START}{SAYS}{GAP}{it}",
                     rf"{near}{NEAR}{START}{tight}{END}|{START}{tight}{END}{NEAR}{near}",
                     rf"{near}{YES}|{TICK}\s*{near}"):
            out += [(line_of(v, m.start()), name) for v in views for m in re.finditer(both, v, re.I)
                    if not denied(v, *m.span()) and not of_another(v, *m.span())]
    return sorted(set(out))


def card_words(tidied: str) -> list[tuple[int, str]]:
    """Labels that ask for a card number, wherever in the label it stands, and short lines that do."""
    found = [(line_of(tidied, m.start()), shown(m[0], " ")) for m in LABELS.finditer(tidied)]
    found += [(line_of(tidied, m.start()), m[2]) for m in NAMED.finditer(tidied)]
    start = re.compile(rf"\W*(?:(?:your|enter|the|credit|debit|full|new|or)\s+){{0,3}}{WORD}(?!\()", re.I)
    for view in (shown(tidied), shown(tidied, " ")):
        found += [(line_of(view, m.start()), m[0]) for m in PIECE.finditer(view)
                  if len(m[0].strip()) <= SHORT and start.match(m[0])]
    return [(line, said.strip()) for line, said in found if re.search(WORD, said, re.I) and not SAFE.search(said)]


def cards(text: str) -> list[tuple[int, str]]:
    """Each place that takes a card number or its code, by line."""
    if not CARDS.search(text):
        return []
    tidied = opened_spaces(tidy(text))
    hits = [*CARD.finditer(tidied), *(TYPED.finditer(tidied) if BOX.search(tidied) else ())]
    found = card_words(tidied) + [(line_of(tidied, m.start()), m[0]) for m in hits]
    return sorted(dict(reversed(found)).items())  # one for each line


def file_problems(path: str, text: str, held: set[str]) -> list[str]:
    out = [f"{path}:{line}: says something about {name} that only an outside paper can say" for line, name in
           claims(text, held)]
    return out + [f"{path}:{line}: takes a card number or code ('{said.strip()[:40]}'); only the payment provider's "
                  "own page may" for line, said in cards(text)]


def badge_problem(path: str, held: set[str]) -> str | None:
    p = Path(path)
    named = (n for n, words in STANDARDS.items() if n not in held and
             re.search(rf"(?<![a-z]){words}(?![a-z])", p.stem, re.I))
    name = next(named, None) if p.suffix.lower() in PICTURES else None
    return f"{path}: looks like a {name} badge, and none is held" if name else None


def problems(setup: dict) -> tuple[list[str], int]:
    held, folders = set(setup.get("certificates_held") or []), tuple(setup.get("app_folders") or [""])
    out = [f"certificates_held: '{h}' is not one of {', '.join(STANDARDS)}" for h in sorted(held - set(STANDARDS))]
    files = [f for f in git("ls-files", "-z").stdout.split("\0") if f.startswith(folders) and not TESTS.search(f)]
    for f in (f for f in files if f and (ROOT / f).is_file()):
        out += [b] if (b := badge_problem(f, held)) else []
        if Path(f).suffix.lower() in WORDS:
            out += file_problems(f, (ROOT / f).read_text(errors="replace"), held)
    return out, len(files)


def main() -> int:
    found, count = problems(load(ROOT / "scripts" / "playbook")[1])
    print("\n".join(found) if found else "claims: nothing claimed that isn't held, and no box for a card number")
    print(f"claims: {count or 'NO'} files read, {len(found)} problems")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
