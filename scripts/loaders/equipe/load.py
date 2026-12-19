"""Turn an Equipe pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.equipe_meetings (one row per show), raw.equipe_starts (every start: class, rider, horse, rank, result,
round results as JSON) and raw.equipe_horses (breed, sire, dam, owner, born year, per show).
Usage: python load.py pull.jsonl > load.sql. Re-runs skip loaded rows.
"""

import json
import sys

CREATE = """create table if not exists raw.equipe_meetings (
  meeting_id int primary key, name text, start_on date, end_on date, country text, discipline text,
  disciplines jsonb, statuses jsonb, organizer_id int, class_count int, start_count int, horse_count int,
  source_url text not null, pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.equipe_starts (
  start_id bigint primary key, meeting_id int not null, class_id int, class_no text, class_name text,
  discipline text, fence_height text, class_date date, class_section_id int, rider_id bigint, rider_name text,
  rider_first_name text, rider_last_name text, horse_id bigint, horse_name text, nation text, start_no text,
  rank int, placed boolean, result_preview text, results jsonb, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid());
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


def lit(v):
    if v is None or v == "":
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, (dict, list)):
        v = json.dumps(v)
    return "'" + str(v).replace("'", "''") + "'"


def batches(table, cols, rows):
    for i in range(0, len(rows), 500):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i : i + 500])
        print(f"insert into {table} ({cols}) values\n{values}\non conflict do nothing;")


def main(path):
    meetings, starts, horses, members = [], [], [], []
    for line in open(path, encoding="utf-8"):
        rec = json.loads(line)
        m, at, mid = rec["meeting"], rec["pulled_at"], rec["id"]
        classes = {
            s["id"]: c for c in rec["schedule"].get("meeting_classes") or [] for s in c.get("class_sections") or []
        }
        n = 0
        for sec in rec["sections"]:
            cls = classes.get(sec["id"], {})
            for s in [x for t in sec.get("starts") or [] for x in [t, *(t.get("starts") or [])]]:
                n += 1
                if s.get("parent_id"):  # a rider inside a team start
                    team = next(t for t in sec["starts"] if t["id"] == s["parent_id"])
                    members.append(
                        [
                            team["id"],
                            s["id"],
                            mid,
                            team.get("club_name") or team.get("rider_name"),
                            team.get("team_no"),
                            f"{BASE}class_sections/{sec['id']}",
                            at,
                        ]
                    )
                starts.append(
                    [
                        s["id"],
                        mid,
                        cls.get("id"),
                        cls.get("class_no"),
                        cls.get("name"),
                        cls.get("discipline"),
                        cls.get("fence_height"),
                        cls.get("date"),
                        sec["id"],
                        s.get("rider_id"),
                        s.get("rider_name"),
                        s.get("rider_first_name"),
                        s.get("rider_last_name"),
                        s.get("horse_id"),
                        s.get("horse_name"),
                        s.get("logo_id"),
                        s.get("start_no"),
                        s.get("rank"),
                        s.get("placed"),
                        s.get("result_preview"),
                        s.get("results"),
                        f"{BASE}class_sections/{sec['id']}",
                        at,
                    ]
                )
        for h in rec["horses"]:
            horses.append(
                [
                    mid,
                    h["id"],
                    h.get("name"),
                    h.get("breed"),
                    h.get("sire"),
                    h.get("dam"),
                    h.get("dam_sire"),
                    h.get("color"),
                    h.get("sex"),
                    h.get("born_year"),
                    h.get("owner"),
                    h.get("category"),
                    h,
                    f"{BASE}meetings/{mid}/horses",
                    at,
                ]
            )
        meetings.append(
            [
                mid,
                m.get("name"),
                m.get("start_on"),
                m.get("end_on"),
                m.get("venue_country"),
                m.get("discipline"),
                m.get("disciplines"),
                m.get("statuses"),
                m.get("organizer_id"),
                len(rec["schedule"].get("meeting_classes") or []),
                n,
                len(rec["horses"]),
                rec["source_url"],
                at,
            ]
        )
    print(CREATE)
    batches(
        "raw.equipe_meetings",
        "meeting_id, name, start_on, end_on, country, discipline, disciplines, statuses, "
        "organizer_id, class_count, start_count, horse_count, source_url, pulled_at",
        meetings,
    )
    batches(
        "raw.equipe_starts",
        "start_id, meeting_id, class_id, class_no, class_name, discipline, fence_height, "
        "class_date, class_section_id, rider_id, rider_name, rider_first_name, rider_last_name, horse_id, "
        "horse_name, nation, start_no, rank, placed, result_preview, results, source_url, pulled_at",
        starts,
    )
    batches(
        "raw.equipe_team_members",
        "team_start_id, start_id, meeting_id, team_name, team_no, source_url, pulled_at",
        members,
    )
    batches(
        "raw.equipe_horses",
        "meeting_id, horse_id, name, breed, sire, dam, dam_sire, color, sex, born_year, owner, "
        "category, raw, source_url, pulled_at",
        horses,
    )


if __name__ == "__main__":
    main(sys.argv[1])
