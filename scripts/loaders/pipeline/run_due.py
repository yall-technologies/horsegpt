"""Run every source that is due (pipeline.sources.next_pull_at <= now()), record each load and raise alerts.

For a source with client_module <dir>, it reads scripts/loaders/<dir>/runbook.yaml, runs the pull script
with the runbook's arguments, checks the pull (health.py), runs load.py (add-only INSERT SQL), applies it in
one transaction, records rows before and after in pipeline.load_runs, runs the quality checks, writes or
closes alerts (alerts.py) and books the next pull. A resumable pull that runs out of time loads what it has
and continues next hour. A failing source is recorded and skipped. Exit code 1 if any source raised an alert.
"""

import datetime
import os
import re
import subprocess
import sys
import tempfile
import time

import alerts
import db
import health
import quality
import runbook

LOADERS = runbook.LOADERS
STATE = os.environ.get("PULL_STATE_DIR", os.path.expanduser("~/.horsegpt-pulls"))
LOAD_RESERVE_S = 300  # default for run_load_reserve_s: kept back from each pull for its load and checks
JOB_SLACK_S = 600  # default for run_job_slack_s: the job's timeout-minutes minus the pulling budget
TARGET = re.compile(r"insert\s+into\s+([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)", re.IGNORECASE)

DUE = """select concat_ws('|', slug, client_module, round(extract(epoch from now() - next_pull_at) / 3600)::int)
from pipeline.sources
where enabled and client_module is not null and next_pull_at <= now() order by rank;"""
COUNT = """select case when to_regclass(:'schema' || '.' || :'name') is null then 0
  else (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I', :'schema', :'name'),
        false, true, '')))[1]::text::bigint end;"""
START = """insert into pipeline.load_runs (source_slug, target_table, rows_before, rows_pulled, pages_skipped,
  pull_seconds, partial, git_commit)
values (:'slug', :'table', :'before'::bigint, :'pulled'::bigint, :'skipped'::int, :'seconds'::int,
  :'partial'::boolean, nullif(:'commit', '')) returning id;"""
FINISH = """update pipeline.load_runs set finished_at = now(), rows_after = :'after'::bigint,
  rows_added = :'after'::bigint - rows_before, status = :'status', note = nullif(:'note', '')
where id = :'run_id'::bigint;"""
REFRESH = (  # the records layer (PR 28) links new rows to places and asks; each call only picks up new rows
    "select records.refresh_places() where to_regprocedure('records.refresh_places()') is not null;",
    "select records.refresh_asks() where to_regprocedure('records.refresh_asks()') is not null;",
)
SUMMARIES = (  # the app's event summary and boards; rebuilt only when a load touched the results tables.
    # The _live version deletes and refills in one transaction, so readers keep the old rows until it commits.
    # Its time limit is what is left before the job is stopped; if it runs out, it rolls back and stays pending.
    "set local statement_timeout = :'ms'; select horsegpt_read.refresh_summaries_live();"
)
BOOK = """update pipeline.sources set last_pulled_at = now(), next_pull_at = now() + repull_every,
  updated_at = now() where slug = :'slug';"""


class SourceError(Exception):
    """A source failed; `kind` is the alert kind to raise."""

    def __init__(self, kind, detail):
        super().__init__(detail)
        self.kind = kind


def count(table):
    schema, name = table.split(".")
    return int(db.run(COUNT, schema=schema, name=name)[0])


def _text(output):
    if isinstance(output, bytes):
        return output.decode("utf-8", "replace")
    return output or ""


def pull(rb, out_path, limit_s):
    """Run the pull script for at most limit_s seconds; returns (stdout, stderr, seconds, cut_short)."""
    script = os.path.join(LOADERS, rb.module_dir, rb.pull_script)
    if not rb.pull_script.endswith(".py"):
        raise SourceError("runbook_missing", f"No runnable pull: {rb.pull_script} is run by hand (runbook steps).")
    began = time.monotonic()
    try:
        done = subprocess.run(
            [sys.executable, script, out_path, *rb.args()],
            capture_output=True,
            text=True,
            timeout=limit_s,
            check=False,
        )
    except subprocess.TimeoutExpired as err:
        if not rb.resumable:
            raise SourceError("timeout", f"Pull ran past {limit_s // 60} minutes and is not resumable.") from err
        return _text(err.stdout), _text(err.stderr), int(time.monotonic() - began), True
    if done.returncode != 0:
        found = health.from_errors(done.stderr, rb)
        kind = found[0][0] if found else "pull_failed"
        raise SourceError(kind, f"{rb.pull_script}: {done.stderr.strip()[-800:]}")
    return done.stdout, done.stderr, int(time.monotonic() - began), False


def load_sql(rb, pull_path):
    script = os.path.join(LOADERS, rb.module_dir, "load.py")
    done = subprocess.run([sys.executable, script, pull_path], capture_output=True, text=True, check=False)
    if done.returncode != 0:
        raise SourceError("load_failed", f"load.py: {done.stderr.strip()[-800:]}")
    return done.stdout


def pull_since(rb, pull_path):
    """When this pull's rows started being stamped (taken before the pull runs), so the quality checks see them.
    A resumable pull keeps the time its first part began beside its state file until the pull finishes."""
    now = datetime.datetime.now(datetime.UTC).isoformat()
    if not rb.resumable:
        return now
    mark = pull_path + ".since"
    if not os.path.exists(mark):
        with open(mark, "w", encoding="utf-8") as f:
            f.write(now)
    try:
        with open(mark, encoding="utf-8") as f:
            return f.read(64).strip() or now
    except (OSError, UnicodeDecodeError):
        return now


def apply(slug, sql, stats, since):
    """Apply the load SQL and record a load_runs row per target table; returns ({table: run_id}, passed), where
    passed is None when no table got new rows (nothing was measured, so earlier quality alerts stay as they are).
    `since` is when the pull began: the quality checks measure rows pulled at or after it."""
    tables = sorted({t.lower() for t in TARGET.findall(sql)})
    before = {t: count(t) for t in tables}
    runs = {t: int(db.run(START, slug=slug, table=t, before=before[t], **stats)[0]) for t in tables}
    try:
        db.run(sql)
    except RuntimeError as err:
        for t, run_id in runs.items():
            db.run(FINISH, run_id=run_id, after=count(t), status="failed", note=alerts.clean(str(err)))
        raise SourceError("load_failed", f"Load into {', '.join(tables)} failed: {err}") from err
    passed = None
    for t, run_id in runs.items():
        if count(t) == before[t]:  # a repeat pull of rows already loaded: nothing new to check
            db.run(FINISH, run_id=run_id, after=before[t], status="ok", note="no new rows")
            print(f"{slug} {t}: no new rows")
            continue
        ok = False
        try:
            ok = quality.check(run_id, slug, t, since)
        finally:  # the load_runs row is always closed, even if the checks themselves break
            db.run(FINISH, run_id=run_id, after=count(t), status="ok" if ok else "checks_failed", note="")
        passed = ok and passed is not False
        print(f"{slug} {t}: before {before[t]} after {count(t)} quality {'ok' if ok else 'FAILED'}")
    return runs, passed


NONZERO = re.compile(r"[1-9]")
MAX_REPEATS = 50  # default for run_after_load_max_repeats


def after_load(rb, deadline=None, max_repeats=MAX_REPEATS):
    """Run the runbook's after_load steps; a repeat step runs until its output holds no non-zero number.
    Past the run's deadline a repeat step stops (each pass only picks up rows still waiting; the next load goes on)."""
    for sql, repeat in rb.after_load:
        for _ in range(int(max_repeats) if repeat else 1):
            if deadline is not None and time.monotonic() > deadline:
                print(f"{rb.slug} after_load: stopped at the time limit; the next load continues", file=sys.stderr)
                break
            out = " ".join(db.run(sql))
            print(f"{rb.slug} after_load: {out[:200]}")
            if not NONZERO.search(out):
                break


def run_source(slug, module_dir, limits, limit_s, deadline=None):
    """Pull, check, load and alert for one source; returns (alerts raised, tables loaded)."""
    rb = runbook.load(module_dir)
    os.makedirs(STATE, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        pull_path = os.path.join(STATE, f"{slug}.pull") if rb.resumable else os.path.join(tmp, "pull.json")
        since = pull_since(rb, pull_path)
        stdout, stderr, seconds, cut_short = pull(rb, pull_path, min(rb.max_minutes * 60, limit_s))
        found, rows, skipped = health.from_pull(rb, pull_path, stdout, stderr, limits)
        if not cut_short:
            found += health.row_drop(slug, rows, limits)
        sql = load_sql(rb, pull_path) if rows else ""
        stats = {"pulled": rows, "skipped": skipped, "seconds": seconds, "partial": str(cut_short).lower()}
        stats["commit"] = os.environ.get("GITHUB_SHA", "")
        runs, passed = apply(slug, sql, stats, since) if sql.strip() else ({}, None)
        if passed is False:
            found.append(("quality_failed", "New rows failed a quality rule; see pipeline.quality_results."))
        if runs:
            after_load(rb, deadline, limits.get("run_after_load_max_repeats", MAX_REPEATS))
        unmeasured = ("quality_failed",) if passed is None else ()  # rows still bad: keep the alert until new rows pass
        alerts.record(slug, found, next(iter(runs.values()), None), keep=unmeasured)
        if cut_short:
            print(f"{slug}: resumable pull used its {limit_s // 60} minutes; continues next run", file=sys.stderr)
        else:
            db.run(BOOK, slug=slug)
            for done_file in (pull_path, pull_path + ".since") if rb.resumable else ():
                if os.path.exists(done_file):
                    os.remove(done_file)  # finished: the next scheduled pull starts fresh
    return found, set(runs)


def time_left(deadline, rb_or_none, reserve_s=LOAD_RESERVE_S):
    """Seconds this source may pull for, or 0 to leave it due for the next run (it would not fit)."""
    left = int(deadline - time.monotonic()) - int(reserve_s)
    if rb_or_none is not None and not rb_or_none.resumable and left < rb_or_none.max_minutes * 60:
        return 0  # a pull that can't stop part-way only starts when its whole time fits
    return max(left, 0) if left >= 60 else 0


def budget_s():
    """The run's pulling time from DATA_PULL_BUDGET_MINUTES (default 45, under the job's timeout-minutes)."""
    minutes = int(os.environ.get("DATA_PULL_BUDGET_MINUTES", "45"))
    if minutes <= 0:
        raise SystemExit(f"DATA_PULL_BUDGET_MINUTES must be above 0, got {minutes}")
    return 60 * minutes


def left_due(slug, overdue_h, limits):
    """A source skipped for time: a note each run, and an alert once it has waited past alert_overdue_hours."""
    print(f"{slug}: left due for the next run (this run's time is used up)", file=sys.stderr)
    if overdue_h < limits.get("alert_overdue_hours", 6):
        return []
    found = [("timeout", f"Due {overdue_h} hours and skipped for time each run; other pulls use the whole budget.")]
    alerts.record(slug, found, pull_ran=False)
    return found


def finish(loaded, deadline, slack_s=JOB_SLACK_S):
    """Rebuild summaries after a results load and run the records refreshes, unless the run is out of time.
    A skipped summary rebuild is remembered in the state folder and done by the next run."""
    pending = os.path.join(STATE, "summaries.pending")
    if any(t.startswith("barrel_db.") for t in loaded):
        open(pending, "w", encoding="utf-8").close()
    if time.monotonic() > deadline:  # the job has 10 minutes past the budget; a rebuild takes 3-4
        print("summaries and refreshes skipped: the run is out of time; the next run does them", file=sys.stderr)
        return
    if os.path.exists(pending):
        ms = int(1000 * (deadline + slack_s - 60 - time.monotonic()))  # a minute kept for the job to close
        try:
            db.run(SUMMARIES, ms=str(max(ms, 1000)))
            os.remove(pending)
        except RuntimeError as err:
            print(f"summary rebuild stopped ({str(err)[:200]}); the next run does it", file=sys.stderr)
    for sql in REFRESH:  # separate statements: each stays under the 2 minute statement limit
        db.run(sql)


def main():
    limits = health.settings()
    deadline = time.monotonic() + budget_s()
    reserve = limits.get("run_load_reserve_s", LOAD_RESERVE_S)
    os.makedirs(STATE, exist_ok=True)
    raised, loaded = 0, set()
    for slug, module_dir, overdue_h in (line.split("|", 2) for line in db.run(DUE)):
        try:
            limit_s = time_left(deadline, runbook.load(module_dir), reserve)
        except ValueError:
            limit_s = time_left(deadline, None, reserve)
        if not limit_s:
            raised += bool(left_due(slug, int(overdue_h), limits))
            continue
        try:
            found, tables = run_source(slug, module_dir, limits, limit_s, deadline)
            loaded |= tables
        except ValueError as err:
            found = [("runbook_missing", str(err))]
            alerts.record(slug, found, pull_ran=False)
        except SourceError as err:
            found = [(err.kind, str(err))]
            alerts.record(slug, found, pull_ran=False)
        except Exception as err:  # one site failing must not stop the others
            found = [("pull_failed", f"{type(err).__name__}: {err}")]
            alerts.record(slug, found, pull_ran=False)
        for kind, detail in found:
            print(f"ALERT {slug} {kind}: {alerts.clean(detail)[:300]}", file=sys.stderr)
        raised += bool(found)
    finish(loaded, deadline, limits.get("run_job_slack_s", JOB_SLACK_S))
    return 1 if raised else 0


if __name__ == "__main__":
    sys.exit(main())
