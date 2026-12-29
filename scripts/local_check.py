#!/usr/bin/env python3
"""Everything a builder runs on their own machine before a push, in one line: python3 scripts/local_check.py
Lint, types, unit tests, the preflight checks (no .md files among them) and the scripts' own tests. The guards read
their on and off rows from a database, so it starts a throwaway Postgres with this branch's migrations and removes it
again. It never talks to a live database: DATABASE_URL is always the throwaway one. Click tests are not part of it.
Runs on a Mac and in a Linux container, as root too. Needs Node packages (npm ci in web/), Postgres 16 or newer (GitHub
uses 17), uv for ruff, and git. A check that can't run counts as failed."""

import os
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB, SUPABASE = ROOT / "web", ROOT / "web" / "supabase"
BASE = "origin/main"
RUFF = "ruff@0.17.8"  # the version the gate uses
SIDE_BY_SIDE = 6
SHOWN = 40
MAC = sys.platform == "darwin"
PG_HOMES = ("/opt/homebrew/opt/postgresql@17/bin", "/usr/local/opt/postgresql@17/bin", "/usr/lib/postgresql/17/bin")
LINUX_PG = Path("/usr/lib/postgresql")  # Debian and Ubuntu keep each version in a folder here, not on the PATH
OLDEST_PG = 16
PG_USER = "postgres"
LIVE = ("SUPABASE_DB_URL", "SUPABASE_DB_URL_READONLY", "VERCEL_TOKEN")
SCRIPT_TESTS = (  # the ones the gate and process-proof run that need no live service
    "scripts/playbook/saas_checks_test.py", "scripts/playbook/saas_bypass_test.py",
    "scripts/playbook/saas_screens_test.py", "scripts/playbook/changed_screens_test.py",
    "scripts/playbook/saas_urgent_test.py", "scripts/playbook/click_parts_test.py",
    "scripts/playbook/build_laws_test.py", "scripts/local_check_test.py",
    "scripts/playbook/policy_check_test.py", "scripts/bloat_guard_test.py", "scripts/saas_dept_gate_test.py",
    "scripts/starter/guard_rows_test.py", "scripts/hooks/hook_block_test.py", ".github/clock/clock_test.py",
    "scripts/roadmap_order_gate_test.py", "scripts/sync_roadmap_test.py")


def checks() -> list[tuple[str, list[str], Path]]:
    py = sys.executable
    out = [
        ("lint", ["npm", "run", "lint", "--", "--concurrency=4"], WEB),
        ("types", ["npm", "run", "typecheck"], WEB),
        ("unit tests", ["npm", "run", "test:unit"], WEB),
        ("no .md files", [py, "scripts/no_md.py"], ROOT),
        ("bloat guard", [py, "scripts/bloat_guard.py"], ROOT),
        ("language law", [py, "scripts/language_law.py"], ROOT),
        ("ruff", ["uvx", RUFF, "check", "."], ROOT),
        ("preflight", [py, "scripts/preflight.py", "--base", BASE], ROOT),
    ]
    return out + [(t, [py, t], ROOT) for t in SCRIPT_TESTS]


def run(command: list[str], cwd: Path, env: dict) -> tuple[bool, float, str]:
    start = time.monotonic()
    try:
        got = subprocess.run(command, cwd=cwd, env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True)
    except OSError as err:
        return False, 0.0, str(err)
    return got.returncode == 0, time.monotonic() - start, got.stdout + got.stderr


def pg_home() -> Path:
    found = shutil.which("initdb")
    versions = sorted((int(p.name) for p in LINUX_PG.glob("*") if p.name.isdecimal()), reverse=True)
    homes = [Path(p) for p in PG_HOMES] + [LINUX_PG / str(v) / "bin" for v in versions if v >= OLDEST_PG]
    homes += [Path(found).parent] if found else []
    home = next((h for h in homes if (h / "initdb").exists()), None)
    return home or sys.exit("local check: Postgres 17 is not installed (on a Mac: brew install postgresql@17, "
                            "on Linux: apt-get install postgresql)")


def server_user(folder: Path) -> list[str]:
    """What goes in front of a server command. Postgres refuses to start as root, so root hands it to another user."""
    if os.geteuid() != 0:
        return []
    try:
        shutil.chown(folder, PG_USER)
    except LookupError:
        sys.exit(f"local check: Postgres won't start as root, and there is no user called {PG_USER} to start it as. "
                 "Run this as an ordinary user.")
    if not shutil.which("runuser"):
        sys.exit("local check: Postgres won't start as root, and runuser is not here. Run this as an ordinary user.")
    return ["runuser", "-u", PG_USER, "--"]


def database(home: Path, folder: Path, env: dict, server: list[str]) -> str:
    """Starts the throwaway database on a socket in its own folder, so it can't meet another one on this machine."""
    def must(*command: str) -> None:
        ok, _, said = run(list(command), folder, env)  # the server's user may not be let into this repository
        if not ok:
            sys.exit(f"local check: the throwaway database failed at {' '.join(command)[:200]}:\n{said[-2000:]}")
    must(*server, str(home / "initdb"), "-D", str(folder / "data"), "-U", "postgres", "-A", "trust", "--no-sync")
    options = f"-k {folder} -c listen_addresses='' -c fsync=off -c max_connections=200"
    log = str(folder / "log")
    must(*server, str(home / "pg_ctl"), "-D", str(folder / "data"), "-l", log, "-w", "-o", options, "start")
    url = f"postgresql://postgres@/postgres?host={folder}"
    files = [SUPABASE / "test" / "auth_stub.sql", *sorted((SUPABASE / "migrations").glob("*.sql"))]
    for file in files:  # one psql each, as the gate does: a setting made in one file must not reach the next
        must(str(home / "psql"), url, "-q", "-v", "ON_ERROR_STOP=1", "-f", str(file))
    return url


def main() -> int:
    env = {k: v for k, v in os.environ.items() if k not in LIVE}
    env["LC_ALL"] = "en_US.UTF-8" if MAC else "C.UTF-8"  # a Mac needs the first; a small Linux has only the second
    home, start, red = pg_home(), time.monotonic(), []
    env["PATH"] = f"{home}{os.pathsep}{env['PATH']}"
    with tempfile.TemporaryDirectory(prefix="hg-", dir="/tmp") as held:  # a socket's path has to be short
        folder = Path(held).resolve()
        server = server_user(folder)
        try:
            env["DATABASE_URL"] = database(home, folder, env, server)
            print(f"throwaway database ready in {time.monotonic() - start:.0f} s", flush=True)
            with ThreadPoolExecutor(SIDE_BY_SIDE) as pool:
                jobs = {pool.submit(run, command, cwd, env): name for name, command, cwd in checks()}
                for job in as_completed(jobs):
                    ok, took, said = job.result()
                    print(f"{'PASS' if ok else 'FAIL'}  {jobs[job]}  {took:.0f} s", flush=True)
                    if not ok:
                        red.append(jobs[job])
                        print("\n".join(said.splitlines()[-SHOWN:]), flush=True)
        finally:
            run([*server, str(home / "pg_ctl"), "-D", str(folder / "data"), "-m", "immediate", "stop"], ROOT, env)
    took = time.monotonic() - start
    print(f"LOCAL CHECK: {'FAIL (' + ', '.join(red) + ')' if red else 'PASS'}, {took:.0f} s")
    return 1 if red else 0


if __name__ == "__main__":
    sys.exit(main())
