"""Database dead ends: functions nothing calls, tables nothing reads, switches with no Admin Studio editor, and
mini-apps with no screen yet. A call counts from app code, server functions, loaders, schedules, triggers, row rules
and other database functions; a table's own set-up statements (create, index, grant, row rule, seed or fill rows)
do not."""

import re

from files import ROOT, WEB, app_code, caller_text_files, edge_code, read

MIG = WEB / "supabase" / "migrations"
OUR_SCHEMA = r"\"?(horsegpt\w*|records|pipeline)\"?"
DEF_FN = re.compile(r"create\s+(?:or\s+replace\s+)?function\s+" + OUR_SCHEMA + r"\.\"?(\w+)\"?\s*\(", re.I)
DEF_TABLE = re.compile(
    r"create\s+(?:or\s+replace\s+)?(?:unlogged\s+)?(?:materialized\s+)?(?:table|view)\s+(?:if\s+not\s+exists\s+)?"
    + OUR_SCHEMA + r"\.\"?(\w+)\"?", re.I)
SUBJECT = re.compile(
    r"^\s*(?:alter\s+(?:table|view|function|materialized\s+view)\s+(?:if\s+exists\s+)?(?:only\s+)?"
    r"|create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?\"?\w*\"?\s+on\s+(?:only\s+)?"
    r"|create\s+policy\s+\"?[^\"]*\"?\s+on\s+|drop\s+policy\s+(?:if\s+exists\s+)?\"?[^\"]*\"?\s+on\s+"
    r"|(?:grant|revoke)\s+[\w\s,()]+?\s+on\s+(?:table\s+|function\s+|all\s+\w+\s+in\s+schema\s+)?"
    r"|comment\s+on\s+(?:table|view|column|function)\s+|insert\s+into\s+|update\s+|drop\s+(?:table|view|function)\s+(?:if\s+exists\s+)?"
    r"|create\s+trigger\s+\w+\s+[\w\s,]+?\s+on\s+|select\s+pg_catalog\.setval\('?)"
    + OUR_SCHEMA + r"\.\"?(\w+)", re.I)
# The node register names every table, so being named there is not a use of the table.
NODE_LIST = re.compile(
    r"^\s*(?:insert\s+into\s+core\.(?:node_sources|graph_pathways)\b"
    r"|create\s+(?:or\s+replace\s+)?function\s+core\.(?:sync_table|register_on_demand)\s*\()", re.I)
APP_SKIP = ("legacy",)


def statements(sql: str) -> list[str]:
    """Split a change file into statements, keeping $$ function bodies whole."""
    out, cur, i, tag = [], [], 0, None
    while i < len(sql):
        if tag is None and sql.startswith("--", i):
            j = sql.find("\n", i)
            i = len(sql) if j < 0 else j
            continue
        m = re.match(r"\$\w*\$", sql[i:]) if sql[i] == "$" else None
        if m:
            tag = None if tag == m.group(0) else (tag or m.group(0))
            cur.append(m.group(0))
            i += len(m.group(0))
            continue
        if sql[i] == ";" and tag is None:
            out.append("".join(cur))
            cur = []
        else:
            cur.append(sql[i])
        i += 1
    out.append("".join(cur))
    return [s for s in out if s.strip()]


def _defined() -> tuple[set[str], set[str], list[str]]:
    fns, tables, stmts = set(), set(), []
    for f in sorted(MIG.glob("*.sql")):
        if not re.search(r"horsegpt|records|pipeline", f.name):
            continue
        for st in statements(read(f)):
            stmts.append(st)
            fns |= {m[1] for m in DEF_FN.findall(st)}
            tables |= {m[1] for m in DEF_TABLE.findall(st)}
    return fns, tables, stmts


def _sql_refs(stmts: list[str], names: set[str]) -> set[str]:
    """Names used by some statement other than their own set-up."""
    used = set()
    for st in stmts:
        if NODE_LIST.match(st):
            continue
        own = set()
        d = DEF_FN.search(st) or DEF_TABLE.search(st)
        if d and d.start() < 40:
            own.add(d.group(2))
        s = SUBJECT.match(st)
        if s:
            own.add(s.group(2))
        body = st
        if s and re.match(r"\s*create\s+trigger", st, re.I):
            own.discard(None)
            body = st[s.end():]
            own = set()
        for w in set(re.findall(r"\b\w+\b", body)) & names:
            if w not in own:
                used.add(w)
    return used


def _code_refs(names: set[str]) -> set[str]:
    text = "\n".join(read(p) for p in app_code() + edge_code() + caller_text_files())
    quoted = set(re.findall(r"[\"'`](\w+)[\"'`]", text))
    dotted = set(re.findall(r"\b" + OUR_SCHEMA + r"\.(\w+)", text))
    return (quoted | {d[1] for d in dotted}) & names


def _editor_tables() -> set[str]:
    admin = [p for p in app_code() if "admin-support" in p.parts or "admin" in p.parts]
    text = "\n".join(read(p) for p in admin)
    return set(re.findall(r"[\"'`](\w+)[\"'`]", text))


def _policy_keys() -> list[tuple[str, str]]:
    out = []
    for f in sorted((WEB / "src" / "core" / "policy").glob("*.ts")):
        consts = dict(re.findall(r"const (\w+) = \"(\w+)\" as const", read(f)))
        for key, table in re.findall(r"^\s*(\w+): \{ table: (\w+|\"\w+\")", read(f), re.M):
            out.append((key, consts.get(table, table.strip('"'))))
    return out


def _apps_without_screen() -> list[str]:
    out = []
    for m in sorted((WEB / "src" / "features").glob("*/manifest.ts")):
        t = read(m)
        if re.search(r"^\s*routes:\s*\[\s*\]", t, re.M) and not re.search(r"^\s*panels:\s*\[\s*\{", t, re.M):
            out.append(m.parent.name)
    return out


def scan() -> dict[str, list[str]]:
    fns, tables, stmts = _defined()
    names = fns | tables
    used = _sql_refs(stmts, names) | _code_refs(names)
    editors = _editor_tables()
    return {
        "db-function-no-caller": sorted(fns - used),
        "db-table-no-reader": sorted(tables - used - fns),
        "setting-no-editor": sorted(f"{t}.{k}" for k, t in _policy_keys() if t not in editors),
        "app-no-screen": _apps_without_screen(),
    }


if __name__ == "__main__":
    for kind, items in scan().items():
        print(kind, len(items), items[:15])
    print(ROOT)
