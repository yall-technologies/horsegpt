#!/usr/bin/env python3
"""Two promises read from the app's own files, for SAAS-223 and SAAS-228. The gate runs it on every pull request.
1. No page, word list or badge says the company holds a certificate, report or standing it doesn't hold. A company can't
   give itself a SOC 2 report or an ISO certificate. What is really held is in saas_setup.yaml, certificates_held.
2. No screen or code takes a card number: people type it only into the payment provider's own page or box.
It reads files, so words in ads, emails sent by hand, store pages and drawn inside a picture still need a look.
Usage: python3 scripts/playbook/saas_claims.py"""

import re
import sys
from pathlib import Path

from common import ROOT
from proof_check import git
from saas_groups import load

STANDARDS = {
    "SOC 2": r"soc[\s_-]?(?:2|ii)(?![\d])",
    "ISO 27001": r"iso(?:[\s/_-]?iec)?[\s_-]?27001",
    "ISO 42001": r"iso(?:[\s/_-]?iec)?[\s_-]?42001",
    "PCI DSS": r"pci(?:[\s_-]?dss)?",
    "HIPAA": r"hipaa",
    "GDPR": r"gdpr",
    "CCPA": r"(?:ccpa|cpra)",
}
SAYS = (r"(?:certifi\w+|complian\w+|compl(?:y|ies)\b|accredit\w+|attest\w+|audited|approved|verified"
        r"|certificad\w+|cumpl\w+|conforme)")
GAP = r"(?:[^.!?;{}\n]|\n(?!\s*\n)){0,40}?"  # the same sentence, over a line break too
NOT = re.compile(r"\b(?:not|never|neither|isn'?t|aren'?t|don'?t|doesn'?t|without|ningún|sin|no)\b[^.!?;]{0,30}$", re.I)
TAG = re.compile(r"</?[a-z][^<>]{0,200}>", re.I)
WORDS = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".html", ".vue", ".svelte", ".svg", ".txt", ".xml",
         ".sql", ".py",
         ".rb", ".php", ".swift", ".kt", ".dart", ".yaml", ".yml", ".css", ".strings", ".webmanifest", ".mdx"}
PICTURES = {".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".ico", ".pdf"}
TESTS = re.compile(r"(?:^|/)(?:tests?|__tests__|e2e)/|\.(?:test|spec)\.\w+$")
CARD = re.compile(
    r"""auto-?complete\s*[=:]\s*[{]?["'`]cc-|\bcc-(?:number|csc|exp)\b|\bcard\[number\]|\bcard\[cvc\]"""
    r"""|\b(?:name|id|htmlFor|for|key|type)\s*[=:]\s*[{]?["'`](?:credit|debit)?[_-]?card[_-]?(?:number|num|no|cvc|cvv)\b"""
    r"""|\b(?:credit|debit)?card_?(?:number|cvc|cvv)\b\s*[:=?]|["'`](?:cvv|cvc)["'`]"""
    r"""|placeholder\s*=\s*[{]?["'`](?:card number|\d{4} \d{4} \d{4} \d{4})""", re.I)


def claims(text: str, held: set[str]) -> list[tuple[int, str]]:
    """Each place that says a standard is met or held, by line."""
    plain, out = TAG.sub(lambda m: " " * len(m[0]), text), []
    for name, words in STANDARDS.items():
        if name in held:
            continue
        both = rf"(?<![a-z0-9]){words}(?![a-z]){GAP}\b{SAYS}|\b{SAYS}{GAP}(?<![a-z0-9]){words}(?![a-z])"
        for m in re.finditer(both, plain, re.I):
            if not NOT.search(plain[max(0, m.start() - 40):m.start()]) and not NOT.search(m[0]):
                out.append((plain.count("\n", 0, m.start()) + 1, name))
    return sorted(set(out))


def file_problems(path: str, text: str, held: set[str]) -> list[str]:
    out = [f"{path}:{line}: says something about {name} that only an outside paper can say" for line, name in
           claims(text, held)]
    return out + [f"{path}:{text.count(chr(10), 0, m.start()) + 1}: takes a card number or code "
                  f"('{m[0].strip()[:40]}'); only the payment provider's own page may" for m in CARD.finditer(text)]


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
