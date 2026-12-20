"""After the loads of one runner pass: rebuild the app's summaries when a results table changed, then run the
records refreshes. Used by run_due.py; a rebuild that can't run now stays pending in the state folder."""

import os
import sys
import time

import alerts
import db

JOB_SLACK_S = 600  # default for run_job_slack_s: the job's timeout-minutes minus the pulling budget
REFRESH = (  # the records layer (PR 28) links new rows to places and asks; each call only picks up new rows
    "select records.refresh_places() where to_regprocedure('records.refresh_places()') is not null;",
    "select records.refresh_asks() where to_regprocedure('records.refresh_asks()') is not null;",
)
SUMMARIES = (  # the app's event summary and boards; rebuilt only when a load touched the results tables.
    # The _live version deletes and refills in one transaction, so readers keep the old rows until it commits.
    # Its time limit is what is left before the job is stopped; if it runs out, it rolls back and stays pending.
    "set local statement_timeout = :'ms'; select horsegpt_read.refresh_summaries_live();"
)
REBUILD_CAP_MS = 15 * 60 * 1000  # a rebuild takes 3-4 minutes; past 15 something is wrong
PENDING_RUNS_MAX = 3  # a rebuild left pending this many runs in a row fails the run


def finish(loaded, deadline, state, slack_s=JOB_SLACK_S):
    """Rebuild summaries after a results load and run the records refreshes, unless the run is out of time.
    A rebuild skipped or stopped by its time limit stays pending in the state folder for the next run; returns
    False (the run fails, visible in GitHub) when it errors for any other reason or stays pending too long."""
    pending = os.path.join(state, "summaries.pending")
    if any(t.startswith("barrel_db.") for t in loaded) and not os.path.exists(pending):
        _write_pending(pending, 0)
    if time.monotonic() > deadline:  # the job has run_job_slack_s past the budget
        print("summaries and refreshes skipped: the run is out of time; the next run does them", file=sys.stderr)
        return _still_pending(pending)
    if os.path.exists(pending):
        ms = min(int(1000 * (deadline + slack_s - 60 - time.monotonic())), REBUILD_CAP_MS)  # a minute to close
        try:
            db.run(SUMMARIES, ms=str(max(ms, 1000)))
            os.remove(pending)
        except RuntimeError as err:
            if "statement timeout" not in str(err):
                print(f"SUMMARY REBUILD FAILED: {alerts.clean(str(err))[:300]}", file=sys.stderr)
                return False
            print("summary rebuild ran out of time; the next run does it", file=sys.stderr)
            return _still_pending(pending)
    for sql in REFRESH:  # separate statements: each stays under the 2 minute statement limit
        db.run(sql)
    return True


def _write_pending(path, runs):
    with open(path, "w", encoding="utf-8") as f:
        f.write(str(runs))


def _still_pending(path):
    """Count one more run with the rebuild pending; False once it has waited PENDING_RUNS_MAX runs."""
    if not os.path.exists(path):
        return True
    try:
        with open(path, encoding="utf-8") as f:
            runs = int(f.read(16).strip() or 0) + 1
    except (OSError, ValueError):
        runs = 1
    _write_pending(path, runs)
    if runs >= PENDING_RUNS_MAX:
        print(f"SUMMARY REBUILD PENDING {runs} runs in a row", file=sys.stderr)
        return False
    return True
