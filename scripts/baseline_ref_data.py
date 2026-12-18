#!/usr/bin/env python3
"""Write the setup lists HorseGPT runs on (plans, limits, help rules, choice lists, settings) as a SQL file.

Read only: runs SELECTs with psql against SUPABASE_DB_URL and writes one INSERT per row, each
'on conflict do nothing', so the file builds a fresh copy and is harmless on live.
Only tables with no member columns are listed; member data never goes in this file.
Usage: SUPABASE_DB_URL=... python3 scripts/baseline_ref_data.py baseline_ref_data.sql
"""
import os
import subprocess
import sys

# Setup lists with no user_id / owner_id / created_by / barn_id column (checked Dec 17).
TABLES = [
    "plans", "plan_limits", "plan_features", "features", "feature_flags", "feature_switches",
    "system_settings", "trust_levels", "refresh_rules", "record_types", "care_record_kinds",
    "management_areas", "area_helpers", "ai_helpers", "helper_rules", "helper_questions",
    "setup_lists", "setup_questions", "format_profiles", "glossary_terms", "news_sources",
    "support_replies", "answer_test_questions",
]

QUERY = (
    "select format('insert into horsegpt.%1$I select * from json_populate_record(null::horsegpt.%1$I, %2$L) "
    "on conflict do nothing;', '{t}', row_to_json(x)::text) from horsegpt.{t} x"
)


def main(out_path: str) -> int:
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        print("SUPABASE_DB_URL is not set")
        return 1
    lines = ["-- Clean starting file, part 3: HorseGPT's setup lists, read from live (no member data).",
             "-- Each row is added only if missing, so this is safe on an empty copy and on live."]
    total = 0
    for t in TABLES:
        res = subprocess.run(["psql", url, "-X", "-A", "-t", "--record-separator-zero", "-v", "ON_ERROR_STOP=1", "-c", QUERY.format(t=t)],
                             capture_output=True, text=True)
        if res.returncode != 0:
            print(f"{t}: FAILED {res.stderr.strip()}")
            return 1
        rows = [r.strip("\n") for r in res.stdout.split("\0") if r.strip()]  # rows can hold line breaks
        print(f"{t}: {len(rows)} rows")
        total += len(rows)
        lines.append(f"\n-- {t}: {len(rows)} rows")
        lines.extend(rows)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"total {total} rows -> {out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
