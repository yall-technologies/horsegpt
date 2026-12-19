#!/usr/bin/env python3
"""Database pipeline (SYNC-1): apply change files to the live list, in order, each recorded.
Used only by .github/workflows/db-apply.yml, after scripts/db_guard.py has checked who started it and the typed bundle.

  python3 scripts/db_apply.py plan      read only: list the files live doesn't have yet, refuse anything unsafe
  python3 scripts/db_apply.py dry-run   run every pending file in one transaction, then roll it all back
  python3 scripts/db_apply.py apply     run each pending file in its own transaction and record it on the list

Needs DB_URL (the database to read or change) and EXPECTED (the bundle's file names, in order, set by db_guard.py).
A run stops at the first problem; nothing half-applied is left because every write is inside a transaction."""
import hashlib
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from db_apply_catalog import BODY_BAD, BODY_Q, NO_UNDO, PROTECTED_ROWS, SNAP_Q

MIG_DIR = Path(os.environ.get("MIG_DIR", "web/supabase/migrations"))
UNDO_DIR = Path(os.environ.get("UNDO_DIR", "web/supabase/undo"))
FILE_RE = re.compile(r"^(\d{14})_(.+)\.sql$")
TXN_RE = re.compile(r"^\s*(begin|commit|rollback|start\s+transaction)\s*;", re.IGNORECASE | re.MULTILINE)
LIST = "supabase_migrations.schema_migrations"
# Safety timeouts are part of the pipeline's own safety, not business rules.
GUARDS = "set local lock_timeout = '5s';\nset local statement_timeout = '15min';\n"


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
   where schemaname in {PROTECTED_ROWS} and n_tup_ins + n_tup_upd + n_tup_del > 0;
  if v is not null then raise exception 'DB_APPLY_REFUSED: rows changed in a protected schema: %', v; end if;
  select pg_catalog.string_agg(pg_catalog.split_part(changed.line, ' ', 1), ', ') into v from (
    select line from ({BODY_Q}) s
    except select pg_catalog.unnest(pg_catalog.string_to_array(pg_catalog.current_setting('dbapply.bodies'), E'\\n'))) changed
   join pg_catalog.pg_proc p on changed.line operator(pg_catalog.^@) (p.pronamespace::pg_catalog.regnamespace::text || '.' || p.proname || '(')
   where (p.prosrc || coalesce(pg_catalog.pg_get_function_sqlbody(p.oid), '') || coalesce(p.proconfig::text, ''))
         operator(pg_catalog.~*) '{BODY_BAD}'
      or not (select l.lanpltrusted from pg_catalog.pg_language l where l.oid = p.prolang);  -- no new internal/C functions
  if v is not null then raise exception 'DB_APPLY_REFUSED: a new or changed function builds SQL at run time or reaches a protected schema: %', v; end if;
  if exists (select line from ({SNAP_Q}) s where (pg_catalog.split_part(line, ' ', 2) ~ '^(mail|fleet_ops|yalls_id)[.]'
                                                  or pg_catalog.split_part(line, ' ', 1) in ('dep', 'member', 'defacl', 'role', 'rolecfg', 'lo')
                                                  or line ~ ' pg_(extension|foreign_server|foreign_data_wrapper|publication\\w*|subscription|event_trigger|language|transform)$')
             except select pg_catalog.unnest(pg_catalog.string_to_array(pg_catalog.current_setting('dbapply.snap'), E'\\n'))) then
    raise exception 'DB_APPLY_REFUSED: a new role, role setting, membership, default privilege, extension, foreign link, publication, event trigger, language or large object, or something added to or pointing at a protected schema';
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
DO_BODY = re.compile(r"\bdo\s+(?:language\s+\w+\s+)?(\$(?:[A-Za-z_]\w*)?\$)(.*?)\1", re.IGNORECASE | re.DOTALL)
DO_EXECUTE = re.compile(r"\bexecute\b(?!\s+(?:function|procedure)\s+[\w.\"]+\s*\()", re.IGNORECASE)
FN_MADE = re.compile(r"\bcreate\s+(?:or\s+replace\s+)?(?:function|procedure)\s+([\w.\"]+)", re.IGNORECASE)
UNICODE_NAME = re.compile(r"(?<![\w$])u&\s*[\s\"']", re.IGNORECASE)  # U&"..." / U&'...' anywhere, function bodies too
RULES = [
    (re.compile(r"\bdrop\b(?!\s+(?:default|not\s+null)\b)", re.IGNORECASE), "DROP (only DROP DEFAULT / DROP NOT NULL are allowed)"),
    (re.compile(r"\btruncate\b", re.IGNORECASE), "TRUNCATE"),
    (re.compile(r"\blanguage\s+[\'\"]?(?:internal|c)\b", re.IGNORECASE), "a function in an untrusted language (internal, C)"),
    (re.compile(NO_UNDO, re.IGNORECASE), "a call a rollback can't undo (id counters, other sessions, server files, slots, stats)"),
    (re.compile(r"\bcopy\s+(?:\(|[\w.\"]+\s*(?:\([^)]*\)\s*)?(?:to|from)\b)", re.IGNORECASE), "COPY (reads or writes outside the database)"),
    (re.compile(r"\bexecute\b(?!\s+on\b|\s+(?:function|procedure)\s+[\w.\"]+\s*\()(?!\s*'(?:[^']|'')*'\s*(?:into|using|;))", re.IGNORECASE),
     "SQL built at run time (EXECUTE of anything but one fixed string): write the statement out"),
    (re.compile(r"\bdo\s+(?:language\s+\w+\s+)?[eE]?'", re.IGNORECASE), "a DO block written as a string (use $$ ... $$)"),
    (re.compile(r"\bowner\s+to\b(?!\s+postgres\b)", re.IGNORECASE), "an ownership change to anyone but postgres"),
    (re.compile(r"\b(?:grant|revoke)\b(?:(?!\bon\b)[^;])*?\b(?:to|from)\b", re.IGNORECASE), "GRANT/REVOKE of a role (only grants ON objects)"),
    (re.compile(r"\bset\s+schema\b|\balter\s+attribute\b", re.IGNORECASE), "SET SCHEMA (a move) or ALTER ATTRIBUTE"),
    (re.compile(r"\brename\b", re.IGNORECASE), "RENAME"),
    (re.compile(r"\balter\s+(?:column\s+)?(?:\"(?:[^\"]|\"\")*\"|\w+)\s+(?:set\s+data\s+)?type\b", re.IGNORECASE), "ALTER COLUMN ... TYPE"),
    (re.compile(rf"(?<![\w$])\"?{PROTECTED}\"?\s*\.\s*[\"\w]", re.IGNORECASE), "a protected schema (mail, fleet_ops, yalls_id)"),
    (re.compile(rf"\bschema\b[^;]*?\b{PROTECTED}\b", re.IGNORECASE), "a protected schema (mail, fleet_ops, yalls_id)"),
    (re.compile(r"\bstandard_conforming_strings\b", re.IGNORECASE), "standard_conforming_strings (changes how strings are read)"),
    (re.compile(r"\b(?:create|alter)\s+role\b|session_authorization|default\s+privileges", re.IGNORECASE),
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


# SET ROLE switches who the rest of the file runs as, so it is always refused, with one exception that is not a role
# switch at all: a plain column write, UPDATE <table> [alias] SET role = ... (a table with a column named "role").
SET_ROLE = re.compile(r"\bset\s+(?:(?:local|session)\s+)?role\b", re.IGNORECASE)
UPDATE_TARGET = re.compile(r"\bupdate\s+(?:only\s+)?(?:\"?[\w$]+\"?\s*\.\s*)?\"?[\w$]+\"?"
                           r"(?:\s+(?:as\s+)?(?!set\b)[\w$]+)?\s+$", re.IGNORECASE)


def set_role_hit(clean: str) -> re.Match | None:
    for m in SET_ROLE.finditer(clean):
        before = clean[max(0, m.start() - 200): m.start()]
        column_write = re.match(r"\s*=(?!=)", clean[m.end():]) and UPDATE_TARGET.search(before)
        if not column_write:
            return m
    return None


def refuse_destructive(name: str, text: str) -> None:
    """Refuse destructive or protected-schema SQL, naming the file and line. Comments are ignored; strings and dollar-quoted
    bodies are scanned too (a function body can drop things). Undo files are never passed here."""
    def blank(m: re.Match) -> str:
        t = m.group(0)
        if t.startswith("$"):  # a function body: keep it, but remove the comments inside it too
            open_tag = t[: t.index("$", 1) + 1]
            return open_tag + TOKENS.sub(blank, t[len(open_tag): -len(open_tag)]) + open_tag
        if t[:2] in ("e'", "E'"):  # backslash escapes spell words this scan can't see (nex\164val): write plain strings
            raise Refused(f"{name} line {text.count(chr(10), 0, text.find(t)) + 1}: refused, an E'...' string (backslash escapes)")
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
    hit = set_role_hit(clean)
    if hit:
        line = clean.count("\n", 0, hit.start()) + 1
        shown = clean.splitlines()[line - 1].strip()[:80]
        raise Refused(f"{name} line {line}: refused, contains a role switch (SET ROLE): {shown}")
    for m in DO_BODY.finditer(clean):  # a DO block runs right away: no EXECUTE at all inside one (a trigger's call aside)
        if DO_EXECUTE.search(m.group(2)):
            raise Refused(f"{name} line {clean.count(chr(10), 0, m.start()) + 1}: refused, EXECUTE inside a DO block")
    made = [n.lower().replace('"', "").rsplit(".", 1)[-1] for n in FN_MADE.findall(clean)]  # by bare name: any schema, any args
    twice = sorted({n for n in made if made.count(n) > 1})
    if twice:  # define once: a body swapped later in the same file could run first and hide what it did
        raise Refused(f"{name}: refused, function created more than once in one file: {', '.join(twice)}")


def files() -> dict[str, Path]:
    found: dict[str, Path] = {}
    for p in sorted(MIG_DIR.iterdir()):
        if (m := FILE_RE.match(p.name)) and found.setdefault(m.group(1), p) != p:
            raise Refused(f"{found[m.group(1)].name} and {p.name} have the same version: renumber one")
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
    names = [on_disk[v].name for v in todo]  # whole file names: a file swapped under a reviewed version is refused
    if names != expected:
        raise Refused(f"pending is [{', '.join(names) or 'nothing'}] but the approved list is [{', '.join(expected) or 'nothing'}]")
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
