"""Tells the repository's owner when a timed job fails or goes quiet: one GitHub issue per job, given to
them so GitHub mails them, and closed once the job works again. GitHub itself mails nobody about a run that the clock
started. The repository is public, so an issue names the job and its run and nothing else.

Usage: python3 .github/clock/tell.py [--look]   (--look only says what it would do)"""

import datetime
import os
import sys
from urllib.parse import quote

import github
from times import CLOCK_QUIET, TIMES

OURS = "github-actions[bot]"  # anyone can open an issue here; only our own count
GOOD, BAD = {"success"}, {"failure", "timed_out", "startup_failure"}  # a cancelled one says nothing by itself


def title(workflow):
    return f"Timed job not working: {workflow.removesuffix('.yml')}"


def trouble(runs, quiet, now):
    """Since when the job doesn't work and why, or None. A machine that is off leaves runs that wait or are cancelled,
    never one that failed, so a job without a good run for longer than `quiet` counts too."""
    result = next((run for run in runs if run["conclusion"] in GOOD | BAD), None)
    if result and result["conclusion"] in BAD:
        return github.moment(result["updated_at"]), f"The last run did not work: {result['html_url']}"
    since = github.moment((result or runs[-1])["created_at"]) + quiet  # never a good one: from the oldest we can see
    return (since, f"No good run for {quiet}. The last one: {runs[0]['html_url']}") if since < now else None


def to_do(found, works, issue):
    """'open', 'close' or None. An issue that a person closed stays closed until there is newer trouble."""
    is_open = issue and issue["state"] == "open"
    if found is None:
        return "close" if works and is_open else None
    return None if is_open or (issue and github.moment(issue["closed_at"]) >= found[0]) else "open"


def tell(workflow, quiet, issues, now, look):
    runs = github.runs(workflow)
    found, works = trouble(runs, quiet, now), any(run["conclusion"] in GOOD for run in runs)
    issue = next((i for i in issues if i["title"] == title(workflow) and i["user"]["login"] == OURS), None)
    what = to_do(found, works, issue)
    if what == "open" and not github.switched_on(workflow):
        return "switched off on GitHub, so nobody is told"
    if what == "open" and not look:
        github.send("POST", "/issues", {
            "title": title(workflow), "assignees": [os.environ["GITHUB_REPOSITORY_OWNER"]],
            "body": f"{found[1]}\n\nThis closes by itself once a run works."})
    if what == "close" and not look:
        github.send("PATCH", f"/issues/{issue['number']}", {"state": "closed", "state_reason": "completed"})
    return f"{found[1] if found else 'works'}, {what + ' the issue' if what else 'nothing new to tell'}"


def main(look):
    now, failed = datetime.datetime.now(datetime.UTC), False
    issues = github.read(f"/issues?state=all&per_page=100&creator={quote(OURS)}")  # newest first
    for workflow, quiet in [*((name, job.quiet) for name, job in TIMES.items()), ("clock.yml", CLOCK_QUIET)]:
        try:
            print(f"{workflow}: {tell(workflow, quiet, issues, now, look)}")
        except (OSError, ValueError, KeyError) as err:
            print(f"::error::{workflow}: {err}")
            failed = True
    return failed


if __name__ == "__main__":
    sys.exit(main("--look" in sys.argv[1:]))
