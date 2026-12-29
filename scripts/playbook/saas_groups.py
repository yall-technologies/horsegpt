"""Which checks does this app have to answer? Used by saas_checks.py.
The list is saas_departments.yaml, for every app. saas_kit.yaml sorts it into groups, each with one plain question, and
saas_setup.yaml holds this app's answers. A check in no group is asked of every app. A group is left out only when its
question is answered no or undecided, so a missing file, group or answer always means the check is asked."""

from pathlib import Path

import yaml

from changed_screens import all_screens, unread_screens
from common import ROOT, load_yaml
from proof_check import git

HERE = Path(__file__).parent  # main's copies judge, never the ones being checked
LIST, KIT, SETUP = "saas_departments.yaml", "saas_kit.yaml", "saas_setup.yaml"
FOLDER = "scripts/playbook"
YES, NO, UNDECIDED = True, False, "undecided"  # yaml reads yes and no as true and false
STEPS = "STEPS"
WORDS = ("means", "proof", "names", "partly")  # what the sorting says about a check, and so what it asks for


def left_out(kit: dict, setup: dict) -> dict[str, str]:
    """Each check that isn't asked, and the group that leaves it out."""
    answers = setup.get("answers") or {}
    off = [g for g in kit.get("groups") or {} if answers.get(g, YES) in (NO, UNDECIDED)]
    return {cid: g for g in off for cid in kit["groups"][g]["checks"]}


def asked(registry: dict, kit: dict, setup: dict) -> dict:
    """The list with only the checks this app must answer, and its other settings beside it."""
    out = left_out(kit, setup)
    return {**registry, "checks": [c for c in registry["checks"] if c["id"] not in out],
            "pictures": setup.get("pictures") is not False}


def load(folder: Path = HERE) -> tuple[dict, dict]:
    return tuple(load_yaml(p) if (p := folder / name).exists() else {} for name in (KIT, SETUP))


def sorting_problems(registry: dict, kit: dict, setup: dict) -> list[str]:
    """Is every question answered, and does the sorting name only real checks, each once?"""
    groups, answers = kit.get("groups") or {}, setup.get("answers") or {}
    ids, seen, out = {c["id"] for c in registry["checks"]}, set(kit.get("own") or []), []
    for g, group in groups.items():
        if answers.get(g) not in (YES, NO, UNDECIDED):
            out.append(f"{SETUP}: '{group['ask']}' ({g}) needs yes, no or undecided")
        for cid in group["checks"]:
            if cid not in ids or cid in seen:
                out.append(f"{KIT}: {cid} in {g} is {'sorted twice' if cid in seen else 'not a check'}")
            seen.add(cid)
    folders = setup.get("app_folders") or [""]
    if setup.get("pictures") is not False and not all(str(f).split("/")[0] == "web" for f in folders):
        out.append(f"{SETUP}: pictures can only be yes when the whole app is in web/; no picture of a screen anywhere "
                   "else would be asked for, so answer no")
    out += [f"{SETUP}: {g} is not a question in {KIT}" for g in answers if g not in groups]
    shared = {c["id"] for c in registry["checks"] if c["dept"] != STEPS} - set(kit.get("own") or [])
    out += [f"{KIT}: means doesn't say what {cid} asks for" for cid in sorted(shared - set(kit.get("means") or {}))]
    return out


def read_at(ref: str, name: str) -> dict:
    got = git("show", f"{ref}:{FOLDER}/{name}")
    data = {} if got.returncode else yaml.safe_load(got.stdout)
    return data if isinstance(data, dict) else {}


def places(kit: dict) -> dict[str, str]:
    """Where each check is sorted: the question that switches it on, or this app's own, which no new app gets."""
    return {**{cid: g for g, group in (kit.get("groups") or {}).items() for cid in group["checks"]},
            **dict.fromkeys(kit.get("own") or [], "own")}


def reworded(old: tuple[dict, dict, dict], new: tuple[dict, dict, dict]) -> dict[str, str]:
    """Words that say what a check asks for, changed or taken away. New words for a check that had none are free."""
    out = {g: "asks a different question" for g, was in (old[1].get("groups") or {}).items()
           if was["ask"] != ((new[1].get("groups") or {}).get(g) or was)["ask"]}
    was, now = places(old[1]), places(new[1])
    out |= {c["id"]: f"is moved to {now[c['id']]}, so another app may no longer be asked it"
            for c in old[0]["checks"] if old[1] and c["id"] in now and now[c["id"]] != was.get(c["id"])}
    names = [{"name": {c["id"]: c["name"] for c in side[0]["checks"]}, **{w: side[1].get(w) or {} for w in WORDS}}
             for side in (old, new)]
    for kind, before in names[0].items():
        for cid in (c for c, text in before.items() if names[1][kind].get(c) != text):
            out[cid] = f"{out[cid]}, {kind}" if cid in out else f"is described differently than before: {kind}"
    return out


def setup_cuts(old: tuple[dict, dict, dict], new: tuple[dict, dict, dict]) -> dict[str, str]:
    """Whatever this change stops asking, however it does it. Each is (list, kit, setup)."""
    if not old[0].get("checks") or not new[0].get("checks"):
        return {}
    before, now = ({c["id"] for c in asked(*side)["checks"]} for side in (old, new))
    gone, was, will = left_out(new[1], new[2]), old[2], new[2]
    out = reworded(old, new)
    out |= {cid: f"is no longer asked ({gone.get(cid, 'taken off the list')})" for cid in sorted(before - now)}
    if was.get("pictures", True) and will.get("pictures") is False:
        out["pictures"] = "changed screens would no longer need pictures"
    if more := set(will.get("certificates_held") or []) - set(was.get("certificates_held") or []):
        out["certificates_held"] = f"now says the company holds {', '.join(sorted(more))}"
    if lost := set(was.get("app_folders") or []) - set(will.get("app_folders") or []):
        out["app_folders"] = f"no longer lists {', '.join(sorted(lost))}"
    return out


def picture_problems() -> list[str]:
    """Pictures are asked for by the list in changed_screens.py, so every screen must be one it can follow."""
    if not all_screens():
        return [f"{SETUP}: pictures is yes, and there are no screens in web/app/ that could be asked for; answer no"]
    return [f"{f}: pictures is yes, and a change to this page would never ask for one; write it as page.tsx in "
            "web/app/, outside any folder called test" for f in unread_screens()]


def branch_problems(base: str) -> tuple[list[str], dict[str, str]]:
    """What is wrong with this branch's own sorting, and what it stops asking compared with the base branch."""
    here = ROOT / FOLDER
    mine = (load_yaml(here / LIST), *load(here))
    if not mine[1] and not read_at(base, KIT):
        return [], {}  # a branch from before the sorting came to main
    wrong = sorting_problems(*mine)
    if mine[2].get("pictures") is not False:
        wrong += picture_problems()
    return wrong, setup_cuts(tuple(read_at(base, n) for n in (LIST, KIT, SETUP)), mine)


def partly(registry: dict, kit: dict) -> list[str]:
    """Checks the gate answers only for the files it can read: what else needs a look, until the state is proven."""
    more = kit.get("partly") or {}
    return [f"{c['id']} {c['name']}: {more[c['id']]}" for c in registry["checks"]
            if c["id"] in more and c.get("state") != "proven"]


def undecided(kit: dict, setup: dict) -> list[str]:
    answers = setup.get("answers") or {}
    return [group["ask"] for g, group in (kit.get("groups") or {}).items() if answers.get(g) == UNDECIDED]
