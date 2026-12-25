"""The few questions the clock asks GitHub, with the run's own short-lived token. No saved key."""

import datetime
import http.client
import json
import os

HOST = "api.github.com"
TIMEOUT_SEC = 30
REFUSED = 300  # GitHub's answers from here up mean it did not do what was asked


def ask(path, body=None):
    """GET, or POST when there is a body. Returns the answer, None when GitHub sends none."""
    connection = http.client.HTTPSConnection(HOST, timeout=TIMEOUT_SEC)
    try:
        connection.request("GET" if body is None else "POST", f"/repos/{os.environ['GITHUB_REPOSITORY']}/actions/{path}",
                           None if body is None else json.dumps(body),
                           {"Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "User-Agent": "horsegpt-clock",
                            "Accept": "application/vnd.github+json"})
        answer = connection.getresponse()
        text = answer.read()
    except http.client.HTTPException as err:
        raise OSError(f"GitHub broke off: {err!r}") from err
    finally:
        connection.close()
    if answer.status >= REFUSED:
        raise OSError(f"GitHub answered {answer.status} to {path}")
    return json.loads(text) if text else None


def moment(text):
    return datetime.datetime.fromisoformat(text)


def last_started(workflow):
    """When this job was last started by the clock or by hand on main; None when it never was. Runs of a pull request
    or a push don't count."""
    runs = ask(f"workflows/{workflow}/runs?event=workflow_dispatch&branch=main&per_page=1")["workflow_runs"]
    return moment(runs[0]["created_at"]) if runs else None


def start(workflow):
    ask(f"workflows/{workflow}/dispatches", {"ref": "main"})


def asked_for(run_id):
    """When a run was asked for, which is before it waited."""
    return moment(ask(f"runs/{run_id}")["created_at"])
