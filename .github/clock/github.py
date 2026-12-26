"""The few things the clock asks GitHub, with the run's own short-lived token. No saved key."""

import datetime
import http.client
import json
import os
import time

HOST = "api.github.com"
TIMEOUT_SEC = 30
REFUSED = 300  # GitHub's answers from here up mean it did not do what was asked
TRIES, PAUSE_SEC = 4, 20
ON_TIME = ("workflow_dispatch", "schedule")  # started by the clock, by hand or by GitHub; not by a change to the code


def send(method, path, body=None):
    """One request about this repository. Returns the answer, None when GitHub sends none."""
    connection = http.client.HTTPSConnection(HOST, timeout=TIMEOUT_SEC)
    try:
        connection.request(method, f"/repos/{os.environ['GITHUB_REPOSITORY']}{path}", body and json.dumps(body), {
            "Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "User-Agent": "horsegpt-clock",
            "Accept": "application/vnd.github+json"})
        answer = connection.getresponse()
        text = answer.read()
    except http.client.HTTPException as err:
        raise OSError(f"GitHub broke off: {err!r}") from err
    finally:
        connection.close()
    if answer.status >= REFUSED:
        raise OSError(f"GitHub answered {answer.status} to {method} {path}")
    return json.loads(text) if text else None


def patiently(work):
    """Tries a few times. Only for what does no harm when it happens twice."""
    for left in reversed(range(TRIES)):
        try:
            return work()
        except OSError as err:
            if not left:
                raise
            print(f"{err}, trying again")
            time.sleep(PAUSE_SEC)


def read(path):
    return patiently(lambda: send("GET", path))


def moment(text):
    return datetime.datetime.fromisoformat(text)


def runs(workflow):
    """This job's own runs on main, newest first, without those of a push or a pull request. A job that never ran has to
    be started once by hand: an empty list could also be a wrong answer, and would start the backup again."""
    found = read(f"/actions/workflows/{workflow}/runs?branch=main&per_page=100")["workflow_runs"]
    own = [run for run in found if run["event"] in ON_TIME]
    if not own:
        raise ValueError("GitHub shows no earlier run. If it is a new job, start it once by hand")
    return own


def switched_on(workflow):
    return read(f"/actions/workflows/{workflow}")["state"] == "active"


def start(workflow):
    send("POST", f"/actions/workflows/{workflow}/dispatches", {"ref": "main"})


def asked_for(run_id):
    """When a run was asked for, which is before it waited."""
    return moment(read(f"/actions/runs/{run_id}")["created_at"])
