"""The inspector's verdict and Kinnon's yes, read from the pull request's own record. Used by saas_checks.py.
The gate runs before the merge, so every before_merge step of the playbook must be done here, not only listed:
  steps:
    NP-4: { status: done, evidence: [{ kind: inspector_verdict, by: session_..., verdict: "VERIFIED for commit <sha>",
            signs: [web/tests/unit/a.test.mjs, SAAS-014] }] }
    NP-5: { status: done, evidence: [{ kind: approval, ref: <id of Kinnon's message or tap>, commit: <sha> }] }
signs names each check newly called proven, each check made looser and each test cut that the inspector accepted.
GitHub can't prove who typed these: every session uses one account."""

import re

from common import PROOF, slug, template
from proof_check import VERDICT, git, step_problems, triggered, verdict_problem
from saas_proof import SESSION, commit_problem, load_strict

MESSAGE = re.compile(r"cmsg_[A-Za-z0-9]{20,}")


def evidence(record: dict, kind: str) -> list[dict]:
    steps = [s for s in (record.get("steps") or {}).values() if isinstance(s, dict) and s.get("status") == "done"]
    return [e for s in steps for e in s.get("evidence") or [] if isinstance(e, dict) and e.get("kind") == kind]


def verdict_ok(e: dict, built: str, base: str) -> str | None:
    by = str(e.get("by") or "")
    if not SESSION.fullmatch(by) or by == built:
        return "the inspector's verdict must name an inspector session that isn't the builder"
    return verdict_problem(str(e.get("verdict") or ""), base)


def signed(record: dict, base: str) -> set[str]:
    """What an accepted verdict signed for by name."""
    built = str((record.get("saas_people") or {}).get("built_by") or "")
    good = [e for e in evidence(record, "inspector_verdict") if not verdict_ok(e, built, base)]
    return {str(s) for e in good for s in e.get("signs") or []}


def blob(commit: str, path: str) -> str | None:
    """The id of a file's contents at a commit; None when it isn't there."""
    r = git("rev-parse", f"{commit}:{path}")
    return None if r.returncode else r.stdout.strip()


def vouch_problem(record: dict, base: str, path: str, maker: str) -> str | None:
    """Why no signature covers this file: by name, from a session that didn't make it, on these very words."""
    built = str((record.get("saas_people") or {}).get("built_by") or "")
    good = [e for e in evidence(record, "inspector_verdict")
            if path in (e.get("signs") or []) and not verdict_ok(e, built, base)]
    if not good:
        return "the inspector's verdict must sign for it by name"
    if not (others := [e for e in good if e["by"] != maker]):
        return "the inspector who signed it is the session that proved it (its built_by)"
    here = blob("HEAD", path)
    if any(blob(VERDICT.match(e["verdict"].strip())[1], path) == here for e in others):
        return None
    return "the file differs from what the inspector signed: the verdict's commit must hold it as it is now"


def signoff_problems(record: dict, base: str) -> list[str]:
    built = str((record.get("saas_people") or {}).get("built_by") or "")
    verdicts, yeses = evidence(record, "inspector_verdict"), evidence(record, "approval")
    out = [] if verdicts else ["STEP-13: no inspector's verdict in the record"]
    out += [f"STEP-13: {why}" for e in verdicts if (why := verdict_ok(e, built, base))]
    out += [] if yeses else ["STEP-15: no yes from Kinnon in the record"]
    for e in yeses:
        if not MESSAGE.fullmatch(str(e.get("ref") or "")):
            out.append("STEP-15: Kinnon's yes must give the id of the message or tap it came in")
        elif why := commit_problem(str(e.get("commit") or ""), base):
            out.append(f"STEP-15: Kinnon's yes: {why}")
    return out


def merge_problems(branch: str, files: list[str], base: str) -> list[str]:
    """Every step due before the merge, for each playbook these files fall under, with none left as 'awaiting'."""
    kinds, out = template()["evidence_kinds"], []
    for pid in triggered(files):
        path = PROOF / pid / f"{slug(branch)}.yaml"
        record = load_strict(path) if path.exists() else {}
        out += step_problems(pid, record, kinds, files, base, "merge")[0]
    return out
