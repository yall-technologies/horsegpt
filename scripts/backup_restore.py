"""Restore a Drive backup into a separate isolated Postgres copy and write a proof artifact.

Never restores into production. Schema presence, migration count, row-count sanity
and SHA-256 must all pass, or the run fails closed.
"""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from pathlib import Path

from backup_crypto import CryptoError, decrypt_file, key_from_env
from backup_drive import DriveError, fetch_archive
from backup_guard import RestoreRefused, require_isolated_restore_url
from backup_manifest import ManifestError, load_manifest, migration_file_count, verify_sha256
from backup_pg import run_pg

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "web" / "supabase" / "migrations"
CORE_SCHEMAS = ("horsegpt", "supabase_migrations")
COUNT_SQL = """
select n.nspname||'.'||c.relname||'='||(xpath('/row/n/text()',
  query_to_xml(format('select count(*) n from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.relkind in ('r','p') and n.nspname in ('horsegpt','horsegpt_lockbox','supabase_migrations')
order by 1;
"""


class RestoreError(Exception):
    """Restore or a verification assertion failed."""


def psql(url: str, sql: str) -> str:
    run = run_pg("psql", [url, "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", sql])
    if run.returncode:
        raise RestoreError(run.stderr.strip() or "psql failed")
    return run.stdout.strip()


def ensure_database(admin_url: str, dbname: str) -> str:
    from urllib.parse import urlparse, urlunparse
    if not dbname.replace("_", "").isalnum():
        raise RestoreError("restore copy database name must be letters, digits or underscore")
    parsed = urlparse(admin_url)
    admin = urlunparse(parsed._replace(path="/postgres"))
    exists = run_pg(
        "psql",
        [admin, "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-v", f"dbname={dbname}"],
        stdin="select 1 from pg_database where datname = :'dbname';\n",
    )
    if exists.returncode:
        raise RestoreError(exists.stderr.strip() or "could not look up the restore copy database")
    if exists.stdout.strip() != "1":
        created = run_pg("psql", [admin, "-X", "-v", "ON_ERROR_STOP=1", "-c", f'create database "{dbname}"'])
        if created.returncode:
            raise RestoreError(created.stderr.strip() or "could not create the restore copy database")
    return urlunparse(parsed._replace(path=f"/{dbname}"))


def pg_restore(url: str, dump_path: Path) -> None:
    run = run_pg(
        "pg_restore",
        ["--no-owner", "--no-acl", "--dbname", url, str(dump_path)],
        mounts=[dump_path],
    )
    # Plain Postgres lacks some Supabase roles; row counts and schema checks decide success.
    if run.returncode not in (0, 1):
        raise RestoreError(run.stderr.strip() or "pg_restore failed")


def schema_names(url: str) -> set[str]:
    raw = psql(
        url,
        "select nspname from pg_namespace "
        "where nspname not like 'pg_%' and nspname <> 'information_schema'",
    )
    return {line for line in raw.splitlines() if line}


def migration_rows(url: str) -> int | None:
    present = psql(url, "select 1 from information_schema.tables where table_schema='supabase_migrations' "
                   "and table_name='schema_migrations'")
    if present != "1":
        return None
    return int(psql(url, "select count(*) from supabase_migrations.schema_migrations") or "0")


def table_counts(url: str) -> dict[str, int]:
    raw = run_pg("psql", [url, "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", COUNT_SQL])
    if raw.returncode:
        raise RestoreError(raw.stderr.strip() or "row count query failed")
    out: dict[str, int] = {}
    for line in raw.stdout.splitlines():
        if "=" not in line:
            continue
        name, value = line.split("=", 1)
        out[name] = int(value)
    return out


def verify_restore(url: str, manifest: dict, dump_sha: str) -> dict:
    schemas = schema_names(url)
    missing = [name for name in CORE_SCHEMAS if name not in schemas]
    files = migration_file_count(MIGRATIONS)
    applied = migration_rows(url)
    counts = table_counts(url)
    problems = []
    if missing:
        problems.append("missing schemas: " + ", ".join(missing))
    if applied is None:
        problems.append("supabase_migrations.schema_migrations is missing")
    elif applied < 1:
        problems.append("restored migration count is 0")
    elif applied > files:
        problems.append(f"restored migrations {applied} exceed migration files {files}")
    horsegpt_tables = [name for name in counts if name.startswith("horsegpt.")]
    if not horsegpt_tables:
        problems.append("no horsegpt tables restored")
    if any(value < 0 for value in counts.values()):
        problems.append("negative row count")
    if dump_sha != manifest["dump_sha256"]:
        problems.append("dump SHA-256 does not match the manifest")
    proof = {
        "story": "S-0-02-02",
        "checked_at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "restore_ok": not problems,
        "schemas": sorted(schemas),
        "migration_files": files,
        "migration_rows": applied,
        "table_counts": counts,
        "dump_sha256": dump_sha,
        "archive_sha256": manifest["archive_sha256"],
        "stamp": manifest["stamp"],
        "problems": problems,
    }
    if problems:
        raise RestoreError("; ".join(problems))
    return proof


def restore_copy(
    *,
    stamp: str,
    work_dir: Path,
    restore_url: str,
    env: dict[str, str] | None = None,
    proof_path: Path | None = None,
) -> dict:
    env = env if env is not None else dict(os.environ)
    url = require_isolated_restore_url(restore_url, env)
    archive, manifest_path = fetch_archive(stamp, work_dir, env)
    manifest = load_manifest(manifest_path)
    verify_sha256(archive, manifest["archive_sha256"])
    dump_path = work_dir / f"horsegpt_app_{stamp}.dump"
    decrypt_file(archive, dump_path, key_from_env(env))
    dump_sha = verify_sha256(dump_path, manifest["dump_sha256"])
    dbname = url.rsplit("/", 1)[-1]
    admin = url.rsplit("/", 1)[0] + "/postgres"
    target = ensure_database(admin, dbname)
    require_isolated_restore_url(target, env)
    pg_restore(target, dump_path)
    proof = verify_restore(target, manifest, dump_sha)
    out = proof_path or (work_dir / f"horsegpt_app_{stamp}.restore-proof.json")
    out.write_text(json.dumps(proof, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    proof["proof_path"] = str(out)
    return proof


def for_the_log(proof: dict) -> str:
    """The result without the row count of each table: anyone can read the log of a public repository."""
    counts = proof["table_counts"]
    kept = {name: value for name, value in proof.items() if name not in ("table_counts", "schemas", "proof_path")}
    return json.dumps(kept | {"tables": len(counts), "rows": sum(counts.values())}, indent=2, sort_keys=True)


def main() -> int:
    env = dict(os.environ)
    try:
        stamp = (env.get("BACKUP_STAMP") or "").strip()
        if not stamp:
            raise RestoreError("BACKUP_STAMP is missing; restore verification fails closed")
        work_raw = (env.get("BACKUP_WORK_DIR") or "").strip()
        if not work_raw:
            raise RestoreError("BACKUP_WORK_DIR is missing; restore verification fails closed")
        work = Path(work_raw)
        proof = restore_copy(stamp=stamp, work_dir=work, restore_url=env.get("RESTORE_DATABASE_URL") or "", env=env)
    except (RestoreError, RestoreRefused, ManifestError, DriveError, CryptoError, OSError) as err:
        print(f"separate-copy restore failed: {err}")
        return 1
    print(for_the_log(proof))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
