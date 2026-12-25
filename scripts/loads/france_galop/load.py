"""Turn a France Galop pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.france_galop_races (one row per race, with its page text) and raw.france_galop_results (place, horse,
number, sire/dam, margin, owner, trainer, jockey, weight, prize money, premiums, breeders, plus the full row as
JSON). Usage: python load.py pull.jsonl > load.sql. Re-runs skip loaded rows.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit
import whole

CREATE = """create table if not exists raw.france_galop_races (
  race_url text primary key, race_date text, venue text, race_name text, row_count int, page_text text,
  meeting_url text, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.france_galop_results (
  race_url text not null, row_no int not null, place text, horse text, number text, sire_dam text, margin text,
  owner text, trainer text, jockey text, weight text, prize text, breeders text, row_data jsonb,
  source_url text not null, pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (race_url, row_no));"""
KEYS = ["Place", "Cheval", "N°", "Père/Mère", "Écart au précédent", "Propriétaire", "Entraîneur", "Jockey", "Poids",
        "Gain", "Éleveurs"]


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v, ensure_ascii=False)


def batches(table, cols, rows):
    for i in range(0, len(rows), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i : i + 1000])
        print(f"insert into {table} ({cols}) values\n{values}\non conflict do nothing;")


def main(path):
    races, rows = [], []
    for line in open(path, encoding="utf-8"):
        r = json.loads(line)
        races.append([r["race_url"], r["race_date"], r["venue"], r["race_name"], len(r["rows"]), r["page_text"],
                      r["meeting_url"], r["race_url"], r["pulled_at"]])
        for n, x in enumerate(r["rows"], 1):
            rows.append([r["race_url"], n, *(x.get(k) for k in KEYS), x, r["race_url"], r["pulled_at"]])
    print(CREATE)
    batches("raw.france_galop_races", "race_url, race_date, venue, race_name, row_count, page_text, meeting_url, "
            "source_url, pulled_at", races)
    cols = ["race_url", "row_no", "place", "horse", "number", "sire_dam", "margin", "owner", "trainer", "jockey",
            "weight", "prize", "breeders", "row_data", "source_url", "pulled_at"]
    print(*whole.insert_sql("raw.france_galop_results", cols, rows, ["race_url"]), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
