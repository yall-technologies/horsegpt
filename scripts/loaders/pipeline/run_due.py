"""Run every source that is due (pipeline.sources.next_pull_at <= now()) and record each load.

For a source with client_module <dir>, it runs scripts/loaders/<dir>/pull.py <file>, then
load.py <file> (which prints add-only INSERT SQL), applies that SQL in one transaction, records
rows before and after in pipeline.load_runs, runs the quality checks and books the next pull.
A failing source is recorded and skipped; the rest still run. Exit code 1 if any source failed.
"""

import datetime
import os
import re
import subprocess
import sys
import tempfile

import db
import quality

LOADERS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET = re.compile(r"insert\s+into\s+([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)", re.IGNORECASE)

DUE = """select slug || '|' || client_module from pipeline.sources
where enabled and client_module is not null and next_pull_at <= now() order by rank;"""
COUNT = """select case when to_regclass(:'schema' || '.' || :'name') is null then 0
  else (xpath('/row/n/text()', query_to_xml(format('select count(*) n from %I.%I', :'schema', :'name'),
        false, true, '')))[1]::text::bigint end;"""
START = """insert into pipeline.load_runs (source_slug, target_table, rows_before)
values (:'slug', :'table', :'before'::bigint) returning id;"""
FINISH = """update pipeline.load_runs set finished_at = now(), rows_after = :'after'::bigint,
  rows_added = :'after'::bigint - rows_before, status = :'status', note = nullif(:'note', '')
where id = :'run_id'::bigint;"""
BOOK = """update pipeline.sources set last_pulled_at = now(), next_pull_at = now() + repull_every,
  updated_at = now() where slug = :'slug';"""


def count(table):
    schema, name = table.split(".")
    return int(db.run(COUNT, schema=schema, name=name)[0])


def step(module_dir, script, *args):
    path = os.path.join(LOADERS, module_dir, script)
    done = subprocess.run([sys.executable, path, *args], capture_output=True, text=True, check=False)
    if done.returncode != 0:
        raise RuntimeError(f"{script}: {done.stderr.strip()[-800:]}")
    return done.stdout


def finish(run_id, table, status, note=""):
    db.run(FINISH, run_id=run_id, after=count(table), status=status, note=note[-500:])


def run_source(slug, module_dir):
    since = datetime.datetime.now(datetime.UTC).isoformat()
    with tempfile.TemporaryDirectory() as tmp:
        pull_file = os.path.join(tmp, "pull.json")
        step(module_dir, "pull.py", pull_file)
        sql = step(module_dir, "load.py", pull_file)
    tables = sorted({t.lower() for t in TARGET.findall(sql)})
    before = {t: count(t) for t in tables}
    runs = {t: int(db.run(START, slug=slug, table=t, before=before[t])[0]) for t in tables}
    try:
        db.run(sql)
    except RuntimeError as err:
        for t, run_id in runs.items():
            finish(run_id, t, "failed", str(err))
        raise
    for t, run_id in runs.items():
        ok = quality.check(run_id, slug, t, since)
        finish(run_id, t, "ok" if ok else "checks_failed")
        print(f"{slug} {t}: before {before[t]} after {count(t)} quality {'ok' if ok else 'FAILED'}")
    db.run(BOOK, slug=slug)


def main():
    failed = 0
    for slug, module_dir in (line.split("|", 1) for line in db.run(DUE)):
        try:
            run_source(slug, module_dir)
        except Exception as err:  # one site failing must not stop the others
            failed += 1
            print(f"{slug} FAILED: {err}", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
