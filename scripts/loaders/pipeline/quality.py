"""Check a load's new rows against pipeline.quality_rules and record the results.

A rule applies when its field is a column of the loaded table. Site rules win over the general ones.
A rule's row_filter (admin-set SQL condition, from pipeline.quality_rules) limits which rows it measures.
"""

import db

COLUMNS = """select column_name from information_schema.columns
where table_schema = :'schema' and table_name = :'name';"""

SEP = "\x1f"
RULES = """select distinct on (field) concat_ws(chr(31), field, min_fill_pct, coalesce(row_filter, 'true'),
  coalesce(valid_pattern, ''))
from pipeline.quality_rules where source_slug = :'slug' or source_slug is null
order by field, source_slug nulls last;"""

CHECK = """with s as (
  select count(*) n, count(:"field") filled,
         count(*) filter (where :'pattern' <> '' and :"field"::text !~ :'pattern') bad
  from :"schema".:"name" where pulled_at >= :'since'::timestamptz and (:row_filter))
insert into pipeline.quality_results (load_run_id, target_table, field, rows_checked, rows_missing,
  rows_bad, pct_filled, min_fill_pct, passed)
select :'run_id'::bigint, :'schema' || '.' || :'name', :'field', n, n - filled, bad,
       case when n = 0 then 0 else round(100.0 * filled / n, 1) end, :'min_pct'::numeric,
       n > 0 and 100.0 * filled / n >= :'min_pct'::numeric and bad = 0
from s returning passed;"""


def check(run_id, slug, table, since):
    """Score every applicable field on rows pulled at or after `since`; return True when all pass."""
    schema, name = table.split(".")
    cols = set(db.run(COLUMNS, schema=schema, name=name))
    if "pulled_at" not in cols:
        return False
    passed_all = True
    for field, min_pct, row_filter, pattern in (line.split(SEP, 3) for line in db.run(RULES, slug=slug)):
        if field not in cols:
            continue
        params = {"run_id": run_id, "schema": schema, "name": name, "field": field}
        params.update(min_pct=min_pct, pattern=pattern, since=since, row_filter=row_filter)
        passed_all = db.run(CHECK, **params) == ["t"] and passed_all
    return passed_all
