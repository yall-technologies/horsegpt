"""Check a load's new rows against pipeline.quality_rules and record the results.

A rule applies when its field is a column of the loaded table. Site rules win over the general ones.
A rule's row_filter (JSON, see row_filter.py) limits which rows it measures. The counting runs read-only under
the time limit in pipeline.settings quality_check_timeout_s (120 if unset); only the result row is written.
"""

import json
import sys

import db
import row_filter

COLUMNS = """select column_name from information_schema.columns
where table_schema = :'schema' and table_name = :'name';"""

RULES = """select json_build_object('field', field, 'min_pct', min_fill_pct, 'row_filter', row_filter,
  'pattern', coalesce(valid_pattern, ''))
from (select distinct on (field) * from pipeline.quality_rules
      where source_slug = :'slug' or source_slug is null order by field, source_slug nulls last) r;"""

TIMEOUT = """select greatest(1, coalesce((select value from pipeline.settings
                                         where key = 'quality_check_timeout_s'), 120))::int;"""

COUNT = """set transaction read only;
select set_config('statement_timeout', :'timeout_s' || 's', true);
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
    timeout_s = db.run(TIMEOUT)[0]
    passed_all = True
    for rule in (json.loads(line) for line in db.run(RULES, slug=slug)):
        if rule["field"] not in cols:
            continue
        passed_all = _score(run_id, schema, name, cols, rule, since, timeout_s) and passed_all
    return passed_all


def _score(run_id, schema, name, cols, rule, since, timeout_s):
    """Count one rule's rows read-only, record the result, return whether it passed. A rule that can't be measured
    (refused filter, bad pattern, timeout) is recorded as failed with 0 rows checked; the other rules still run.
    The table grew before this runs, so 0 new rows means the pull did not stamp pulled_at: failed. With a row_filter,
    0 rows in scope is allowed (the filter left none of the new rows) and is recorded as passed with 0 rows checked."""
    field, min_pct = rule["field"], float(rule["min_pct"])
    try:
        where, params = row_filter.build(rule["row_filter"], cols)
        params.update(schema=schema, name=name, field=field, pattern=rule["pattern"], since=since, timeout_s=timeout_s)
        n, filled, bad = (int(x) for x in db.run(COUNT.format(where=where), **params)[-1].split())
    except (ValueError, TypeError, RuntimeError) as err:
        n = filled = bad = 0
        print(f"quality {schema}.{name} {field}: not measured: {str(err)[:300]}", file=sys.stderr)
    else:
        if n == 0 and rule["row_filter"]:
            print(f"quality {schema}.{name} {field}: the row filter left no new rows in scope (recorded, 0 checked)")
            return _record(run_id, schema, name, field, (0, 0, 0), min_pct, True)
        if n == 0:
            print(f"quality {schema}.{name} {field}: rows added, none with pulled_at >= {since}", file=sys.stderr)
    passed = n > 0 and 100.0 * filled / n >= min_pct and bad == 0
    return _record(run_id, schema, name, field, (n, filled, bad), min_pct, passed)


def _record(run_id, schema, name, field, counts, min_pct, passed):
    n, filled, bad = counts
    db.run(
        RECORD,
        run_id=run_id,
        table=f"{schema}.{name}",
        field=field,
        n=n,
        filled=filled,
        bad=bad,
        min_pct=min_pct,
        passed="true" if passed else "false",
    )
    return passed
