#!/usr/bin/env python3
"""Give a new app the same checks this one has. One list, one set of rules: a new app gets copies made from here, and
"compare" says when they have drifted apart. scripts/clone_starter.py runs this for a whole new project.
  questions                       prints the setup questions as a form; fill it in and save it as answers.yaml
  new FOLDER --answers FILE       makes the app's own list, answers, rules and gate from the form
  update FOLDER                   brings in what changed here since; the app keeps its answers, states and own checks
  compare FOLDER                  lists what is different; it changes nothing and fails when something is"""

import argparse
import json
import re
import sys
from pathlib import Path

import yaml

from common import ROOT, load_yaml, template
from saas_groups import FOLDER, KIT, LIST, NO, SETUP, STEPS, UNDECIDED, YES, load, sorting_problems

GATE = ".github/workflows/gate.yml"
REPO = re.compile(r"[\w.-]+/[\w.-]+")
SITE = re.compile(r"[a-z0-9-]+(?:\.[a-z0-9-]+)+")
HEAD = f"""# What this app must pass. Made by saas_new_app.py from one shared list: change shared words there, not here.
# Yours to change: state, enforced, by, covers and proof of each check, the settings, and checks of your own at the end.
# Which checks are asked depends on {SETUP}. What each one means, and what counts as proof, is in {KIT}.
"""
KEEP = ("state", "enforced", "by", "covers", "proof")
RULES = ["scripts/playbook/", "scripts/deadends/", "scripts/hooks/", "scripts/saas_dept_gate.py",
         "scripts/portable_gate.sh", ".github/", ".githooks/", ".cursor/", ".blueprint/starter/",
         ".blueprint/playbooks/"]
JOBS = {"gate": {"jobs": {"gate": "gate.yml"}, "covers": [""]},
        "gitleaks": {"jobs": {"gitleaks": "gate.yml"}, "covers": [""]},
        "every": {"all": True, "jobs": {"gitleaks": "gate.yml"}, "covers": [""]}}


def rewords(old: dict, new: dict) -> list[tuple[str, str]]:
    """This app's names and the new one's, longest first, so a part is never swapped before the whole."""
    (owner, name), (to_owner, to_name) = old["repo"].split("/"), new["repo"].split("/")
    boss = template()["required_fields"]["owner"].split()[0]  # who says yes: "the owner" in a new app
    return [(old["repo"], new["repo"]), (f"{{OWNER}}/{name}", f"{{OWNER}}/{to_name}"), (old["site"], new["site"]),
            (re.escape(old["site"]), re.escape(new["site"])), (owner, to_owner), (old["project"], new["project"]),
            (old["project"].lower(), re.sub(r"\W+", "_", new["project"].lower())),
            (boss.capitalize(), "the owner"), (boss, "the owner")]


def reword(text: str, words: list[tuple[str, str]]) -> str:
    for old, new in words:
        text = text.replace(old, new)
    return text


def row(check: dict) -> str:
    keys = ("id", "dept", "state", "enforced", "by", "covers", "proof", "name")
    return "  - { " + ", ".join(f"{k}: {check[k] if k in keys[:4] else json.dumps(check[k], ensure_ascii=False)}"
                                for k in keys if check.get(k) is not None) + " }"


def shared_check(check: dict, kit: dict, words: list[tuple[str, str]]) -> dict:
    """A check as a new app starts with it: its general name, nothing proven, and only this kit's own jobs behind it."""
    out = {"id": check["id"], "dept": check["dept"], "enforced": check["enforced"],
           "name": reword(kit.get("names", {}).get(check["id"], check["name"]), words)}
    if check["dept"] != STEPS:
        out["state"] = "unfinished"
    if check["id"] in kit["ships"]:
        return {**out, "by": check["by"].split(":")[0].split(" ")[0]}
    return {**out, "enforced": "read" if check["enforced"] in ("part", "full") else check["enforced"]}


def app_list(registry: dict, kit: dict, setup: dict, words: list, had: dict) -> str:
    """The new app's saas_departments.yaml. had is the one it has already, or nothing."""
    mine = {c["id"]: c for c in had.get("checks") or []}
    checks = [shared_check(c, kit, words) for c in registry["checks"] if c["id"] not in kit["own"]]
    known = {c["id"] for c in registry["checks"]}
    checks = [{**c, **{k: mine[c["id"]][k] for k in KEEP if k in mine[c["id"]]}} if c["id"] in mine else c
              for c in checks]
    checks += [c for i, c in mine.items() if i not in known]
    folders = setup["app_folders"]
    rules = [{**d, "rules": keep} for d in registry["departments"]
             if (keep := [r for r in d["rules"] if r["id"] in kit["static_rules"]])]
    start = {"version": registry["version"], "departments": rules, "allow_unfinished": True, "rule_files": RULES,
             "guard_names": registry["guard_names"], "test_folders": ["tests/", *(f"{f}tests/" for f in folders if f)],
             "look_covers": folders, "proof_jobs": JOBS}
    settings = {k: had.get(k, v) if k not in ("version", "guard_names") else v for k, v in start.items()}
    text = yaml.safe_dump(settings, sort_keys=False, allow_unicode=True, width=120)
    return HEAD + text + "checks:\n" + "\n".join(row(c) for c in checks) + "\n"


def app_kit(kit: dict, had: dict, words: list) -> str:
    """The sorting without this app's own checks. Groups and words the new app added itself stay."""
    out = {"groups": {**{g: v for g, v in (had.get("groups") or {}).items()}, **kit["groups"]},
           "own": had.get("own") or [], "means": {**(had.get("means") or {}), **kit["means"]},
           "partly": {**(had.get("partly") or {}), **kit["partly"]},
           "proof": {**(had.get("proof") or {}), **kit["proof"]}}
    note = "# How this app's list is sorted, and what each check means. Made by saas_new_app.py; see saas_groups.py.\n"
    return note + reword(yaml.safe_dump(out, sort_keys=False, allow_unicode=True, width=120), words)


def form(kit: dict, setup: dict | None = None) -> str:
    """The questions with their answers, or as an empty form."""
    said = setup or {"project": "", "repo": "", "site": "", "app_folders": ["web/"]}
    word = {YES: "yes", NO: "no", UNDECIDED: UNDECIDED}
    lines = ["# What this app is and does. Answer each question yes, no or undecided. The checks of a question",
             "# answered no or undecided aren't asked; undecided ones are named by the gate until somebody decides.",
             f"project: {json.dumps(said['project'])}  # its name",
             f"repo: {json.dumps(said['repo'])}  # owner/name on GitHub",
             f"site: {json.dumps(said['site'])}  # its address, like example.com",
             f"app_folders: {json.dumps(said['app_folders'])}  # where the app's own code and words are",
             f"pictures: {word[bool(said.get('pictures'))]}  "
             "# yes only for an app wholly in web/, once phone and laptop click tests take pictures of its screens",
             f"certificates_held: {json.dumps(said.get('certificates_held') or [])}  "
             "# only with the outside auditor's paper in hand",
             "answers:"]
    for g, group in kit["groups"].items():
        answer = word.get((said.get("answers") or {}).get(g), "")
        lines.append(f"  {g}: {answer}  # {group['ask']}".replace(":   #", ":  #"))
    return "\n".join(lines) + "\n"


def setup_problems(setup: dict, registry: dict, kit: dict) -> list[str]:
    out = [] if str(setup.get("project") or "").strip() else ["project: the app needs a name"]
    out += [] if REPO.fullmatch(str(setup.get("repo") or "")) else ["repo: must be owner/name"]
    out += [] if SITE.fullmatch(str(setup.get("site") or "")) else ["site: must be an address like example.com"]
    folders = setup.get("app_folders")
    good = isinstance(folders, list) and folders and all(isinstance(f, str) and f.endswith("/") for f in folders)
    out += [] if good else ["app_folders: list each folder, ending in /"]
    return out + [p for p in sorting_problems(registry, kit, setup) if p.startswith(SETUP)]


def plan(target: Path, setup: dict) -> dict[str, str]:
    """Every file the app should have, by path."""
    registry, (kit, ours) = load_yaml(ROOT / FOLDER / LIST), load(ROOT / FOLDER)
    if bad := setup_problems(setup, registry, kit):
        sys.exit("\n".join(bad))
    words = rewords(ours, setup)
    had, had_kit = (load_yaml(p) if (p := target / FOLDER / n).exists() else {} for n in (LIST, KIT))
    out = {path: reword((ROOT / path).read_text(), words) for path in kit["files"]}
    out[GATE] = reword((ROOT / kit["gate"]).read_text(), words)
    out[f"{FOLDER}/{LIST}"] = app_list(registry, kit, setup, words, had)
    out[f"{FOLDER}/{KIT}"] = app_kit(kit, had_kit, words)
    return out


def differences(target: Path, files: dict[str, str]) -> list[str]:
    return [p for p, text in files.items() if not (target / p).exists() or (target / p).read_text() != text]


def write(target: Path, files: dict[str, str]) -> None:
    for path, text in files.items():
        (target / path).parent.mkdir(parents=True, exist_ok=True)
        (target / path).write_text(text)


def install(target: Path, setup: dict) -> str:
    """Set up a new app's checks, and say what it got."""
    if (target / FOLDER / LIST).exists():
        sys.exit(f"{target} has its checks already; use update")
    if (target / GATE).exists():
        sys.exit(f"{target} has a {GATE} already; join the two by hand first")
    write(target, {**plan(target, setup), f"{FOLDER}/{SETUP}": form(load(ROOT / FOLDER)[0], setup)})
    ignore, line = target / ".gitignore", "__pycache__/"  # or running a check once would change the checks
    had = ignore.read_text() if ignore.exists() else ""
    if line not in had.splitlines():
        ignore.write_text(f"{had.rstrip()}\n{line}\n".lstrip())
    kit = load(target / FOLDER)[0]
    on = [g for g, a in setup["answers"].items() if a is YES]
    ids = {c["id"] for c in load_yaml(target / FOLDER / LIST)["checks"] if c["dept"] != STEPS}
    extra = {i for g in kit["groups"].values() for i in g["checks"]}
    asked_now = len(ids - extra) + sum(len(kit["groups"][g]["checks"]) for g in on)
    return (f"{setup['project']}: {asked_now} checks to answer, {len(ids - extra)} for every app and the rest for "
            f"{', '.join(on) or 'nothing more'}. Put these files on main first, in a commit of their own and not in a "
            "pull request: main's copy is the judge, so until it is there the gate is red for want of a file. "
            "Then, on GitHub, make main require the jobs gate and gitleaks."
            + ("" if "web/" in setup["app_folders"] else " The code rules in the list read only web/src and web/app."))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("do", choices=("questions", "new", "update", "compare"))
    ap.add_argument("folder", nargs="?")
    ap.add_argument("--answers")
    a = ap.parse_args()
    if a.do == "questions":
        print(form(load(ROOT / FOLDER)[0]), end="")
        return 0
    if not a.folder or (a.do == "new") != bool(a.answers):
        ap.error("new needs a folder and --answers; update and compare need only a folder")
    target = Path(a.folder).resolve()
    if a.do == "new":
        print(install(target, load_yaml(Path(a.answers))))
        return 0
    if target == ROOT:
        ap.error("that is the app the checks come from")
    if not (target / FOLDER / SETUP).exists():
        sys.exit(f"{target} has no {SETUP}; use new")
    files = plan(target, load_yaml(target / FOLDER / SETUP))
    changed = differences(target, files)
    print("\n".join(changed) or "nothing is different")
    if a.do == "update":
        write(target, {p: files[p] for p in changed})
        return 0
    return 1 if changed else 0


if __name__ == "__main__":
    sys.exit(main())
