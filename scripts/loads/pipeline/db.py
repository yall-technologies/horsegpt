"""Run SQL on yalls-backend through psql, one transaction per call.

The login comes from BACKEND_DB_URL (a GitHub secret on the runner, or db_pw backend on the Mac).
psql is the local binary when PSQL_BIN is set, otherwise the pinned postgres image the backup job uses.
Values go in as psql variables, never pasted into SQL: write :'name' for a value, :"name" for a name.
"""

import datetime
import os
import subprocess

PG_IMAGE = os.environ.get(
    "PG_IMAGE",
    "public.ecr.aws/docker/library/postgres:17@sha256:aeac2e34763ea1a47606d94ebee87f87da534d7d0620b29590d63b1754877101",
)
PSQL_ARGS = ["-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1", "-1", "-f", "-"]


def _command(params):
    args = [*PSQL_ARGS]
    for key, value in params.items():
        args += ["-v", f"{key}={value}"]
    if os.environ.get("PSQL_BIN"):
        return [os.environ["PSQL_BIN"], os.environ["BACKEND_DB_URL"], *args]
    docker = ["docker", "run", "--rm", "-i", "--network", "host", "-e", "PGURL", PG_IMAGE]
    return [*docker, "sh", "-c", 'exec psql "$PGURL" "$@"', "psql", *args]


def run(sql, **params):
    """Run SQL in one transaction and return its output lines (unaligned, tuples only)."""
    env = dict(os.environ, PGURL=os.environ["BACKEND_DB_URL"])
    done = subprocess.run(_command(params), input=sql, text=True, capture_output=True, env=env, check=False)
    if done.returncode != 0:
        raise RuntimeError(done.stderr.strip() or f"psql exit {done.returncode}")
    return [line for line in done.stdout.splitlines() if line]


HELD = """select concat_ws(' ', (pulled_at at time zone 'utc')::date, :"size" > 0, :"key") from :"schema".:"name";"""


def held(table, key, size):
    """{key: (the day it was read, whether its `size` column counts any rows)} for all a raw table holds; empty before
    the first load makes the table."""
    if run("select to_regclass(:'t') is null;", t=table) == ["t"]:
        return {}
    schema, name = table.split(".")
    rows = (line.split(" ", 2) for line in run(HELD, key=key, size=size, schema=schema, name=name))
    return {int(k) if k.isdigit() else k: (datetime.date.fromisoformat(day), whole == "t") for day, whole, k in rows}


NOT_HELD = (None, True)  # what .get() gives for a show we don't have, ready for settled.wanted
