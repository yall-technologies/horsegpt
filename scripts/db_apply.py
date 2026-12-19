#!/usr/bin/env python3
"""Database pipeline (SYNC-1): apply change files to the live list, in order, each recorded.
Used only by .github/workflows/db-apply.yml, after scripts/db_guard.py has checked who started it and the typed bundle.

  python3 scripts/db_apply.py plan      read only: list the files live doesn't have yet, refuse anything unsafe
  python3 scripts/db_apply.py dry-run   run every pending file in one transaction, then roll it all back
  python3 scripts/db_apply.py apply     run each pending file in its own transaction and record it on the list

Needs DB_URL (the database to read or change) and EXPECTED (the bundle's versions, in order, set by db_guard.py).
A run stops at the first problem; nothing half-applied is left because every write is inside a transaction."""
import hashlib
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

MIG_DIR = Path(os.environ.get("MIG_DIR", "web/supabase/migrations"))
UNDO_DIR = Path(os.environ.get("UNDO_DIR", "web/supabase/undo"))
FILE_RE = re.compile(r"^(\d{14})_(.+)\.sql$")
TXN_RE = re.compile(r"^\s*(begin|commit|rollback|start\s+transaction)\s*;", re.IGNORECASE | re.MULTILINE)
LIST = "supabase_migrations.schema_migrations"
# Safety timeouts are part of the pipeline's own safety, not business rules.
GUARDS = "set local lock_timeout = '5s';\nset local statement_timeout = '15min';\n"


# Catalog check, run inside the same transaction as the change: whatever the text scan missed, nothing that existed before
# may disappear or change type, no table may be emptied or rewritten (TRUNCATE), and nothing in mail, fleet_ops or yalls_id
# may change at all, rows included. A miss raises, so the transaction rolls back.
_P = "('mail', 'fleet_ops', 'yalls_id')"
_ROWS = "('mail', 'fleet_ops', 'yalls_id', 'cron', 'net')"  # + scheduled jobs and outgoing calls: they run outside this check
SNAP_Q = f"""select k || ' ' || id || ' ' || d as line from (
  select 'schema' k, nspname::text id, case when nspname in {_P} then nspowner::text || coalesce(nspacl::text, '') else '' end d
    from pg_catalog.pg_namespace
  union all select 'role', rolname::text, rolcanlogin::text || rolsuper::text || rolcreaterole::text || rolbypassrls::text
    from pg_catalog.pg_roles
  union all select 'rel', n.nspname || '.' || c.relname,
    c.relkind::text || case when c.relkind = 'r' then ':' || c.relfilenode else '' end
    || case when n.nspname in {_P} then ':' || c.relowner || coalesce(c.relacl::text, '') else '' end
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where c.relpersistence <> 't'
  union all select 'col', n.nspname || '.' || c.relname || '.' || a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod)
    from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where a.attnum > 0 and not a.attisdropped and c.relpersistence <> 't'
  union all select 'fn', n.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')',
    case when n.nspname in {_P} then pg_catalog.md5(pg_catalog.pg_get_functiondef(p.oid) || p.proowner || coalesce(p.proacl::text, '')) else '' end
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where p.prokind in ('f', 'p')
  union all select 'policy', n.nspname || '.' || c.relname || '.' || po.polname,
    pg_catalog.md5(po.polcmd::text || po.polpermissive::text || po.polroles::text  -- an existing policy may not change
      || coalesce(pg_catalog.pg_get_expr(po.polqual, po.polrelid), '') || coalesce(pg_catalog.pg_get_expr(po.polwithcheck, po.polrelid), ''))
    from pg_catalog.pg_policy po join pg_catalog.pg_class c on c.oid = po.polrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  union all select 'trigger', n.nspname || '.' || c.relname || '.' || t.tgname, t.tgenabled::text
    from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid = t.tgrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where not t.tgisinternal
  union all select 'rule', n.nspname || '.' || c.relname || '.' || r.rulename, pg_catalog.md5(pg_catalog.pg_get_ruledef(r.oid))
    from pg_catalog.pg_rewrite r join pg_catalog.pg_class c on c.oid = r.ev_class join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where r.rulename <> '_RETURN'
  union all select 'rls', n.nspname || '.' || c.relname, c.relrowsecurity::text || c.relforcerowsecurity::text
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'p')
  union all select 'con', n.nspname || '.' || c.conname || '@' || c.conrelid::text, pg_catalog.md5(pg_catalog.pg_get_constraintdef(c.oid))
    from pg_catalog.pg_constraint c join pg_catalog.pg_namespace n on n.oid = c.connamespace
  union all select 'enum', t.typname || '.' || e.enumlabel, ''
    from pg_catalog.pg_enum e join pg_catalog.pg_type t on t.oid = e.enumtypid
  union all select 'type', n.nspname || '.' || t.typname, t.typtype::text
    from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace where t.typelem = 0 and t.typrelid = 0
  union all select 'dep', pg_catalog.pg_describe_object(d.classid, d.objid, d.objsubid) || ' -> '
    || pg_catalog.pg_describe_object(d.refclassid, d.refobjid, 0), ''
    from pg_catalog.pg_depend d
    where (d.refclassid = 'pg_catalog.pg_class'::pg_catalog.regclass and d.refobjid in (select c.oid from pg_catalog.pg_class c
             join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname in {_ROWS}))
       or (d.refclassid = 'pg_catalog.pg_proc'::pg_catalog.regclass and d.refobjid in (select p.oid from pg_catalog.pg_proc p
             join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname in {_ROWS}))
) s where id !~ '^(pg_temp|pg_toast_temp)'"""
# Every app function's body (and its SET options), to spot functions a file adds or changes. A new or changed body may not
# build SQL at run time (EXECUTE of anything but one fixed string) or reach a protected schema (runs later, unchecked).
BODY_Q = """select n.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ') '
    || pg_catalog.md5(p.prosrc || coalesce(pg_catalog.pg_get_function_sqlbody(p.oid), '') || coalesce(p.proconfig::text, '') || p.prosecdef::text || p.proowner) as line
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname !~ '^pg_(toast|temp)'"""
BODY_BAD = (r"\mexecute\M(?!\s*'([^']|'')*'\s*(into|using|;))|xml|ts_stat|ts_rewrite|graphql|\mset_config\s*\(\s*(?!'(horsegpt|request)\.)"
            r"|\m(mail|fleet_ops|yalls_id|cron|dblink|net)\M|\mu&").replace("'", "''")
# Catalog check, run in the same transaction as the change: whatever the text scan missed, nothing that existed before may
# disappear or change type, no table may be emptied or rewritten (TRUNCATE), no role may change, and nothing in mail,
# fleet_ops or yalls_id may change, rows included. The snapshot is held in a psql variable (the file can't touch it:
# backslash lines are refused) and the check pins search_path to pg_catalog, so temp objects can't stand in for it.
SNAPSHOT = (f"set local search_path = pg_catalog, pg_temp;\nselect pg_catalog.string_agg(line, E'\\n') as dbapply_snap from ({SNAP_Q}) s \\gset\n"
            f"select coalesce(pg_catalog.string_agg(line, E'\\n'), '') as dbapply_bodies from ({BODY_Q}) s \\gset\nreset search_path;\n")
CHECK = f"""set constraints all immediate;  -- deferred triggers run now, before the check, not at commit
set local search_path = pg_catalog, pg_temp;
select pg_catalog.set_config('dbapply.snap', :'dbapply_snap', true);
select pg_catalog.set_config('dbapply.bodies', :'dbapply_bodies', true);
do $chk$
declare v text;
begin
  select pg_catalog.string_agg(b, ', ') into v from (
    select b from pg_catalog.unnest(pg_catalog.string_to_array(pg_catalog.current_setting('dbapply.snap'), E'\\n')) b
    except select line from ({SNAP_Q}) s) gone;
  if v is not null then raise exception 'DB_APPLY_REFUSED: removed, renamed, emptied or retyped: %', pg_catalog.left(v, 900); end if;
  select pg_catalog.string_agg(schemaname || '.' || relname, ', ') into v from pg_catalog.pg_stat_xact_user_tables
   where schemaname in {_ROWS} and n_tup_ins + n_tup_upd + n_tup_del > 0;
  if v is not null then raise exception 'DB_APPLY_REFUSED: rows changed in a protected schema: %', v; end if;
  select pg_catalog.string_agg(pg_catalog.split_part(changed.line, ' ', 1), ', ') into v from (
    select line from ({BODY_Q}) s
    except select pg_catalog.unnest(pg_catalog.string_to_array(pg_catalog.current_setting('dbapply.bodies'), E'\\n'))) changed
   join pg_catalog.pg_proc p on changed.line operator(pg_catalog.^@) (p.pronamespace::pg_catalog.regnamespace::text || '.' || p.proname || '(')
   where (p.prosrc || coalesce(pg_catalog.pg_get_function_sqlbody(p.oid), '') || coalesce(p.proconfig::text, ''))
         operator(pg_catalog.~*) '{BODY_BAD}';
  if v is not null then raise exception 'DB_APPLY_REFUSED: a new or changed function builds SQL at run time or reaches a protected schema: %', v; end if;
  if exists (select line from ({SNAP_Q}) s where (pg_catalog.split_part(line, ' ', 2) ~ '^(mail|fleet_ops|yalls_id)[.]'
                                                  or line operator(pg_catalog.^@) 'dep ')
             except select pg_catalog.unnest(pg_catalog.string_to_array(pg_catalog.current_setting('dbapply.snap'), E'\\n'))) then
    raise exception 'DB_APPLY_REFUSED: something was added to, or now points at, a protected schema';
  end if;
end $chk$;
"""


# Refusal rules: every change file is scanned (comments removed, string and function bodies kept) before anything runs.
# Order matters: quoted things first, so a "--" or "/*" inside a string, a quoted name or a dollar body is not a comment.
TOKENS = re.compile(
    r"(?<![\w$])(?:\$\$.*?\$\$|\$(?P<tag>[A-Za-z_]\w*)\$.*?\$(?P=tag)\$)"  # dollar body; $a$ closes only at $a$
    r"|(?<!\w)[eE]'(?:[^'\\]|\\.|'')*'"  # E'...' string with backslash escapes
    r"|'(?:[^']|'')*'"  # plain string
    r"|\"(?:[^\"]|\"\")*\""  # quoted name
    r"|--[^\n]*|/\*.*?\*/",  # comments
    re.DOTALL,
)
PROTECTED = r"(mail|fleet_ops|yalls_id)"
DOLLAR_OPEN = re.compile(r"(?<![\w$])\$(?:[A-Za-z_]\w*)?\$")
TXN_ANY = re.compile(r"(?:\A|;)\s*(commit|end|abort|rollback|begin|start|savepoint|release|prepare)\b", re.IGNORECASE)
OUTSIDE_META = re.compile(r"[\\]|[^\x00-\x7f]")  # backslash = psql command (\!, \gexec); non-ASCII = a $é$ tag the scanner can't read
UNICODE_NAME = re.compile(r"(?<![\w$])u&\s*[\s\"']", re.IGNORECASE)  # U&"..." / U&'...' anywhere, function bodies too
RULES = [
    (re.compile(r"\bdrop\b(?!\s+(?:default|not\s+null)\b)", re.IGNORECASE), "DROP (only DROP DEFAULT / DROP NOT NULL are allowed)"),
    (re.compile(r"\btruncate\b", re.IGNORECASE), "TRUNCATE"),
    (re.compile(r"\brename\b", re.IGNORECASE), "RENAME"),
    (re.compile(r"\balter\s+(?:column\s+)?(?:\"(?:[^\"]|\"\")*\"|\w+)\s+(?:set\s+data\s+)?type\b", re.IGNORECASE), "ALTER COLUMN ... TYPE"),
    (re.compile(rf"(?<![\w$])\"?{PROTECTED}\"?\s*\.\s*[\"\w]", re.IGNORECASE), "a protected schema (mail, fleet_ops, yalls_id)"),
    (re.compile(rf"\bschema\b[^;]*?\b{PROTECTED}\b", re.IGNORECASE), "a protected schema (mail, fleet_ops, yalls_id)"),
    (re.compile(r"\bstandard_conforming_strings\b", re.IGNORECASE), "standard_conforming_strings (changes how strings are read)"),
    (re.compile(r"\b(?:create|alter)\s+role\b|\bset\s+role\b|session_authorization|default\s+privileges", re.IGNORECASE),
     "a role or privilege-default change"),
    (re.compile(r"\balter\s+(?:system|database)\b|\b(?:create|alter)\s+extension\b|\blo_unlink\b", re.IGNORECASE),
     "a database-wide setting, extension or large-object change"),
    (re.compile(r"_dbapply|dbapply\.snap", re.IGNORECASE), "the pipeline's own check"),
    (re.compile(r"\bconstraint\s+trigger\b|\bset\s+constraints\b", re.IGNORECASE), "a deferred trigger or SET CONSTRAINTS"),
    (re.compile(r"\bcron\b|\bnet\s*\.|pg_background", re.IGNORECASE), "a scheduled job or background/outgoing call (runs outside the check)"),
    (re.compile(r"\bevent\s+trigger\b|xml|\bts_stat\b|\bts_rewrite\b|graphql", re.IGNORECASE), "an event trigger or a query-running helper"),
    (re.compile(r"'[ \t]*\n\s*'"), "two string pieces joined across a line (hides words from this scan)"),
    (re.compile(r"track_counts|session_replication_role|\bdblink|_fdw\b|foreign\s+(?:data\s+wrapper|server|table)", re.IGNORECASE),
     "a setting or link that could hide a change from the check"),
    (re.compile(r"\bset_config\s*\(\s*(?!'horsegpt\.)", re.IGNORECASE), "set_config of anything but a horsegpt.* note"),
    (re.compile(rf"\bsearch_path\b[^;]*?\b{PROTECTED}\b", re.IGNORECASE), "a protected schema in search_path"),
    (re.compile(r"^[ \t]*\\", re.MULTILINE), "a psql meta-command (backslash line)"),
]


class Refused(Exception):
    pass


def refuse_destructive(name: str, text: str) -> None:
    """Refuse destructive or protected-schema SQL, naming the file and line. Comments are ignored; strings and dollar-quoted
    bodies are scanned too (a function body can drop things). Undo files are never passed here."""
    def blank(m: re.Match) -> str:
        t = m.group(0)
        if t.startswith("$"):  # a function body: keep it, but remove the comments inside it too
            open_tag = t[: t.index("$", 1) + 1]
            return open_tag + TOKENS.sub(blank, t[len(open_tag): -len(open_tag)]) + open_tag
        if t.startswith("/*") and "/*" in t[2:]:  # postgres nests block comments; a scanner can't safely guess where one ends
            raise Refused(f"{name} line {text.count(chr(10), 0, text.find(t)) + 1}: refused, a block comment inside a block comment")
        return " " + "\n" * t.count("\n") if t.startswith(("--", "/*")) else t  # a comment still splits words
    clean = TOKENS.sub(blank, text)
    outside = TOKENS.sub(lambda m: " " + "\n" * m.group(0).count("\n"), text)  # only what is in no string, name or comment
    for bad, what, where in ((OUTSIDE_META, "a psql meta-command (backslash) or a non-ASCII character", outside), (UNICODE_NAME, "a U& escape", clean),
                             (TXN_ANY, "transaction control (the pipeline runs the only begin/commit)", outside)):
        hit = bad.search(where)
        if hit:
            raise Refused(f"{name} line {where.count(chr(10), 0, hit.start()) + 1}: refused, contains {what}")
    opener = DOLLAR_OPEN.search(outside)
    if opener:
        line = outside.count("\n", 0, opener.start()) + 1
        raise Refused(f"{name} line {line}: refused, a dollar quote is never closed")
    for rule, what in RULES:
        hit = rule.search(clean)
        if hit:
            line = clean.count("\n", 0, hit.start()) + 1
            raise Refused(f"{name} line {line}: refused, contains {what}: {clean.splitlines()[line - 1].strip()[:80]}")


def files() -> dict[str, Path]:
    found = {m.group(1): p for p in MIG_DIR.iterdir() if (m := FILE_RE.match(p.name))}
    return dict(sorted(found.items()))


def psql(url: str, sql: str) -> str:
    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False) as f:
        f.write("\\set ON_ERROR_STOP 1\n" + sql)
    try:
        run = subprocess.run(["psql", url, "-X", "-q", "-At", "-f", f.name], capture_output=True, text=True, check=False)
    finally:
        os.unlink(f.name)
    if run.returncode:
        raise Refused(f"database said:\n{run.stderr.strip()}")
    return run.stdout


def live_versions(url: str) -> list[str]:
    return [v for v in psql(url, f"select version from {LIST} order by version;").split() if v]


def pending(on_disk: dict[str, Path], live: list[str], expected: list[str]) -> list[str]:
    """The versions to apply. Refuses drift, out-of-order files, missing undo, or a list that isn't the approved one."""
    no_file = [v for v in live if v not in on_disk]
    if no_file:
        raise Refused(f"live has {len(no_file)} entries with no file ({', '.join(no_file)}): fix the history first")
    todo = [v for v in on_disk if v not in live]
    newest = max(live, default="")
    early = [v for v in todo if v <= newest]
    if early:
        raise Refused(f"files {', '.join(early)} are older than live's newest entry {newest}: renumber them")
    for v in todo:
        p = on_disk[v]
        if not (UNDO_DIR / f"UNDO_{p.name}").is_file():
            raise Refused(f"{p.name} has no undo file (expected {UNDO_DIR}/UNDO_{p.name})")
        unwrap(p)
        refuse_destructive(p.name, unwrap(p))
    if todo != expected:
        raise Refused(f"pending is [{', '.join(todo) or 'nothing'}] but the approved list is [{', '.join(expected) or 'nothing'}]")
    return todo


def quote(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def only_comments(text: str) -> bool:
    return all(not ln.strip() or ln.strip().startswith("--") for ln in text.splitlines())


def unwrap(p: Path) -> str:
    """The file's statements; one outer begin; ... commit; pair is replaced by the pipeline's own transaction."""
    text = p.read_text()
    marks = list(TXN_RE.finditer(text))
    if not marks:
        return text
    first, last = marks[0], marks[-1]
    wrapped = (len(marks) == 2 and first.group(1).lower() == "begin" and last.group(1).lower() == "commit"
               and only_comments(text[:first.start()]) and only_comments(text[last.end():]))
    if not wrapped:
        raise Refused(f"{p.name} controls transactions inside itself; only one outer begin; ... commit; is allowed")
    return text[:first.start()] + "-- (outer begin; run by the pipeline)" + text[first.end():last.start()] + "-- (outer commit; run by the pipeline)" + text[last.end():]


def body(p: Path) -> str:
    v, name = FILE_RE.match(p.name).groups()
    return (f"\\echo applying {p.name}\n{unwrap(p)}\n"
            f"insert into {LIST} (version, name, statements) values ({quote(v)}, {quote(name)}, '{{}}');\n")


def show(todo: list[str], on_disk: dict[str, Path]) -> None:
    for v in todo:
        p = on_disk[v]
        print(f"  {p.name}  sha256 {hashlib.sha256(p.read_bytes()).hexdigest()[:16]}  undo UNDO_{p.name}")


def main(mode: str) -> int:
    url = os.environ.get("DB_URL", "")
    if not url:
        raise Refused("DB_URL is not set")
    expected = [v.strip() for v in os.environ.get("EXPECTED", "").split(",") if v.strip()]
    on_disk, live = files(), live_versions(url)
    todo = pending(on_disk, live, expected)
    print(f"live list: {len(live)} entries, newest {live[-1] if live else 'none'}; files: {len(on_disk)}; pending: {len(todo)}")
    show(todo, on_disk)
    if mode == "plan" or not todo:
        return 0
    if mode == "dry-run":
        psql(url, "begin;\n" + GUARDS + SNAPSHOT + "".join(body(on_disk[v]) for v in todo) + CHECK + "rollback;\n")
        print(f"DRY RUN OK: all {len(todo)} files ran in one transaction and were rolled back; live unchanged")
        return 0
    for v in todo:
        psql(url, "begin;\n" + GUARDS + SNAPSHOT + body(on_disk[v]) + CHECK + "commit;\n")
        print(f"APPLIED and recorded {on_disk[v].name}")
    after = live_versions(url)
    if after != list(on_disk):
        raise Refused(f"after applying, live list ({len(after)}) still differs from files ({len(on_disk)})")
    print(f"LIST MATCHES FILES: {len(after)} of {len(on_disk)}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("plan", "dry-run", "apply"):
        sys.exit(__doc__)
    try:
        sys.exit(main(sys.argv[1]))
    except Refused as e:
        print(f"REFUSED: {e}", file=sys.stderr)
        sys.exit(1)
