"""Check a load's new rows against pipeline.quality_rules and record the results.

A rule applies when its field is a column of the loaded table. Site rules win over the general ones.
A rule's row_filter (JSON, see row_filter.py) limits which rows it measures. The counting runs read-only
under a time limit; only the result row is written.
"""

import json

import db
import row_filter

COLUMNS = """select column_name from information_schema.columns
where table_schema = :'schema' and table_name = :'name';"""

RULES = """select json_build_object('field', field, 'min_pct', min_fill_pct, 'row_filter', row_filter,
  'pattern', coalesce(valid_pattern, ''))
from (select distinct on (field) * from pipeline.quality_rules
      where source_slug = :'slug' or source_slug is null order by field, source_slug nulls last) r;"""

COUNT = """set transaction read only;
set local statement_timeout = '120s';
select concat_ws(' ', count(*), count(t.:"field"),
       count(*) filter (where :'pattern' <> '' and t.:"field"::text !~ :'pattern'))
from :"schema".:"name" t where t.pulled_at >= :'since'::timestamptz and ({where});"""

RECORD = """insert into pipeline.quality_results (load_run_id, target_table, field, rows_checked, rows_missing,
  rows_bad, pct_filled, min_fill_pct, passed)
select :'run_id'::bigint, :'table', :'field', :'n'::bigint, :'n'::bigint - :'filled'::bigint, :'bad'::bigint,
       case when :'n'::bigint = 0 then 0 else round(100.0 * :'filled'::bigint / :'n'::bigint, 1) end,
       :'min_pct'::numeric, :'passed'::boolean;"""


def check(run_id, slug, table, since):
    """Score every applicable field on rows pulled at or after `since`; return True when all pass."""
    schema, name = table.split(".")
    cols = set(db.run(COLUMNS, schema=schema, name=name))
    if "pulled_at" not in cols:
        return False
    passed_all = True
    for rule in (json.loads(line) for line in db.run(RULES, slug=slug)):
        if rule["field"] not in cols:
            continue
        passed_all = _score(run_id, schema, name, cols, rule, since) and passed_all
    return passed_all


def _score(run_id, schema, name, cols, rule, since):
    """Count one rule's rows read-only, record the result, return whether it passed."""
    field, min_pct = rule["field"], float(rule["min_pct"])
    try:
        where, params = row_filter.build(rule["row_filter"], cols)
    except ValueError:
        n = filled = bad = 0
    else:
        params.update(schema=schema, name=name, field=field, pattern=rule["pattern"], since=since)
        n, filled, bad = (int(x) for x in db.run(COUNT.format(where=where), **params)[0].split())
    passed = n > 0 and 100.0 * filled / n >= min_pct and bad == 0
    db.run(RECORD, run_id=run_id, table=f"{schema}.{name}", field=field, n=n, filled=filled, bad=bad,
           min_pct=min_pct, passed="true" if passed else "false")
    return passed
