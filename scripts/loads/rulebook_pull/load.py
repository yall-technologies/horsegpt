"""Turn a rulebook_pull JSON file into add-only SQL for rulebook.rules and watch pages.

Usage: python load.py pull.json > load.sql
"""

import json
import sys


def lit(value):
    if value is None:
        return "null"
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("\x00", "").replace("'", "''") + "'"


def rule_sql(row):
    kind, title = lit(row["rule_kind"]), lit(row["title"])
    detail, url, abbrev = lit(row["detail"]), lit(row["source_url"]), lit(row["abbrev"])
    digest = lit("|".join([row["abbrev"], row["rule_kind"], row["detail"], row["source_url"]]))
    return (
        "insert into rulebook.rules (org_uuid, rule_kind, season_year, title, detail,"
        " source_url, origin_table, content_hash) "
        "select o.thing_uuid, " + kind + ", 2026, " + title + ", " + detail + ", " + url
        + ", 'rulebook_pull', md5(" + digest + ") "
        "from rulebook.orgs o where rulebook.norm(o.abbrev) = rulebook.norm(" + abbrev + ")"
        " and o.merged_into is null "
        "on conflict (program_uuid, org_uuid, content_hash) do update"
        " set last_seen = now(), valid_to = null;"
    )


def main(path):
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    print("select rulebook.seed_orgs();")
    print("select rulebook.refresh_association_rules();")
    for row in data.get("rows") or []:
        print(rule_sql(row))


if __name__ == "__main__":
    main(sys.argv[1])
