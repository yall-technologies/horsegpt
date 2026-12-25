"""Turn an Equipe pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.equipe_meetings (one row per show), raw.equipe_starts (every start: class, rider, horse, rank, result,
round results as JSON) and raw.equipe_horses (breed, sire, dam, owner, born year, per show).
section_state is the site's own word for the start's class: "results", or "live" for one its office never closed.
raw.equipe_team_members says which starts make up a team. The site's own numbers name every row; one read before
its show was over takes the finished values. Usage: python load.py pull.jsonl > load.sql
"""

import datetime
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import settled
import sqllit

CREATE = """create table if not exists raw.equipe_meetings (
  meeting_id int primary key, name text, start_on date, end_on date, country text, discipline text,
  disciplines jsonb, statuses jsonb, organizer_id int, class_count int, start_count int, horse_count int,
  source_url text not null, pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.equipe_starts (
  start_id bigint primary key, meeting_id int not null, class_id int, class_no text, class_name text,
  discipline text, fence_height text, class_date date, class_section_id int, rider_id bigint, rider_name text,
  rider_first_name text, rider_last_name text, horse_id bigint, horse_name text, nation text, start_no text,
  rank int, placed boolean, result_preview text, results jsonb, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(), section_state text);
create table if not exists raw.equipe_horses (
  meeting_id int not null, horse_id bigint not null, name text, breed text, sire text, dam text, dam_sire text,
  color text, sex text, born_year int, owner text, category text, raw jsonb, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (meeting_id, horse_id));
create table if not exists raw.equipe_team_members (
  team_start_id bigint not null, start_id bigint not null, meeting_id int not null, team_name text,
  team_no int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (team_start_id, start_id));"""
BASE = "https://online.equipe.com/api/v1/"
BATCH = 500
# our column: the site's field
CLASS = {"class_id": "id", "class_no": "class_no", "class_name": "name", "discipline": "discipline",
         "fence_height": "fence_height", "class_date": "date"}
START = {"start_id": "id", "rider_id": "rider_id", "rider_name": "rider_name", "rider_first_name": "rider_first_name",
         "rider_last_name": "rider_last_name", "horse_id": "horse_id", "horse_name": "horse_name", "nation": "logo_id",
         "start_no": "start_no", "rank": "rank", "placed": "placed", "result_preview": "result_preview",
         "results": "results"}
HORSE = {"horse_id": "id", **{c: c for c in ("name", "breed", "sire", "dam", "dam_sire", "color", "sex", "born_year",
                                             "owner", "category")}}
MEETING = {"meeting_id": "id", "name": "name", "start_on": "start_on", "end_on": "end_on", "country": "venue_country",
           "discipline": "discipline", "disciplines": "disciplines", "statuses": "statuses",
           "organizer_id": "organizer_id"}


def pick(fields, item):
    return {ours: item.get(theirs) for ours, theirs in fields.items()}


def insert(table, key, rows, over_on, size=None, mark=None):
    """The SQL adding `rows` (dicts with the same names); a row held from before `over_on`, with less in its `size`
    column, or with nothing in its `mark` column, takes the new values."""
    fewer = f" or {table}.{size} < excluded.{size}" if size else ""
    unmarked = f" or {table}.{mark} is null" if mark else ""
    for i in range(0, len(rows), BATCH):
        cols = list(rows[0])
        values = ",\n".join("(" + ", ".join(sqllit.lit(row[c]) for c in cols) + ")" for row in rows[i:i + BATCH])
        fresh = ", ".join(f"{c} = excluded.{c}" for c in cols if c not in key)
        yield (f"insert into {table} ({', '.join(cols)}) values\n{values}\non conflict ({', '.join(key)}) do update "
               f"set {fresh} where {table}.pulled_at < {sqllit.lit(over_on.isoformat())}{fewer}{unmarked};")


def starts_and_teams(rec):
    """Every start of a meeting, riders inside a team start included, and which team each of those rode for."""
    classes = {section["id"]: cls for cls in rec["schedule"].get("meeting_classes") or []
               for section in cls.get("class_sections") or []}
    starts, members = {}, {}
    for section in rec["sections"]:
        about = {"meeting_id": rec["id"], "class_section_id": section["id"], "section_state": section["state"],
                 "source_url": f"{BASE}class_sections/{section['id']}", "pulled_at": rec["pulled_at"]}
        cls = pick(CLASS, classes.get(section["id"], {}))
        for start in section.get("starts") or []:
            starts[start["id"]] = pick(START, start) | cls | about
            for rider in start.get("starts") or []:
                starts[rider["id"]] = pick(START, rider) | cls | about
                members[start["id"], rider["id"]] = {
                    "team_start_id": start["id"], "start_id": rider["id"], "meeting_id": rec["id"],
                    "team_name": start.get("club_name") or start.get("rider_name"), "team_no": start.get("team_no"),
                    "source_url": about["source_url"], "pulled_at": rec["pulled_at"]}
    return list(starts.values()), list(members.values())


def statements(rec):
    at, over_on = rec["pulled_at"], datetime.date.fromisoformat(rec["meeting"]["end_on"]) + settled.WAIT
    starts, members = starts_and_teams(rec)
    horses = {h["id"]: pick(HORSE, h) | {"meeting_id": rec["id"], "raw": h, "pulled_at": at,
                                         "source_url": f"{BASE}meetings/{rec['id']}/horses"} for h in rec["horses"]}
    meeting = pick(MEETING, rec["meeting"]) | {
        "class_count": len(rec["schedule"].get("meeting_classes") or []), "start_count": len(starts),
        "horse_count": len(horses), "source_url": rec["source_url"], "pulled_at": at}
    yield from insert("raw.equipe_meetings", ["meeting_id"], [meeting], over_on, "start_count")
    yield from insert("raw.equipe_starts", ["start_id"], starts, over_on, mark="section_state")
    yield from insert("raw.equipe_team_members", ["team_start_id", "start_id"], members, over_on)
    yield from insert("raw.equipe_horses", ["meeting_id", "horse_id"], list(horses.values()), over_on)


def main(path):
    print(CREATE)
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            print(*statements(json.loads(line)), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
