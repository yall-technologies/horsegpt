"""Build a scratch copy of the parts of yalls-backend that the name cleanup touches, with made-up people and horses.

The functions come from web/supabase/registry and are checked byte for byte against the live ones (md5 read Dec 23),
so a test that passes here ran against the same text the change file will meet."""

import json
import os
import re
import subprocess
from itertools import takewhile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2] / "web/supabase"
CHANGE = sorted(
    (ROOT / "yalls-backend").glob("202612*_names_*.sql"),
    key=lambda f: int(f.name.split("_")[2]),  # 9 before 10, as the bundles run them
)
KEEP = "20261224_names_9_keep_decisions.sql"
UNDO_KEEP = ROOT / f"yalls-backend/UNDO_{KEEP}"
UNDO_CLAIMS = ROOT / "yalls-backend/UNDO_20261224_names_10_claims_see_joins.sql"
UNDO_APART = ROOT / "yalls-backend/UNDO_20261224_names_11_apart.sql"
UNDO_PAGES = ROOT / "yalls-backend/UNDO_20261224_names_13_placeholder_pages.sql"
UNDO_SHARED = ROOT / "yalls-backend/UNDO_20261224_names_14_shared_horses.sql"
UNDO_SHARED_READ = ROOT / "yalls-backend/UNDO_20261224_names_15_shared_horses_read.sql"
UNDO_ASK = ROOT / "yalls-backend/UNDO_20261224_names_16_same_horse.sql"
UNDO_TIMES = ROOT / "yalls-backend/UNDO_20261224_names_18_no_times.sql"
UNDO_LEFT = ROOT / "yalls-backend/UNDO_20261224_names_17_leftovers.sql"
UNDO = ROOT / "yalls-backend/UNDO_20261223_names.sql"
RESULTS = "20261216_horsegpt_results_read.sql"
ENTITIES = "20261216h_horsegpt_entities.sql"
SAME = "20261216l_entity_maybe_same.sql"
FN = re.compile(
    r"create\s+(?:or\s+replace\s+)?function\s+(?:public|horsegpt_read)\.(\w+)\s*\(.*?\bas\s+(\$\w*\$).*?\2[^;]*;",
    re.S | re.I,
)

# function: (file, md5 of the live pg_get_functiondef)
LIVE = {
    "ok": ("20261215_horsegpt_read_lookup.sql", "010d7bbddb73427ce27364399f37819d"),
    "ok_admin": ("20261216e_directory_map_admin.sql", "4cf7a46cd8ae3dd9307b9a16e97c1d14"),
    "q": (RESULTS, "5417089484ab6cb4f909acdf2a0b87ef"),
    "d": (RESULTS, "69720d72723ea58e3d16bd990043e833"),
    "barrel_dupe": (RESULTS, "84aff7868efaa3917b05b83c28e95f8f"),
    "horsegpt_results_find": (RESULTS, "6c029b6dee7dfdd5724f326b4df1a3ff"),
    "horsegpt_events_find": (RESULTS, "397ab2e9a4626ccb736e9abb6f4cef2f"),
    "horsegpt_event_get": (RESULTS, "b809b4d7fdf758dc4baa9698ba93eb4e"),
    "horsegpt_results_for": (RESULTS, "900183fca6aa5ff0daee5336286000ab"),
    "horsegpt_event_results": (RESULTS, "e9affd3f86821de8b1b41731ef3ee7e7"),
    "ent_norm": (ENTITIES, "a9c409a14a59847a2c43e5a546f1bbed"),
    "horsegpt_entity_horse": (ENTITIES, "0ebe7ce0b8667871ddde654e76a6d7ab"),
    "horsegpt_entity_offspring": (ENTITIES, "acb63be15c9456dbbf3932cce04c9313"),
    "horsegpt_entity_horse_people": (ENTITIES, "c681dcfd7f0540849cc0abca3a4c3a02"),
    "horsegpt_entity_person": (ENTITIES, "24c8a24ec342ecdfcd54e1dd451f53cf"),
    "horsegpt_entity_person_horses": (ENTITIES, "d63205db9dc9c5090f2fd34f95583656"),
    "horsegpt_entity_claim_check": ("20261216k_entity_claim_check.sql", "e33793558a144d95f0db3a0714b85c87"),
    "horsegpt_entity_search": ("20261216k_entity_search_words.sql", "3a5f3dd29e4c4fb55eeaa666f978a794"),
    "ent_dupbase": (SAME, "afdbc9518a167622c4cbc8fc0b12732c"),
    "horsegpt_entity_maybe_same": (SAME, "d853baa461658ee72b5ffc27a25aadd6"),
    "horsegpt_entity_maybe_same_decide": (SAME, "f1ed04a858ca7333e13f5403184b2c0a"),
    "horsegpt_sire_progeny": (RESULTS, "d2116029f6bdef5212db0359b3f0f1ee"),
    "horsegpt_event_extra": ("20261216m_event_details.sql", "79c93d14a55fbce09e6e22a9733b11ac"),
    "refresh_summaries": ("20261216w_refresh_summaries_wpra_lockin.sql", "5c61dcf7a12ee8bc1bdae7b250b67f46"),
}
MONEY_VIEW = ("horsegpt_results_for", "horsegpt_event_results", "horsegpt_sire_progeny")
RESULT_COLS = (
    "source_view source_platform source_result_id native_run_id source_event_id source_class_id event_name event_date "
    "event_end_date city state country venue class_name discipline sub_discipline event_sub sanctioning sanction_kind "
    "standing_year rider_name rider_native_id rider_member_id rider_hometown rider_key horse_name horse_reg_no "
    "horse_native_id sire dam dam_sire owner breeder horse_key place time_sec:numeric time_raw payout:numeric "
    "payout_currency class_purse draw_order run_type source_url dup_reason"
)


def sql(text: str, **values: str) -> str:
    """Run SQL on the scratch database and return the plain output. Values go in as psql variables (:'name')."""
    cmd = [os.environ.get("PSQL_BIN", "psql"), os.environ["NAMES_DB_URL"], "-XAtq", "-v", "ON_ERROR_STOP=1"]
    cmd += [part for k, v in values.items() for part in ("-v", f"{k}={v}")]
    out = subprocess.run(cmd, input=text, capture_output=True, text=True, check=False)
    if out.returncode:
        raise RuntimeError(out.stderr.strip())
    return out.stdout.strip()


def call(fn: str, *args: object) -> list[dict]:
    """The rows one of the site's functions answers with."""
    return json.loads(
        sql(
            "select public.t_call(:'fn', array(select json_array_elements_text(:'args'::json)))",
            fn=fn,
            args=json.dumps(args),
        )
    )


def one(fn: str, *args: object) -> dict:
    """The only row a function answers with."""
    (row,) = call(fn, *args)
    return row


def seed() -> None:
    sql((HERE / "seed.sql").read_text())


def body(name: str, file: str) -> str:
    """The live text of one function, taken from the registry file it came from."""
    text = next(m.group(0) for m in FN.finditer((ROOT / "registry" / file).read_text()) if m.group(1) == name)
    if name in (
        "horsegpt_results_for",
        "horsegpt_event_results",
        "horsegpt_sire_progeny",
    ):  # two edits made on live after the first version
        text = text.replace("barrel_db.results r", "barrel_db.results_money r")
        text = text.replace(
            "r.status::text <> 'rejected'",
            "r.status::text <> 'rejected' and coalesce(r.row_type,'') not in ('standings','aggregate')",
        )
    return text


FINGERPRINTS = """select json_object_agg(p.proname, md5(pg_get_functiondef(p.oid))) from pg_proc p
where p.proname = any (:'names'::text[])
  and p.pronamespace in ('public'::regnamespace, 'horsegpt_read'::regnamespace)"""


def functions() -> dict[str, str]:
    """md5 of every function under test, so before and after an undo can be compared."""
    return json.loads(sql(FINGERPRINTS, names="{" + ",".join(LIVE) + "}"))


def build() -> None:
    """Start clean: roles, tables and the live functions."""
    sql(
        "drop schema if exists horsegpt_read, pipeline, barrel_db, prca_db, equine_db, raw, cron, extensions cascade;"
        "drop schema public cascade; create schema public;"
    )
    for role in ("anon", "authenticated", "service_role"):
        sql(f"do $$ begin create role {role}; exception when duplicate_object then null; end $$")
    cols = [c.partition(":") for c in RESULT_COLS.split()]
    sql(
        (HERE / "tables.sql").read_text(),
        cols=", ".join(f"{n} {t or 'text'}" for n, _, t in cols),
        names=", ".join(n for n, _, _ in cols),
    )
    sql("set check_function_bodies = off;\n" + "\n".join(body(n, f) for n, (f, _) in LIVE.items()))
    sql("set check_function_bodies = off;\n" + (HERE / "live_summaries.sql").read_text())


def apply(before: str = "") -> None:
    """Each change file in its own transaction, as the bundles run them, stopping at `before`."""
    for file in takewhile(lambda f: f.name != before, CHANGE):
        sql("begin;\n" + file.read_text() + "\ncommit;")
