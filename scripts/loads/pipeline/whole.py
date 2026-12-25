"""Add-only inserts for rows numbered by their place in a list: a class, rodeo or file goes in whole or not at all.

Sites reorder a list between visits (riders without a time, corrected placings). Adding only the row numbers we
don't hold yet would then double some riders and lose others, so a group already held is left as it is. The one
exception is `over_on`: a group read before its show was over takes the finished rows, and loses the early rows past
their end. A group whose finished list is empty keeps what it has."""

import collections
from string import Template

import sqllit

BATCH = 1000
TAIL = Template("""delete from $table h using (values $counts) f($cols, last_row)
where $same and h.row_no > f.last_row and h.pulled_at < $before;""")
INSERT = Template("""insert into $table ($cols)
select $picks from jsonb_populate_recordset(null::$table, $rows) v
where not exists (select 1 from $table h where $same and ${complete}h.pulled_at <> v.pulled_at)
on conflict ($key) do $clash;""")


def insert_sql(table, cols, rows, group, over_on=None):
    """The SQL that adds `rows` (lists in `cols` order, pulled_at among them) keyed by `group` plus row_no."""
    key = [*group, "row_no"]
    before = sqllit.lit(over_on.isoformat()) if over_on else None
    fresh = ", ".join(f"{c} = excluded.{c}" for c in cols if c not in key)
    parts = {
        "table": table, "cols": ", ".join(cols), "key": ", ".join(key), "picks": ", ".join(f"v.{c}" for c in cols),
        "same": " and ".join(f"h.{c} = v.{c}" for c in group),
        "complete": f"h.pulled_at >= {before} and " if over_on else "",
        "clash": f"update set {fresh} where {table}.pulled_at < {before}" if over_on else "nothing",
    }
    if over_on and rows:  # a finished list shorter than the early one: its left-over rows would double a run
        counts = collections.Counter(tuple(r[cols.index(c)] for c in group) for r in rows)
        values = ", ".join("(" + ", ".join(sqllit.lit(v) for v in [*g, n]) + ")" for g, n in counts.items())
        yield TAIL.substitute(table=table, counts=values, cols=", ".join(group), before=before,
                              same=" and ".join(f"h.{c} = f.{c}" for c in group))
    for i in range(0, len(rows), BATCH):
        objects = [{c: None if v == "" else v for c, v in zip(cols, r, strict=True)} for r in rows[i:i + BATCH]]
        yield INSERT.substitute(parts, rows=sqllit.lit(objects, jsonb=True))


def row_sql(table, cols, row, key, over_on):
    """The SQL that adds the one row standing for a show or post; one read before `over_on` takes the new values."""
    fresh = ", ".join(f"{c} = excluded.{c}" for c in cols if c != key)
    return (f"insert into {table} ({', '.join(cols)}) values\n({', '.join(sqllit.lit(v) for v in row)})\n"
            f"on conflict ({key}) do update set {fresh} where {table}.pulled_at < {sqllit.lit(over_on.isoformat())};")
