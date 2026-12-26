#!/usr/bin/env python3
"""Repairs of the results database (yalls-backend) from GitHub. Used only by .github/workflows/backend-apply.yml.

  python3 scripts/backend_apply.py check   who started it, the typed line, the bundle, its files and their undos
  python3 scripts/backend_apply.py try     every file in one transaction, its own checks, then all of it rolled back
  python3 scripts/backend_apply.py apply   the same, kept and written on the database's list of changes

The bundle web/supabase/yalls-backend/bundle_<name>.yaml says, besides its files:
  branch        the one branch it may come from, when that isn't main
  not_between   ["07:20", "10:05"] in UTC, when the night's jobs change the same rows, or never_blocked
  ready_if      questions in SQL that must all say yes before the first file: not run yet, and the counts still hold
  done_if       questions that must all say yes after the last one, or nothing is kept
  totals        same, when the number of results and the money must not move; moves, when the bundle says how"""
from __future__ import annotations

import datetime
import os
import re
import secrets
import sys
from pathlib import Path

import yaml

from db_apply import TOKENS, TXN_ANY, Refused, psql, quote, unwrap
from db_guard import Refused as GuardRefused
from db_guard import check_confirm, check_run, check_source_ref

FILE = re.compile(r"^\d{8}_[a-z0-9_]+\.sql$")
SAID = re.compile(r"ERROR:\s+(\w{5}): (.*)")
CLOCK = "%H:%M"
OPEN = "begin;\nset local lock_timeout = '30s';\nset local statement_timeout = '60min';\n"
# read as before, but nobody else writes results meanwhile
HOLD = "lock table barrel_db.results in share row exclusive mode;\n"
TOTALS = "select count(*) as results, coalesce(sum(payout), 0) as money from barrel_db.results"
NOT_RUN = "select count(*) = 0 from supabase_migrations.schema_migrations where name in (:names)"
OURS = secrets.token_hex(8)  # stands before our own lines, so a file's output can't pass for one
SHOW = ("select :ours || ' before: ' || b.results || ' results, ' || b.money || ' paid; after: ' "
        "|| a.results || ' results, ' || a.money || ' paid' from totals_before b, totals_after a;\n")
SAME = "select (b.results, b.money) = (a.results, a.money) from totals_before b, totals_after a"
RECORD = """insert into supabase_migrations.schema_migrations (version, name, created_by, statements, rollback)
values (:version, :name, 'backend-apply', array[:file], array[:undo]);
"""


def bundle_of(folder: Path, name: str, source_ref: str) -> dict:
    path = folder / f"bundle_{name}.yaml"
    if not path.is_file():
        raise Refused(f"no {path.name} on the source branch")
    text = path.read_text()
    check_source_ref(source_ref, text)
    bundle = yaml.safe_load(text)
    if bundle.get("project") != "yalls-backend":
        raise Refused(f"{path.name} is not for yalls-backend")
    for field in ("ready_if", "done_if"):
        asked = bundle.get(field)
        if not isinstance(asked, list) or not asked or not all(isinstance(q, str) for q in asked):
            raise Refused(f"{path.name} needs {field}: a list of questions in SQL")
    if bundle.get("totals") not in ("same", "moves"):
        raise Refused(f"{path.name} needs totals: same or moves")
    return bundle


def files_of(folder: Path, bundle: dict) -> list[Path]:
    names = [f["file"] for f in bundle.get("files") or []]
    if not names or len(set(names)) != len(names):
        raise Refused("the bundle lists no files, or one twice")
    for name in names:
        if not FILE.match(name) or not (folder / name).is_file():
            raise Refused(f"{name}: not a change file of this folder")
        if not (folder / f"UNDO_{name}").is_file():
            raise Refused(f"{name} has no undo file")
    return [folder / name for name in names]


def one_piece(name: str, sql: str) -> str:
    """No command for psql itself and no begin or commit of its own: either could keep a part or leave the database."""
    outside = TOKENS.sub(" ", sql)
    if "\\" in outside:
        raise Refused(f"{name}: a psql command (backslash)")
    if TXN_ANY.search(outside):
        raise Refused(f"{name}: it starts or ends a transaction itself")
    return sql.rstrip().rstrip(";") + ";\n"


def filled(sql: str, **values: str) -> str:
    """The values in their places, each already quoted; in one pass, so a value is never read as a place."""
    return re.sub(r":(\w+)", lambda m: values[m.group(1)], sql)


def blocked(window: object, now: datetime.time) -> bool:
    if window == "never_blocked":
        return False
    try:
        start, end = (datetime.datetime.strptime(t, CLOCK).time() for t in window)
    except (TypeError, ValueError):
        raise Refused('not_between must be two UTC times like ["07:20", "10:05"], or never_blocked') from None
    return start <= now < end if start <= end else now >= start or now < end


def must_say_yes(when: str, question: str) -> str:
    asked = one_piece(when, question).strip().rstrip(";")
    return (f"do $must_say_yes$ begin if ({asked}) is distinct from true then "
            f"raise exception {quote(when + ' says no: ' + ' '.join(asked.split())).replace('%', '%%')}; "
            "end if; end $must_say_yes$;\n")


def whole_run(files: list[Path], bundle: dict, *, keep: bool) -> str:
    now = datetime.datetime.now(datetime.UTC)
    names = ", ".join(quote(f.stem) for f in files)
    parts = [OPEN, HOLD, must_say_yes("not run before", filled(NOT_RUN, names=names))]
    parts += [must_say_yes("ready_if", q) for q in bundle["ready_if"]]
    parts.append(f"create temporary table totals_before on commit drop as {TOTALS};\n")
    parts += [f"\\echo {OURS} running {f.name}\n" + one_piece(f.name, unwrap(f)) for f in files]
    parts += [must_say_yes("done_if", q) for q in bundle["done_if"]]
    parts += [f"create temporary table totals_after on commit drop as {TOTALS};\n", filled(SHOW, ours=quote(OURS))]
    if bundle["totals"] == "same":
        parts.append(must_say_yes("totals", SAME))
    for n, f in enumerate(files):
        version = (now + datetime.timedelta(seconds=n)).strftime("%Y%m%d%H%M%S")
        undo = f.with_name(f"UNDO_{f.name}").read_text()
        parts.append(filled(RECORD, version=quote(version), name=quote(f.stem), file=quote(f.read_text()),
                            undo=quote(undo)))
    return "".join(parts) + ("commit;\n" if keep else "rollback;\n")


def run(url: str, sql: str) -> list[str]:
    """The run's log is public. So it shows only our own lines, and of an error only its code, or the words when they
    stand in the files or questions just like that: words filled in on the way can hold a person's name."""
    try:
        said = psql(url, "\\set VERBOSITY verbose\n" + sql)
    except Refused as err:
        code, words = found.groups() if (found := SAID.search(str(err))) else ("unknown", "")
        plain = f"the database stopped it, error {code}; nothing was kept"
        known = quote(words)[1:-1]
        ours = code == "P0001" and bool(words) and (known in sql or known.replace("%", "%%") in sql)
        raise Refused(words if ours else plain) from None
    return [line.removeprefix(OURS).strip() for line in said.splitlines() if line.startswith(OURS)]


def main(mode: str, env: dict[str, str]) -> int:
    check_run(env)
    name = env.get("BUNDLE", "").strip()
    check_confirm(name, env.get("CONFIRM", "").strip())
    folder = Path(env.get("BACKEND_DIR", "src/web/supabase/yalls-backend"))
    bundle = bundle_of(folder, name, env.get("SOURCE_REF", "").strip())
    files, window = files_of(folder, bundle), bundle.get("not_between")
    late = blocked(window, datetime.datetime.now(datetime.UTC).time())
    sql = whole_run(files, bundle, keep=mode == "apply")
    print(f"{name}: {', '.join(f.name for f in files)}; not between {window}")
    if mode == "check":
        return 0
    if late:
        raise Refused(f"not between {window} UTC")
    print("\n".join(run(env["BACKEND_DB_URL"], sql)))
    print("KEPT and written on the list" if mode == "apply" else "TRIAL OK: all of it ran and was rolled back")
    return 0


if __name__ == "__main__":
    try:
        if len(sys.argv) != 2 or sys.argv[1] not in ("check", "try", "apply"):
            raise Refused("usage: backend_apply.py check | try | apply")
        sys.exit(main(sys.argv[1], dict(os.environ)))
    except (Refused, GuardRefused) as err:
        print(f"REFUSED: {err}", file=sys.stderr)
        sys.exit(1)
