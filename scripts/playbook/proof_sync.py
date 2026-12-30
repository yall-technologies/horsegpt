"""After a merge to main: copy every proof record in .blueprint/proof into horsegpt.proof_runs/proof_steps through
horsegpt.proof_record(), so the database holds the same proof as git and proof_gaps lists what is still owed
(after-merge steps such as db-apply, SYNC-1 and lessons). Needs DB_URL (environment db-live). Read-only on git.
A record made under another lock can't be sent again: the database takes only the version it has loaded. It was saved
while its own version was the lock, so here it is compared with what is saved. Never saved, or changed since: it fails.
Usage: DB_URL=... python3 scripts/playbook/proof_sync.py [--dry-run]"""

import json
import os
import subprocess
import sys
from urllib.parse import parse_qs, unquote, urlparse

from common import PROOF, ROOT, load_yaml
from lock_tool import sync_files, sync_lines

SEND = "select horsegpt.proof_record(:'p'::jsonb);\n"
# What such a record says and the database doesn't hold. A step saved as done stays done, as proof_record keeps it.
COMPARE = """with p as (select :'p'::jsonb p),
run as (select r.id from horsegpt.proof_runs r, p where r.playbook_id = p ->> 'playbook'
  and r.subject_kind = p -> 'subject' ->> 'kind' and r.subject_ref = p -> 'subject' ->> 'ref')
select case when not exists (select 1 from run) then 'never saved'
  else coalesce((select 'not saved: ' || string_agg(k.key, ', ' order by k.key)
    from p, jsonb_each(coalesce(p -> 'steps', '{}'::jsonb)) k
    where not exists (select 1 from horsegpt.proof_steps s join run on run.id = s.run_id where s.step_id = k.key
      and (s.status = 'done' or (s.status, coalesce(s.why, ''), s.evidence)
        = (k.value ->> 'status', coalesce(k.value ->> 'why', ''),
          coalesce(k.value -> 'evidence', '[]'::jsonb))))), '') end;
"""


def pg_env(url: str) -> dict[str, str]:
    """The connection goes in PG* variables, never in psql's arguments (other processes can read those)."""
    u = urlparse(url)
    return {**os.environ, "PGHOST": u.hostname or "", "PGPORT": str(u.port or 5432),
            "PGUSER": unquote(u.username or ""),
            "PGPASSWORD": unquote(u.password or ""), "PGDATABASE": (u.path or "/postgres").lstrip("/"),
            "PGSSLMODE": parse_qs(u.query).get("sslmode", ["prefer"])[0]}


def records() -> list[dict]:
    return [load_yaml(p) | {"_file": str(p.relative_to(ROOT))} for p in sorted(PROOF.rglob("*.yaml"))]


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
    locked = {(pid, h) for f in sync_files() for pid, (h, _) in sync_lines(f).items()}
    run = subprocess.run(["psql", "-At", "-F", " ", "-c", "select playbook_id, hash from horsegpt.playbooks"],
                         env=pg_env(url), capture_output=True, text=True, check=True)
    others = locked - {tuple(line.split(" ")) for line in run.stdout.splitlines()}
    failed = kept = 0
    for r in recs:
        body = json.dumps({k: v for k, v in r.items() if k != "_file"}, default=str)
        old = (r.get("playbook"), r.get("playbook_hash")) in others
        run = subprocess.run(["psql", "-At", "-v", "ON_ERROR_STOP=1", "-v", f"p={body}", "-f", "-"], env=pg_env(url),
                             input=COMPARE if old else SEND, capture_output=True, text=True)
        said = (run.stdout or run.stderr).strip()
        bad = run.returncode != 0 or (old and said != "")
        if old:
            said = f"another lock, {said}" if bad else "already saved under another lock"
        print(r["_file"], "->", said)
        failed += bad
        kept += old and not bad
    print(f"proof sync: {len(recs)} records, {kept} already saved under another lock, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
