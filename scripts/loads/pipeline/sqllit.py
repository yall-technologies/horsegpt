"""One safe way for loaders to write a value as a SQL literal in a psql script.

Text becomes an E'' string with every control character escaped (\\x0a style), so the SQL line psql reads
holds only printable characters: no newline, carriage return or NUL can end a line inside a quote, and psql
can never see a backslash command there. NUL is dropped (Postgres text cannot store it). Floats that are
not finite are refused. dict/list values become JSON text.
"""

import json
import math
import re

JSON_TOKEN = re.compile(r"\\\\|\\u0000")  # an escaped backslash, or a \u0000 escape (jsonb refuses that one)
JSON_NUL = "\\u0000"
ESCAPES = {"\\": "\\\\", "'": "\\'"}


def _text(s):
    out = []
    s = s.replace("\x00", "").encode("utf-8", "replace").decode("utf-8")  # NUL dropped, lone surrogates become ?
    for ch in s:
        if ch in ESCAPES:
            out.append(ESCAPES[ch])
        elif ord(ch) < 0x20 or ord(ch) == 0x7F:
            out.append(f"\\x{ord(ch):02x}")
        else:
            out.append(ch)
    return "E'" + "".join(out) + "'"


def lit(v, *, keep_empty=False, strip=False, jsonb=False, ensure_ascii=True):
    """Return v as SQL: null, true/false, a number, or an escaped E'' string ('' is null unless keep_empty)."""
    if v is None or (v == "" and not keep_empty):
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        if not math.isfinite(v):
            raise ValueError(f"refusing non-finite number {v!r}")
        return repr(v)
    if isinstance(v, (dict, list)):
        raw = json.dumps(v, ensure_ascii=False, allow_nan=False)  # NaN/Infinity inside JSON refused too
        clean = json.loads(raw.encode("utf-8", "replace"))  # lone surrogates become ?
        text = JSON_TOKEN.sub(lambda m: "" if m[0] == JSON_NUL else m[0], json.dumps(clean, ensure_ascii=ensure_ascii))
        return _text(text) + ("::jsonb" if jsonb else "")
    s = str(v)
    return _text(s.strip() if strip else s)


def target(table, create_sql):
    """Return 'table (col, ...)' for an insert, with the columns in the order the loader's CREATE names them,
    leaving out key clauses and columns the database fills itself (those with a default, like row_uuid)."""
    body = create_sql.split(f"create table if not exists {table} (", 1)[1]
    depth, part, parts = 0, "", []
    for ch in body:
        if ch == "(":
            depth += 1
        elif ch == ")":
            if depth == 0:
                break
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(part)
            part = ""
        else:
            part += ch
    parts.append(part)
    cols = [
        p.split()[0]
        for p in (x.strip() for x in parts)
        if p and not p.lower().startswith(("primary key", "unique", "constraint")) and " default " not in p.lower()
    ]
    return f"{table} ({', '.join(cols)})"
