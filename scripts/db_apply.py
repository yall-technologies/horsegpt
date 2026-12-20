#!/usr/bin/env python3
"""Database pipeline (SYNC-1): apply change files to the live list, in order, each recorded.
Used only by .github/workflows/db-apply.yml, after scripts/db_guard.py has checked who started it and the typed bundle.

  python3 scripts/db_apply.py plan      read only: list the files live doesn't have yet, refuse anything unsafe
  python3 scripts/db_apply.py dry-run   run every pending file in one transaction, then roll it all back
  python3 scripts/db_apply.py apply     run each pending file in its own transaction and record it on the list

Needs DB_URL (the database to read or change) and EXPECTED (the bundle's file names, in order, set by db_guard.py).
A run stops at the first problem; nothing half-applied is left because every write is inside a transaction.
Default target is HorseGPT (web/supabase/migrations). DB_TARGET=yalls-backend or --target yalls-backend uses
web/supabase/results/migrations and web/supabase/results/undo. MIG_DIR and UNDO_DIR still override both."""
import hashlib
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from db_apply_catalog import CHECK, NO_UNDO, SNAPSHOT

TARGETS = {
    "horsegpt": (Path("web/supabase/migrations"), Path("web/supabase/undo")),
    "yalls-backend": (Path("web/supabase/results/migrations"), Path("web/supabase/results/undo")),
}
MIG_DIR = Path(os.environ.get("MIG_DIR", "web/supabase/migrations"))
UNDO_DIR = Path(os.environ.get("UNDO_DIR", "web/supabase/undo"))
FILE_RE = re.compile(r"^(\d{14})_(.+)\.sql$")
TXN_RE = re.compile(r"^\s*(begin|commit|rollback|start\s+transaction)\s*;", re.IGNORECASE | re.MULTILINE)
LIST = "supabase_migrations.schema_migrations"
# Safety timeouts are part of the pipeline's own safety, not business rules.
GUARDS = "set local lock_timeout = '5s';\nset local statement_timeout = '15min';\n"


# Refusal rules: every change file is scanned (comments removed, string and function bodies kept) before anything runs.
# Order matters: quoted things first, so a "--" or "/*" inside a string, a quoted name or a dollar body is not a
# comment.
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
# backslash = psql command (\!, \gexec); non-ASCII = a $é$ tag the scanner can't read
OUTSIDE_META = re.compile(r"[\\]|[^\x00-\x7f]")
DO_BODY = re.compile(r"\bdo\s+(?:language\s+\w+\s+)?(\$(?:[A-Za-z_]\w*)?\$)(.*?)\1", re.IGNORECASE | re.DOTALL)
DO_EXECUTE = re.compile(r"\bexecute\b(?!\s+(?:function|procedure)\s+[\w.\"]+\s*\()", re.IGNORECASE)
FN_MADE = re.compile(r"\bcreate\s+(?:or\s+replace\s+)?(?:function|procedure)\s+([\w.\"]+)", re.IGNORECASE)
UNICODE_NAME = re.compile(r"(?<![\w$])u&\s*[\s\"']", re.IGNORECASE)  # U&"..." / U&'...' anywhere, function bodies too
RULES = [
    (re.compile(r"\bdrop\b(?!\s+(?:default|not\s+null)\b)", re.IGNORECASE),
     "DROP (only DROP DEFAULT / DROP NOT NULL are allowed)"),
    (re.compile(r"\btruncate\b", re.IGNORECASE), "TRUNCATE"),
    (re.compile(r"\blanguage\s+[\'\"]?(?:internal|c)\b", re.IGNORECASE),
     "a function in an untrusted language (internal, C)"),
    (re.compile(NO_UNDO, re.IGNORECASE),
     "a call a rollback can't undo (id counters, other sessions, server files, slots, stats)"),
    (re.compile(r"\bcopy\s+(?:\(|[\w.\"]+\s*(?:\([^)]*\)\s*)?(?:to|from)\b)", re.IGNORECASE),
     "COPY (reads or writes outside the database)"),
    (re.compile(
        r"\bexecute\b(?!\s+on\b|\s+(?:function|procedure)\s+[\w.\"]+\s*\()(?!\s*'(?:[^']|'')*'\s*(?:into|using|;))",
        re.IGNORECASE,
     ),
     "SQL built at run time (EXECUTE of anything but one fixed string): write the statement out"),
    (re.compile(r"\bdo\s+(?:language\s+\w+\s+)?[eE]?'", re.IGNORECASE),
     "a DO block written as a string (use $$ ... $$)"),
    (re.compile(r"\bowner\s+to\b(?!\s+postgres\b)", re.IGNORECASE), "an ownership change to anyone but postgres"),
    (re.compile(r"\b(?:grant|revoke)\b(?:(?!\bon\b)[^;])*?\b(?:to|from)\b", re.IGNORECASE),
     "GRANT/REVOKE of a role (only grants ON objects)"),
    (re.compile(r"\bset\s+schema\b|\balter\s+attribute\b", re.IGNORECASE), "SET SCHEMA (a move) or ALTER ATTRIBUTE"),
    (re.compile(r"\brename\b", re.IGNORECASE), "RENAME"),
    (re.compile(r"\balter\s+(?:column\s+)?(?:\"(?:[^\"]|\"\")*\"|\w+)\s+(?:set\s+data\s+)?type\b", re.IGNORECASE),
     "ALTER COLUMN ... TYPE"),
    (re.compile(rf"(?<![\w$])\"?{PROTECTED}\"?\s*\.\s*[\"\w]", re.IGNORECASE),
     "a protected schema (mail, fleet_ops, yalls_id)"),
    (re.compile(rf"\bschema\b[^;]*?\b{PROTECTED}\b", re.IGNORECASE), "a protected schema (mail, fleet_ops, yalls_id)"),
    (re.compile(r"\bstandard_conforming_strings\b", re.IGNORECASE),
     "standard_conforming_strings (changes how strings are read)"),
    (re.compile(r"\b(?:create|alter)\s+role\b|session_authorization|default\s+privileges", re.IGNORECASE),
     "a role or privilege-default change"),
    (re.compile(r"\balter\s+(?:system|database)\b|\b(?:create|alter)\s+extension\b|\blo_unlink\b", re.IGNORECASE),
     "a database-wide setting, extension or large-object change"),
    (re.compile(r"_dbapply|dbapply\.snap", re.IGNORECASE), "the pipeline's own check"),
    (re.compile(r"\bconstraint\s+trigger\b|\bset\s+constraints\b", re.IGNORECASE),
     "a deferred trigger or SET CONSTRAINTS"),
    (re.compile(r"\bcron\b|\bnet\s*\.|pg_background", re.IGNORECASE),
     "a scheduled job or background/outgoing call (runs outside the check)"),
    (re.compile(r"\bevent\s+trigger\b|xml|\bts_stat\b|\bts_rewrite\b|graphql", re.IGNORECASE),
     "an event trigger or a query-running helper"),
    (re.compile(r"'[ \t]*\n\s*'"), "two string pieces joined across a line (hides words from this scan)"),
    (re.compile(
        r"track_counts|session_replication_role|\bdblink|_fdw\b|foreign\s+(?:data\s+wrapper|server|table)",
        re.IGNORECASE,
     ),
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
    """Refuse destructive or protected-schema SQL, naming the file and line.
    Comments are ignored; strings and dollar-quoted bodies are scanned too (a function body can drop things).
    Undo files are never passed here."""
    def blank(m: re.Match) -> str:
        t = m.group(0)
        if t.startswith("$"):  # a function body: keep it, but remove the comments inside it too
            open_tag = t[: t.index("$", 1) + 1]
            return open_tag + TOKENS.sub(blank, t[len(open_tag): -len(open_tag)]) + open_tag
        if t[:2] in ("e'", "E'"):  # backslash escapes spell words this scan can't see (nex\164val): write plain strings
            line = text.count(chr(10), 0, text.find(t)) + 1
            raise Refused(f"{name} line {line}: refused, an E'...' string (backslash escapes)")
        # postgres nests block comments; a scanner can't safely guess where one ends
        if t.startswith("/*") and "/*" in t[2:]:
            line = text.count(chr(10), 0, text.find(t)) + 1
            raise Refused(f"{name} line {line}: refused, a block comment inside a block comment")
        return " " + "\n" * t.count("\n") if t.startswith(("--", "/*")) else t  # a comment still splits words
    clean = TOKENS.sub(blank, text)
    # only what is in no string, name or comment
    outside = TOKENS.sub(lambda m: " " + "\n" * m.group(0).count("\n"), text)
    checks = (
        (OUTSIDE_META, "a psql meta-command (backslash) or a non-ASCII character", outside),
        (UNICODE_NAME, "a U& escape", clean),
        (TXN_ANY, "transaction control (the pipeline runs the only begin/commit)", outside),
    )
    for bad, what, where in checks:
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
    # a DO block runs right away: no EXECUTE at all inside one (a trigger's call aside)
    for m in DO_BODY.finditer(clean):
        if DO_EXECUTE.search(m.group(2)):
            raise Refused(f"{name} line {clean.count(chr(10), 0, m.start()) + 1}: refused, EXECUTE inside a DO block")
    # by bare name: any schema, any args
    made = [n.lower().replace('"', "").rsplit(".", 1)[-1] for n in FN_MADE.findall(clean)]
    twice = sorted({n for n in made if made.count(n) > 1})
    if twice:  # define once: a body swapped later in the same file could run first and hide what it did
        raise Refused(f"{name}: refused, function created more than once in one file: {', '.join(twice)}")


def configure_target(target: str) -> None:
    """Point the pipeline at HorseGPT or yalls-backend unless MIG_DIR/UNDO_DIR are already set."""
    global MIG_DIR, UNDO_DIR
    if target not in TARGETS:
        raise Refused(f"unknown database target '{target}' (horsegpt or yalls-backend)")
    mig, undo = TARGETS[target]
    if "MIG_DIR" not in os.environ:
        MIG_DIR = mig
    if "UNDO_DIR" not in os.environ:
        UNDO_DIR = undo
    if not MIG_DIR.is_dir() or not UNDO_DIR.is_dir():
        raise Refused(f"missing migration or undo folder for target {target}: {MIG_DIR} / {UNDO_DIR}")


def files() -> dict[str, Path]:
    found: dict[str, Path] = {}
    if not MIG_DIR.is_dir():
        raise Refused(f"migration folder is missing: {MIG_DIR}")
    for p in sorted(MIG_DIR.iterdir()):
        if (m := FILE_RE.match(p.name)) and found.setdefault(m.group(1), p) != p:
            raise Refused(f"{found[m.group(1)].name} and {p.name} have the same version: renumber one")
    return dict(sorted(found.items()))


def psql(url: str, sql: str) -> str:
    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False) as f:
        f.write("\\set ON_ERROR_STOP 1\n" + sql)
    try:
        run = subprocess.run(
            ["psql", url, "-X", "-q", "-At", "-f", f.name], capture_output=True, text=True, check=False
        )
    finally:
        os.unlink(f.name)
    if run.returncode:
        raise Refused(f"database said:\n{run.stderr.strip()}")
    return run.stdout


def live_versions(url: str) -> list[str]:
    query = "select version from supabase_migrations.schema_migrations order by version;"
    return [v for v in psql(url, query).split() if v]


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
        pending_names = ", ".join(names) or "nothing"
        approved = ", ".join(expected) or "nothing"
        raise Refused(f"pending is [{pending_names}] but the approved list is [{approved}]")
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
    return (
        text[: first.start()]
        + "-- (outer begin; run by the pipeline)"
        + text[first.end() : last.start()]
        + "-- (outer commit; run by the pipeline)"
        + text[last.end() :]
    )


def body(p: Path) -> str:
    v, name = FILE_RE.match(p.name).groups()
    insert = "".join((
        "insert into supabase_migrations.schema_migrations (version, name, statements) values (",
        quote(v),
        ", ",
        quote(name),
        ", '{}');\n",
    ))
    return "\\echo applying " + p.name + "\n" + unwrap(p) + "\n" + insert


def show(todo: list[str], on_disk: dict[str, Path]) -> None:
    for v in todo:
        p = on_disk[v]
        print(f"  {p.name}  sha256 {hashlib.sha256(p.read_bytes()).hexdigest()[:16]}  undo UNDO_{p.name}")


def main(mode: str, target: str = "horsegpt") -> int:
    configure_target(target)
    url = os.environ.get("DB_URL", "")
    if not url:
        raise Refused("DB_URL is not set")
    expected = [v.strip() for v in os.environ.get("EXPECTED", "").split(",") if v.strip()]
    on_disk, live = files(), live_versions(url)
    todo = pending(on_disk, live, expected)
    newest = live[-1] if live else "none"
    print(f"live list: {len(live)} entries, newest {newest}; files: {len(on_disk)}; pending: {len(todo)}")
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


def parse_argv(argv: list[str]) -> tuple[str, str]:
    args = list(argv[1:])
    target = os.environ.get("DB_TARGET", "horsegpt")
    if args[:1] == ["--target"]:
        if len(args) < 3:
            raise Refused("usage: db_apply.py [--target horsegpt|yalls-backend] plan|dry-run|apply")
        target, args = args[1], args[2:]
    if len(args) != 1 or args[0] not in ("plan", "dry-run", "apply"):
        raise Refused("usage: db_apply.py [--target horsegpt|yalls-backend] plan|dry-run|apply")
    return args[0], target


if __name__ == "__main__":
    try:
        mode, target = parse_argv(sys.argv)
        sys.exit(main(mode, target))
    except Refused as e:
        print(f"REFUSED: {e}", file=sys.stderr)
        sys.exit(1)
