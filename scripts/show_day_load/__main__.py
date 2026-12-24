"""Show-day load test: many riders enter and watch results at once, on a test copy on this machine only.

python3 -m scripts.show_day_load --postgrest ./postgrest --database postgres://postgres@localhost:5432/copy

Needs aiohttp, asyncpg, cryptography, psql and PostgREST, a throwaway database holding every migration,
and `next build` in web/ made with NEXT_PUBLIC_SUPABASE_URL=http://localhost:4123.
"""

import argparse
import asyncio
import json
import os
import signal
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import aiohttp

from .keys import Signer
from .report import report
from .riders import Tally, ride
from .scorer import score

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / "web"
FRONT_PORT, REST_PORT, FIRST_APP_PORT = 4123, 4124, 3823
COOKIE_NAME = "sb-localhost-auth-token"
OPEN_CLASS_COUNT = "select count(*) from horsegpt.entries where entrant_id <> '10000000-0000-4000-8000-000000000000'"
ANSWER_LIMIT_S = 60
START_LIMIT_S = 60


def app(n: int, apps: int) -> str:
    """Each rider stays with one copy of the app; the live site also runs several copies when it is busy."""
    return f"http://localhost:{FIRST_APP_PORT + n % apps}"


def rider_id(n: int) -> str:
    return f"10000000-0000-4000-8000-{n:012d}"


def on_this_machine(database: str) -> bool:
    """True only when every place the address names is this machine; "?host=" can override the address itself."""
    url = urlparse(database)
    also = parse_qs(url.query)
    hosts = [url.hostname or "", *",".join(also.get("host", [])).split(",")]
    return (
        "hostaddr" not in also
        and "service" not in also
        and all(h in ("", "localhost", "127.0.0.1") or h.startswith("/") for h in hosts)
    )


def free(port: int) -> bool:
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", port)) != 0


def psql(database: str, *args: str) -> str:
    return subprocess.run(
        ["psql", database, "-qAt", "-v", "ON_ERROR_STOP=1", *args], check=True, capture_output=True, text=True
    ).stdout.strip()


def start(args: argparse.Namespace, signer: Signer, log) -> list[subprocess.Popen]:
    jwks = Path(tempfile.mkdtemp()) / "jwks.json"
    jwks.write_text(json.dumps(signer.jwks()))
    env = {
        **os.environ,
        "PGRST_DB_URI": args.database,
        "PGRST_DB_SCHEMAS": "horsegpt",
        "PGRST_DB_ANON_ROLE": "anon",
        "PGRST_JWT_SECRET": f"@{jwks}",
        "PGRST_SERVER_PORT": str(REST_PORT),
        "PGRST_DB_POOL": str(args.pool),
        "PORT": str(FRONT_PORT),
        "REST": f"http://127.0.0.1:{REST_PORT}",
        "JWKS": str(jwks),
        "SERVICE_JWT": signer.token("service_role"),
        "SUPABASE_SECRET_KEY": "mock-secret-key",
    }

    def run(cmd: list[str], extra: dict[str, str] | None = None) -> subprocess.Popen:
        return subprocess.Popen(cmd, cwd=WEB, env={**env, **(extra or {})}, stdout=log, stderr=log)

    ports = [str(FIRST_APP_PORT + n) for n in range(args.apps)]
    return [
        run([os.path.abspath(args.postgrest)]),
        run(["node", "scripts/load-front.mjs"]),
        *(run(["node", "node_modules/next/dist/bin/next", "start", "-p", port], {"PORT": port}) for port in ports),
    ]


async def ready(http: aiohttp.ClientSession, base: str, cookie: str) -> None:
    for _ in range(START_LIMIT_S):
        try:
            async with http.get(
                f"{base}/events/sample-load-show", headers={"cookie": cookie}, allow_redirects=False
            ) as r:
                if r.status == 200 and "en-class" in await r.text():
                    return
        except aiohttp.ClientError:
            pass
        await asyncio.sleep(1)
    raise SystemExit("The test copy didn't open the sample event. Read the log.")


async def show(args: argparse.Namespace, signer: Signer) -> bool:
    cookies = [f"{COOKIE_NAME}={signer.cookie(rider_id(n))}" for n in range(args.riders + 1)]
    tally = Tally()
    limits = aiohttp.ClientTimeout(total=ANSWER_LIMIT_S)
    async with aiohttp.ClientSession(
        connector=aiohttp.TCPConnector(limit=0), timeout=limits, cookie_jar=aiohttp.DummyCookieJar()
    ) as http:
        await asyncio.gather(*(ready(http, app(n, args.apps), cookies[0]) for n in range(args.apps)))
        began = time.monotonic()
        ends_at = began + args.seconds
        office = asyncio.create_task(score(args.database, args.run_every))
        await asyncio.gather(
            *(
                ride(http, tally, app(n, args.apps), n, cookies[n], ends_at, args.arrive, tuple(args.pause))
                for n in range(1, args.riders + 1)
            )
        )
        took = time.monotonic() - began
        office.cancel()
    accepted = sum(1 for step, _, outcome in tally.rows if step == "send an entry" and outcome == "ok")
    return report(tally.rows, took, accepted, int(psql(args.database, "-c", OPEN_CLASS_COUNT)))


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--database", required=True)
    p.add_argument("--postgrest", required=True, help="path to the PostgREST program")
    p.add_argument("--riders", type=int, default=1000)
    p.add_argument("--seconds", type=int, default=180)
    p.add_argument("--arrive", type=float, default=180, help="seconds over which the riders arrive")
    p.add_argument("--pause", type=float, nargs=2, default=(29, 31), help="shortest and longest wait between two looks")
    p.add_argument("--run-every", type=float, default=45, help="seconds between two posted runs")
    p.add_argument("--apps", type=int, default=3, help="copies of the app")
    p.add_argument("--pool", type=int, default=40, help="database connections")
    p.add_argument("--log", default=os.devnull)
    args = p.parse_args()
    if not args.database.startswith(("postgres://", "postgresql://")) or not on_this_machine(args.database):
        print("Refused: this test only runs against a throwaway database on this machine.")
        return 1
    ports = [FRONT_PORT, REST_PORT, *range(FIRST_APP_PORT, FIRST_APP_PORT + args.apps)]
    if busy := [p for p in ports if not free(p)]:
        print(f"Refused: something already runs on {busy}. An old copy would spoil the numbers.")
        return 1
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))  # so the programs below are stopped too
    psql(args.database, "-v", f"riders={args.riders}", "-f", str(HERE / "seed.sql"))
    signer = Signer()
    with open(args.log, "w") as log:
        programs = start(args, signer, log)
        try:
            return 0 if asyncio.run(show(args, signer)) else 1
        finally:
            for program in programs:
                program.terminate()


if __name__ == "__main__":
    sys.exit(main())
