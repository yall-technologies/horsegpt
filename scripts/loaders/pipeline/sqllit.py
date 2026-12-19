"""One safe way for loaders to write a value as a SQL literal in a psql script.

Text becomes an E'' string with every control character escaped (\\x0a style), so the SQL line psql reads
holds only printable characters: no newline, carriage return or NUL can end a line inside a quote, and psql
can never see a backslash command there. NUL is dropped (Postgres text cannot store it). Floats that are
not finite are refused. dict/list values become JSON text.
"""

import json
import math

ESCAPES = {"\\": "\\\\", "'": "\\'"}


def _text(s):
    out = []
    for ch in s.replace("\x00", ""):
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
        return _text(json.dumps(v, ensure_ascii=ensure_ascii)) + ("::jsonb" if jsonb else "")
    s = str(v)
    return _text(s.strip() if strip else s)
