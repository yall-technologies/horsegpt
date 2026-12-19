"""Turn a quality rule's row_filter into a safe WHERE fragment plus psql variables.

row_filter is JSON, never SQL: a list of conditions, each one of
  {"op": "not_match", "column": "<col>", "value": "<regex, case-insensitive>"}
  {"op": "not_in_set", "column": "<col>", "set": "<name from NAMED_SETS>"}
Columns must exist on the loaded table and sets must be named below. Every name goes in as :"var" and
every value as :'var', so nothing from the rules table is pasted into SQL or seen by psql as a command.
"""

import json

NAMED_SETS = {
    "equipe_team_starts": ("raw", "equipe_team_members", "team_start_id"),
}
BANNED = ("\\", ";", "\n", "\r", "--", "/*")
NOT_MATCH = """coalesce(t.:"{c}"::text, '') !~* :'{v}'"""
NOT_IN_SET = """not exists (select 1 from :"{s}".:"{t}" f where f.:"{k}" = t.:"{c}")"""


def build(raw, cols):
    """Return (sql, params) for a row_filter; raise ValueError for anything not allow-listed."""
    if not raw:
        return "true", {}
    if not isinstance(raw, str):
        raise ValueError("row_filter must be JSON text")
    if any(mark in raw for mark in BANNED):
        raise ValueError("row_filter holds a banned character")
    conds = json.loads(raw)
    if not isinstance(conds, list) or not all(isinstance(c, dict) for c in conds):
        raise ValueError("row_filter must be a JSON list of objects")
    parts, params = [], {}
    for i, cond in enumerate(conds):
        column, op = cond.get("column"), cond.get("op")
        if not isinstance(column, str) or not isinstance(op, str) or column not in cols:
            raise ValueError(f"row_filter column {column!r} is not on the table")
        params[f"rf_c{i}"] = column
        if op == "not_match" and isinstance(cond.get("value"), str):
            params[f"rf_v{i}"] = cond["value"]
            parts.append(NOT_MATCH.format(c=f"rf_c{i}", v=f"rf_v{i}"))
        elif op == "not_in_set" and cond.get("set") in NAMED_SETS:
            schema, table, key = NAMED_SETS[cond["set"]]
            params.update({f"rf_s{i}": schema, f"rf_t{i}": table, f"rf_k{i}": key})
            parts.append(NOT_IN_SET.format(s=f"rf_s{i}", t=f"rf_t{i}", k=f"rf_k{i}", c=f"rf_c{i}"))
        else:
            raise ValueError(f"row_filter op {op!r} or set is not allowed")
    return " and ".join(parts) or "true", params
