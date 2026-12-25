"""Run SQL on yalls-backend through psql, one transaction per call.

The login comes from BACKEND_DB_URL (a GitHub secret on the runner, or db_pw backend on the Mac).
psql is the local binary when PSQL_BIN is set, otherwise the pinned postgres image the backup job uses.
Values go in as psql variables, never pasted into SQL: write :'name' for a value, :"name" for a name.
"""

import datetime
import os
import subprocess
from string import Template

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


HELD = Template("""select concat_ws(' ', to_char(pulled_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"'),
$whole, :"key") from :"schema".:"name";""")


def _held(table, whole, **params):
    """(key, moment it was read, whether `whole` is true) for all a raw table holds; none before the first load makes
    the table."""
    if run("select to_regclass(:'t') is null;", t=table) == ["t"]:
        return
    schema, name = table.split(".")
    for line in run(HELD.substitute(whole=whole), schema=schema, name=name, **params):
        moment, full, key = line.split(" ", 2)
        yield int(key) if key.isdigit() else key, datetime.datetime.fromisoformat(moment), full == "t"


def held(table, key, size):
    """{key: (the day it was read, whether its `size` column counts any rows)}, ready for settled.wanted."""
    return {k: (moment.date(), whole) for k, moment, whole in _held(table, ':"size" > 0', key=key, size=size)}


def read_at(table, key):
    """{key: the moment it was read}, ready for settled.post_wanted."""
    return {k: moment for k, moment, _ in _held(table, "true", key=key)}


NOT_HELD = (None, True)  # what .get() gives for a show we don't have, ready for settled.wanted
