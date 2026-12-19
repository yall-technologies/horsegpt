"""Give every row in every yalls-backend table its own UUID, a few pages at a time, without blocking the pulls.

Uses the ident schema (web/supabase/yalls-backend/20261219_ident_*.sql). Each table moves through:
not started -> column added -> filling -> filled -> indexed. State lives in ident.tables, so a stopped run picks
up where it left off. Batch size, pause and lock wait are rows in ident.settings (Admin Studio), not code.
Login: BACKEND_DB_URL (db_pw backend on the Mac). psql: PSQL_BIN, else the pinned postgres image.

  python3 row_uuid_backfill.py --minutes 50          # work for up to 50 minutes, then stop cleanly
  python3 row_uuid_backfill.py --status              # print progress only
"""

import argparse
import hashlib
import os
import subprocess
import sys
import time

PG_IMAGE = os.environ.get(
    "PG_IMAGE",
    "public.ecr.aws/docker/library/postgres:17@sha256:aeac2e34763ea1a47606d94ebee87f87da534d7d0620b29590d63b1754877101",
)
VACUUM_EVERY = 10
SECONDS_PER_MINUTE = 60
MS_PER_SECOND = 1000.0


def psql(sql, one_transaction=True):
    """Run SQL and return output lines. VACUUM and CREATE INDEX CONCURRENTLY need one_transaction=False."""
    args = ["-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1", *(["-1"] if one_transaction else []), "-f", "-"]
    if os.environ.get("PSQL_BIN"):
        cmd = [os.environ["PSQL_BIN"], os.environ["BACKEND_DB_URL"], *args]
    else:
        cmd = ["docker", "run", "--rm", "-i", "--network", "host", "-e", "PGURL", PG_IMAGE,
               "sh", "-c", 'exec psql "$PGURL" "$@"', "psql", *args]
    env = dict(os.environ, PGURL=os.environ["BACKEND_DB_URL"])
    done = subprocess.run(cmd, input=sql, text=True, capture_output=True, env=env, check=False)
    if done.returncode != 0:
        raise RuntimeError(done.stderr.strip() or f"psql exit {done.returncode}")
    return [line for line in done.stdout.splitlines() if line]


def setting(key):
    return int(psql(f"select value #>> '{{}}' from ident.settings where key = '{key}';")[0])


def tables_to_do():
    """Smallest tables first, so most tables finish early and the big ones run last."""
    rows = psql("""select t.table_uuid || '|' || t.schema_name || '|' || t.table_name || '|' || t.row_uuid_state
      from ident.tables t left join pg_class c on c.oid = to_regclass(format('%I.%I', t.schema_name, t.table_name))
      where t.kind in ('table', 'partitioned table') and t.gone_at is null
        and t.row_uuid_state in ('not started', 'column added', 'filling', 'filled')
      order by c.reltuples nulls first;""")
    return [row.split("|") for row in rows]


def index_name(schema, table):
    return "row_uuid_" + hashlib.md5(f"{schema}.{table}".encode()).hexdigest()[:16]


def finish(table_uuid, schema, table):
    """Unique index built without locking writes, then the table is marked indexed."""
    col = psql("select ident.row_uuid_col();")[0]
    psql(f'create unique index concurrently if not exists "{index_name(schema, table)}" on "{schema}"."{table}" ("{col}");',
         one_transaction=False)
    psql(f"update ident.tables set row_uuid_state = 'indexed', updated_at = now() where table_uuid = '{table_uuid}';")


def work_on(row, deadline, pages, pause):
    table_uuid, schema, table, state = row
    if state == "not started":
        result = psql(f"select ident.add_row_uuid('{table_uuid}');")[0]
        if result != "column added":
            print(f"{schema}.{table}: {result}")
            return
    steps = 0
    while state != "filled" and time.time() < deadline:
        filled = int(psql(f"select ident.fill_row_uuid('{table_uuid}', {pages});")[0])
        steps += 1
        if steps % VACUUM_EVERY == 0:
            psql(f'vacuum "{schema}"."{table}";', one_transaction=False)
        if filled == 0:
            state = "filled"
        time.sleep(pause)
    if state == "filled":
        psql(f'vacuum (analyze) "{schema}"."{table}";', one_transaction=False)
        finish(table_uuid, schema, table)
        print(f"{schema}.{table}: indexed")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--minutes", type=float, default=50)
    parser.add_argument("--status", action="store_true")
    opts = parser.parse_args()
    print(psql("select ident.refresh_dictionary(); select ident.mark_uuid_keys();")[0])
    if not opts.status:
        deadline = time.time() + opts.minutes * SECONDS_PER_MINUTE
        pages, pause = setting("backfill_batch_pages"), setting("backfill_pause_ms") / MS_PER_SECOND
        for row in tables_to_do():
            if time.time() >= deadline:
                break
            work_on(row, deadline, pages, pause)
    for line in psql("select row_uuid_state || ': ' || tables || ' tables, ~' || rows_estimate || ' rows' "
                     "from ident.row_uuid_progress order by 1;"):
        print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
