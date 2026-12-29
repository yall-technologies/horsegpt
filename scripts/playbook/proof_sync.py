"""After a merge to main: copy every proof record in .blueprint/proof into horsegpt.proof_runs/proof_steps through
horsegpt.proof_record(), so the database holds the same proof as git and proof_gaps lists what is still owed
(after-merge steps such as db-apply, SYNC-1 and lessons). Needs DB_URL (environment db-live). Read-only on git.
Usage: DB_URL=... python3 scripts/playbook/proof_sync.py [--dry-run]"""

import json
import os
import subprocess
import sys
from urllib.parse import parse_qs, unquote, urlparse

from common import PROOF, ROOT, load_yaml


def pg_env(url: str) -> dict[str, str]:
    """The connection goes in PG* variables, never in psql's arguments (other processes can read those)."""
    u = urlparse(url)
    return {**os.environ, "PGHOST": u.hostname or "", "PGPORT": str(u.port or 5432),
            "PGUSER": unquote(u.username or ""),
            "PGPASSWORD": unquote(u.password or ""), "PGDATABASE": (u.path or "/postgres").lstrip("/"),
            "PGSSLMODE": parse_qs(u.query).get("sslmode", ["prefer"])[0]}


def records() -> list[dict]:
    return [load_yaml(p) | {"_file": str(p.relative_to(ROOT))} for p in sorted(PROOF.rglob("*.yaml"))
            if p.relative_to(PROOF).parts[0] != "whole-app"]  # kept proofs belong to no playbook


def main() -> int:
    recs = records()
    if "--dry-run" in sys.argv:
        for r in recs:
            print(r["_file"], r.get("playbook"), (r.get("subject") or {}).get("ref"))
        print(f"proof sync (dry run): {len(recs)} records")
        return 0
    url = os.environ.get("DB_URL", "")
    if not url:
        print("REFUSED: DB_URL is not set")
        return 1
    failed = 0
    for r in recs:
        body = json.dumps({k: v for k, v in r.items() if k != "_file"}, default=str)
        run = subprocess.run(["psql", "-At", "-v", "ON_ERROR_STOP=1", "-v", f"p={body}", "-f", "-"], env=pg_env(url),
                             input="select horsegpt.proof_record(:'p'::jsonb);\n", capture_output=True, text=True)
        print(r["_file"], "->", (run.stdout or run.stderr).strip())
        failed += run.returncode != 0
    print(f"proof sync: {len(recs)} records, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
