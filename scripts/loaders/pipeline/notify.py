"""Open a GitHub issue for each new pull alert and close it once the site pulls cleanly again.

GitHub emails everyone watching the repository about a new issue; Admin Studio reads pipeline.alerts and
pipeline.source_health. Needs GITHUB_TOKEN (issues: write) and GITHUB_REPOSITORY, which Actions sets.
"""

import os
import sys

import requests

import db

API = "https://api.github.com"
LABEL = "data-pull-alert"
NOT_FOUND = 404
NEW = """select id || '|' || source_slug || '|' || kind || '|' || replace(detail, E'\\n', ' ')
from pipeline.alerts where resolved_at is null and github_issue is null order by id;"""
FIXED = """select id || '|' || github_issue from pipeline.alerts
where resolved_at is not null and github_issue is not null and issue_closed_at is null order by id;"""
SET_ISSUE = "update pipeline.alerts set github_issue = :'issue'::int where id = :'id'::bigint;"
SET_CLOSED = "update pipeline.alerts set issue_closed_at = now() where id = :'id'::bigint;"
WHAT_TO_DO = {
    "login_expired": "Sign in to the site again in Chrome on the Mac Studio; the next hourly run picks it up.",
    "blocked": "The site refused the requests. Check the site in a browser; slow the pull down if it rate-limits.",
    "schema_drift": "The site changed its pages. The site's client in scripts/loaders needs updating.",
}


def footer():
    runbooks = f"https://github.com/{os.environ['GITHUB_REPOSITORY']}/tree/main/scripts/loaders"
    return f"\n\n---\n_Opened by the data-pulls workflow. Each site's steps: [runbooks]({runbooks})._"


def _call(method, path, **body):
    headers = {"Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "Accept": "application/vnd.github+json"}
    url = f"{API}/repos/{os.environ['GITHUB_REPOSITORY']}{path}"
    resp = requests.request(method, url, json=body or None, headers=headers, timeout=30)
    resp.raise_for_status()
    return resp.json()


def ensure_label():
    headers = {"Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "Accept": "application/vnd.github+json"}
    url = f"{API}/repos/{os.environ['GITHUB_REPOSITORY']}/labels/{LABEL}"
    if requests.get(url, headers=headers, timeout=30).status_code == NOT_FOUND:
        _call("POST", "/labels", name=LABEL, color="d93f0b", description="A scheduled data pull broke")


def open_issues():
    for line in db.run(NEW):
        alert_id, slug, kind, detail = line.split("|", 3)
        todo = WHAT_TO_DO.get(kind, "See the site's runbook.yaml and the run log for the steps.")
        body = (
            f"**Site:** {slug}\n**Problem:** {kind}\n\n{detail}\n\n**What to do:** {todo}\n\n"
            f"Open until the site pulls cleanly again; it closes by itself then.{footer()}"
        )
        issue = _call("POST", "/issues", title=f"Data pull alert: {slug} ({kind})", body=body, labels=[LABEL])
        db.run(SET_ISSUE, id=alert_id, issue=issue["number"])
        print(f"opened issue {issue['number']} for {slug} {kind}")


def close_fixed():
    for line in db.run(FIXED):
        alert_id, number = line.split("|", 1)
        _call("POST", f"/issues/{number}/comments", body=f"The site pulled cleanly again, so this is fixed.{footer()}")
        _call("PATCH", f"/issues/{number}", state="closed", state_reason="completed")
        db.run(SET_CLOSED, id=alert_id)
        print(f"closed issue {number}")


def main():
    ensure_label()
    open_issues()
    close_fixed()
    return 0


if __name__ == "__main__":
    sys.exit(main())
