"""Build a scratch copy of the parts of yalls-backend that the name cleanup touches, with made-up people and horses.

The functions come from web/supabase/registry and are checked byte for byte against the live ones (md5 read Dec 23 2026),
so a test that passes here ran against the same text the change file will meet."""

import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3] / "web/supabase"
CHANGE = sorted((ROOT / "yalls-backend").glob("20261223_names_*.sql"))
UNDO = ROOT / "yalls-backend/UNDO_20261223_names.sql"
RESULTS = "20261216_horsegpt_results_read.sql"
ENTITIES = "20261216h_horsegpt_entities.sql"
SAME = "20261216l_entity_maybe_same.sql"
FN = re.compile(r"create\s+(?:or\s+replace\s+)?function\s+(?:public|horsegpt_read)\.(\w+)\s*\(.*?\bas\s+(\$\w*\$).*?\2[^;]*;", re.S | re.I)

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
    "horsegpt_entity_horse_people": (ENTITIES, "c681dcfd7f0540849cc0abca3a4c3a02"),
    "horsegpt_entity_person": (ENTITIES, "24c8a24ec342ecdfcd54e1dd451f53cf"),
    "horsegpt_entity_person_horses": (ENTITIES, "d63205db9dc9c5090f2fd34f95583656"),
    "horsegpt_entity_search": ("20261216k_entity_search_words.sql", "3a5f3dd29e4c4fb55eeaa666f978a794"),
    "ent_dupbase": (SAME, "afdbc9518a167622c4cbc8fc0b12732c"),
    "horsegpt_entity_maybe_same": (SAME, "d853baa461658ee72b5ffc27a25aadd6"),
    "horsegpt_entity_maybe_same_decide": (SAME, "f1ed04a858ca7333e13f5403184b2c0a"),
    "refresh_summaries": ("20261216w_refresh_summaries_wpra_lockin.sql", "5c61dcf7a12ee8bc1bdae7b250b67f46"),
}
RESULT_COLS = (
    "source_view source_platform source_result_id native_run_id source_event_id source_class_id event_name event_date "
    "event_end_date city state country venue class_name discipline sub_discipline event_sub sanctioning sanction_kind "
    "standing_year rider_name rider_native_id rider_member_id rider_hometown rider_key horse_name horse_reg_no "
    "horse_native_id sire dam dam_sire owner breeder horse_key place time_sec:numeric time_raw payout:numeric "
    "payout_currency class_purse draw_order run_type source_url dup_reason"
)
TABLES = """
create schema horsegpt_read; create schema pipeline; create schema barrel_db; create schema prca_db; create schema equine_db;
create schema raw; create schema cron; create schema extensions;
create extension pg_trgm; create extension pgcrypto schema extensions;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (a, b, c)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create function cron.unschedule(a text) returns boolean language sql as $$ delete from cron.job where jobname = a returning true $$;
create table pipeline.settings (key text primary key, value numeric not null, note text, row_uuid uuid default gen_random_uuid());
create table horsegpt_read.access (key_hash text, can_admin boolean);
insert into horsegpt_read.access values (encode(extensions.digest('k', 'sha256'), 'hex'), false),
  (encode(extensions.digest('admin', 'sha256'), 'hex'), true);
create table barrel_db.results ({cols}, points numeric, pulled_at timestamptz, row_uuid uuid default gen_random_uuid());
create view barrel_db.results_money as select {names} from barrel_db.results where dup_reason is null;
create table barrel_db.horses (horse_key text, horse_name text, sire text, dam text, results bigint, usd_won numeric, breed text, dob text);
create table barrel_db.riders (rider_key text, rider_name text, hometown text, results bigint, usd_won numeric);
create table prca_db.rodeos (rodeo_id text, season int, name text, city text, state text, start_date date, end_date date);
create table prca_db.event_codes (code text, event text, timed boolean);
create table prca_db.history_results (season int, rodeo_id text, event_code text, go_round text, place text, contestant_id text,
  contestant_name text, mark numeric, money numeric);
create table prca_db.runs (season int, event_code text, rodeo_id text, go_round text, contestant_id text, contestant_name text,
  mark numeric, place text, payoff_grid numeric, ride_timestamp text);
create table prca_db.api_contestants (contestant_id text, contestant_name text, hometown text);
create type equine_db.st as enum ('ok', 'rejected');
create table equine_db.events (id bigint, name text, start_date date, end_date date, city text, state text, venue text, year int,
  discipline_ids text[], total_paid numeric, source_url text, status equine_db.st default 'ok');
create table equine_db.horses (id bigint, name text, name_norm text, breed text, foal_year int, sire_name text, merged_into bigint);
create table equine_db.people (id bigint, display_name text, name_norm text, state text, country text, merged_into bigint);
create table equine_db.results (id bigserial, horse_id bigint, rider_id bigint, event_id bigint, event_class_id bigint, discipline_id text,
  source_id bigint, extra jsonb, place_raw text, place int, time_sec numeric, score numeric, payout numeric, horse_name_raw text,
  rider_name_raw text, sire_name_raw text, source_url text, status equine_db.st default 'ok', row_type text);
create table equine_db.event_classes (id bigint, class_name_raw text);
create table equine_db.disciplines (id text, name text);
create table equine_db.sources (id bigint, name text);
create table raw.wpra_results (wpra_rodeo_id text, rodeo_label text, start_date text, class_name text);
create table raw.events (event_id text, platform text, name text, venue text, city text, state text, start_date text, producer_name text,
  scraped_at text);
create table horsegpt_read.barrel_events (event_ref text, name text, start_date date, city text, state text, platform text, results bigint,
  money numeric, source_url text);
create table horsegpt_read.ent_person (slug text primary key, name text, name_norm text, roles text[], city text, state text, results int,
  money numeric, horses int, sources jsonb);
create table horsegpt_read.ent_horse (slug text primary key, name text, name_norm text, sex text, breed text, foal_year int, color text,
  sire_slug text, dam_slug text, sire_name text, dam_name text, dam_sire_name text, sire_source text, breeder_slug text, results int,
  money numeric, sales int, offspring int default 0, is_sire boolean default false, is_dam boolean default false,
  sources jsonb default '{{}}', first_year int, last_year int);
create table horsegpt_read.ent_horse_person (horse_slug text, person_slug text, role text, n int, first_date date, last_date date);
create table horsegpt_read.ent_nick (nick text primary key, formal text not null);
insert into horsegpt_read.ent_nick values ('bob', 'robert'), ('sam', 'samuel');
create table horsegpt_read.ent_maybe_same (kind text not null, slug_a text not null, slug_b text not null, reason text not null,
  score numeric(3,2) not null, status text not null default 'open', decided_by text, decided_at timestamptz, note text,
  created_at timestamptz not null default now(), primary key (kind, slug_a, slug_b));
"""


def sql(text: str, stop: bool = True) -> str:
    """Run SQL on the scratch database and return the plain output."""
    cmd = [os.environ.get("PSQL_BIN", "psql"), os.environ["NAMES_DB_URL"], "-XAtq", "-v", f"ON_ERROR_STOP={int(stop)}"]
    out = subprocess.run(cmd, input=text, capture_output=True, text=True, check=False)
    if out.returncode:
        raise RuntimeError(out.stderr.strip())
    return out.stdout.strip()


def body(name: str, file: str) -> str:
    """The live text of one function, taken from the registry file it came from."""
    text = next(m.group(0) for m in FN.finditer((ROOT / "registry" / file).read_text()) if m.group(1) == name)
    if name in ("horsegpt_results_for", "horsegpt_event_results"):  # two edits made on live after the first version
        text = text.replace("barrel_db.results r", "barrel_db.results_money r")
        text = text.replace("r.status::text <> 'rejected'", "r.status::text <> 'rejected' and coalesce(r.row_type,'')"
                            " not in ('standings','aggregate')")
    return text


def functions() -> dict[str, str]:
    """md5 of every function under test, so before and after an undo can be compared."""
    rows = sql(
        "select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p where p.proname in ("
        + ",".join(f"'{n}'" for n in LIVE) + ") and p.pronamespace in ('public'::regnamespace, 'horsegpt_read'::regnamespace)"
    )
    return dict(line.split("|") for line in rows.splitlines())


def build() -> None:
    """Start clean: roles, tables and the live functions."""
    sql("drop schema if exists horsegpt_read, pipeline, barrel_db, prca_db, equine_db, raw, cron, extensions cascade;"
        "drop schema public cascade; create schema public;")
    for role in ("anon", "authenticated", "service_role"):
        sql(f"do $$ begin create role {role}; exception when duplicate_object then null; end $$")
    cols = [c.partition(":") for c in RESULT_COLS.split()]
    sql(TABLES.format(cols=", ".join(f"{n} {t or 'text'}" for n, _, t in cols), names=", ".join(n for n, _, _ in cols)))
    sql("set check_function_bodies = off;\n" + "\n".join(body(n, f) for n, (f, _) in LIVE.items()))


def apply() -> None:
    """Each change file in its own transaction, as the bundle runs them."""
    for file in CHANGE:
        sql("begin;\n" + file.read_text() + "\ncommit;")
