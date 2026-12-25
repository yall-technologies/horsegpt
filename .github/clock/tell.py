"""Tells the repository's owner when a timed job fails: one GitHub issue per job, given to them so GitHub mails them,
and closed once the job works again. GitHub itself mails nobody about a run that the clock started. The repository is
public, so an issue names the job and its run and nothing else.

Usage: python3 .github/clock/tell.py [--look]   (--look only says what it would do)"""

import os
import sys

import github
from times import TIMES

OURS = "github-actions[bot]"  # anyone can open an issue here; only our own count
GOOD, BAD = {"success"}, {"failure", "timed_out", "startup_failure"}  # a cancelled or skipped run says nothing


def title(workflow):
    return f"Timed job failed: {workflow.removesuffix('.yml')}"


def last_result(workflow):
    """The newest run that says whether the job works; None when there is none."""
    return next((run for run in github.runs(workflow) if run["conclusion"] in GOOD | BAD), None)


def to_do(run, issue):
    """'open', 'close' or None. An issue that a person closed stays closed until a later run fails."""
    if run["conclusion"] in GOOD:
        return "close" if issue and issue["state"] == "open" else None
    seen = issue and (issue["state"] == "open"
                      or github.moment(issue["closed_at"]) >= github.moment(run["updated_at"]))
    return None if seen else "open"


def tell(workflow, issues, look):
    run = last_result(workflow)
    if run is None:
        return "no result yet"
    issue = next((i for i in issues if i["title"] == title(workflow) and i["user"]["login"] == OURS), None)
    what = to_do(run, issue)
    if what == "open" and not look:
        github.send("POST", "/issues", {
            "title": title(workflow), "assignees": [os.environ["GITHUB_REPOSITORY_OWNER"]],
            "body": f"The last run did not work: {run['html_url']}\n\nThis closes by itself once a run works."})
    if what == "close" and not look:
        github.send("PATCH", f"/issues/{issue['number']}", {"state": "closed", "state_reason": "completed"})
    return f"last result {run['conclusion']}, {what + ' the issue' if what else 'nothing new to tell'}"


def main(look):
    failed, issues = False, github.read("/issues?state=all&per_page=100")  # newest first
    for workflow in [*TIMES, "clock.yml"]:
        try:
            print(f"{workflow}: {tell(workflow, issues, look)}")
        except (OSError, ValueError, KeyError) as err:
            print(f"::error::{workflow}: {err}")
            failed = True
    return failed


if __name__ == "__main__":
    sys.exit(main("--look" in sys.argv[1:]))
