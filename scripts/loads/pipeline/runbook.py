"""Read and check each site's runbook.yaml: the written steps, login, pull command and what a good pull looks like.

Every site folder under scripts/loads/ that has a pull script must have a runbook.yaml. Usage:
python runbook.py --check   (exit 1 and list the problems when any runbook is missing or wrong)
"""

import dataclasses
import datetime
import os
import sys

import yaml

LOADERS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOT_SITES = {"pipeline"}
SINCE_DAYS = 30  # default for pull.since_days: how far back {since} and {since_year} reach
LONGEST_WHOLE = 35  # a pull that can't stop part-way only starts when all its minutes fit in the run's 45 less 5
LOGINS = {"none", "own"}
REQUIRED = ("slug", "name", "url", "login", "steps", "pull", "records", "expected_fields", "normal")


@dataclasses.dataclass(frozen=True)
class Runbook:
    """One site's runbook. `records` is a path into the pull file such as 'rows.*' or 'classes.*.rows.*'."""

    module_dir: str
    slug: str
    name: str
    url: str
    login: str
    steps: tuple
    pull_script: str
    pull_args: tuple
    resumable: bool
    max_minutes: int
    records: str
    expected_fields: tuple
    min_rows: int
    sign_in_markers: tuple
    block_markers: tuple
    fix_login: str
    after_load: tuple = ()
    since_days: int = SINCE_DAYS
    only_new: bool = False

    def args(self, today=None):
        """Pull arguments with their {names} filled in; one that repeats an earlier one is dropped."""
        return fill_args(self.pull_args, self.since_days, today)


def fill_args(args, since_days=SINCE_DAYS, today=None):
    """Fill {year}, {last_year}, {next_year}, {since} (a date since_days back) and {since_year} (that date's year)."""
    today = today or datetime.date.today()
    since = today - datetime.timedelta(days=since_days)
    names = {"year": today.year, "last_year": today.year - 1, "next_year": today.year + 1}
    names |= {"since": since.isoformat(), "since_year": since.year}
    return list(dict.fromkeys(str(a).format(**names) for a in args))


def sites():
    """Folders under scripts/loads that hold a site's pull client."""
    for name in sorted(os.listdir(LOADERS)):
        path = os.path.join(LOADERS, name)
        if name in NOT_SITES or not os.path.isdir(path):
            continue
        if any(f.startswith("pull") and f.endswith(".py") for f in os.listdir(path)):
            yield name


def problems(module_dir):
    """Every problem with one site's runbook, in plain words; an empty list means it is good."""
    path = os.path.join(LOADERS, module_dir, "runbook.yaml")
    if not os.path.exists(path):
        return [f"{module_dir}: no runbook.yaml"]
    with open(path, encoding="utf-8") as fh:
        data = yaml.safe_load(fh) or {}
    found = [f"{module_dir}: missing {key}" for key in REQUIRED if key not in data]
    if not str(data.get("records", "")).endswith("*"):  # a path to the list itself counts 0 rows and loads nothing
        found.append(f"{module_dir}: records must end with *, the rows themselves")
    if data.get("login") not in LOGINS:
        found.append(f"{module_dir}: login must be one of {sorted(LOGINS)}")
    pull = data.get("pull") or {}
    script = pull.get("script", "pull.py")
    if not os.path.exists(os.path.join(LOADERS, module_dir, script)):
        found.append(f"{module_dir}: pull script {script} not found")
    try:
        fill_args(pull.get("args") or ())
    except (KeyError, IndexError, ValueError) as err:
        found.append(f"{module_dir}: pull args use a name the runner doesn't fill in: {err}")
    if not pull.get("resumable") and int(pull.get("max_minutes", 45)) > LONGEST_WHOLE:
        found.append(f"{module_dir}: not resumable, so max_minutes must be {LONGEST_WHOLE} or less or it never starts")
    if not isinstance(data.get("steps"), list) or not data.get("steps"):
        found.append(f"{module_dir}: steps must be a non-empty list")
    for step in data.get("after_load") or ():
        if not isinstance(step, dict) or not str(step.get("sql", "")).strip().lower().startswith("select "):
            found.append(f"{module_dir}: each after_load step needs sql that starts with select")
    if data.get("login") == "own" and not data.get("fix_login"):
        found.append(f"{module_dir}: a login site needs fix_login (what the owner does when the login expires)")
    return found


def load(module_dir):
    """The site's runbook; raises ValueError naming every problem when it is missing or wrong."""
    found = problems(module_dir)
    if found:
        raise ValueError("; ".join(found))
    with open(os.path.join(LOADERS, module_dir, "runbook.yaml"), encoding="utf-8") as fh:
        data = yaml.safe_load(fh)
    pull, normal, markers = data["pull"], data["normal"], data.get("markers") or {}
    return Runbook(
        module_dir=module_dir,
        slug=data["slug"],
        name=data["name"],
        url=data["url"],
        login=data["login"],
        steps=tuple(data["steps"]),
        pull_script=pull.get("script", "pull.py"),
        pull_args=tuple(pull.get("args") or ()),
        resumable=bool(pull.get("resumable", False)),
        max_minutes=int(pull.get("max_minutes", 45)),
        records=data["records"],
        expected_fields=tuple(data["expected_fields"]),
        min_rows=int(normal.get("min_rows", 1)),
        sign_in_markers=tuple(m.lower() for m in markers.get("sign_in", ())),
        block_markers=tuple(m.lower() for m in markers.get("blocked", ())),
        fix_login=data.get("fix_login", ""),
        after_load=tuple((step["sql"], bool(step.get("repeat", False))) for step in data.get("after_load") or ()),
        since_days=int(pull.get("since_days", SINCE_DAYS)),
        only_new=bool(normal.get("only_new", False)),
    )


def main():
    found = [p for site in sites() for p in problems(site)]
    for line in found:
        print(line, file=sys.stderr)
    print(f"runbooks checked: {len(list(sites()))}, problems: {len(found)}")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main() if "--check" in sys.argv else 0)
