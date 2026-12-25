#!/usr/bin/env python3
"""A show sheet read right takes the place of the lines that were off, the old lines stay set aside, and the undo works.
Made-up horses and people on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 show_sheets_test.py"""

import importlib.util
import json
import os
import sys
import unittest

from class_kinds_test import BEFORE
from class_kinds_test import FILE as KINDS
from no_times_test import BODIES, text
from scratch import ROOT, apply, build, call, seed, sql

FILE = "20261224_records_17_show_sheets.sql"
SHEETS = ROOT.parents[1] / "scripts/loads/show_sheets"
sys.path.insert(0, str(SHEETS))
import sheet_read  # noqa: E402

SPEC = importlib.util.spec_from_file_location("sheet_load", SHEETS / "load.py")
load = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(load)

LIKE_LIVE = """alter type equine_db.st rename to row_status;
alter table equine_db.horses alter id set not null, alter id add generated always as identity (start with 9000),
  add registry text,
  add reg_no text, add status equine_db.row_status not null default 'ok';
alter table equine_db.people alter id set not null, alter id add generated always as identity (start with 9000),
  add status equine_db.row_status not null default 'ok';
alter table equine_db.event_classes alter id set not null,
  alter id add generated always as identity (start with 9000), add event_id bigint,
  add entries int, add discipline_id text, add extra jsonb default '{}';
alter table equine_db.results add source_row_key text unique, add owner_id bigint, add breeder_id bigint,
  add trainer_id bigint, add owner_name_raw text;
create table if not exists pipeline.settings (key text primary key, value numeric not null, note text);
insert into equine_db.disciplines (id, name) values ('other', 'Other'), ('halter', 'Halter'), ('trail', 'Trail');"""
ONE, COPY, THIN = "https://sheet.test/1.pdf", "https://sheet.test/1b.pdf", "https://sheet.test/2.pdf"
PRINTED = """
Place   Horse                                        Rider                                   Owner
001 Mock Halter                                                            No Entries: 4
  1     MOCK SPARK                      Q-79485      ANN MOCK                                BEA MOCK
  2     MOCK DOT                        A1-9904      CAT MOCK                                CAT MOCK
002 Mock Trail                                                             No Entries: 1
  1     M OCK SPARK                     Q-79485      BEA MOCK                                BEA MOCK
  2     MOCK SPARK                      Q-79485      CAT MOCK                                BEA MOCK
  3     WHOLLY OTHER                    Q-79485      CAT MOCK                                BEA MOCK
"""
# event, address, horse, rider, owner as they stood: one column off
HELD = """insert into equine_db.events (id, name) values (701, 'mock_file_1'), (702, 'mock_file_1b'),
  (703, 'mock_file_2'), (704, 'Another Show');
insert into equine_db.horses (id, name, name_norm) overriding system value values (801, 'Q-79485', 'q 79485'),
  (802, 'A1-9904', 'a1 9904'), (803, 'Mock Elsewhere', 'mock elsewhere');
insert into equine_db.people (id, display_name, name_norm) overriding system value
  values (811, 'MOCK SPARK', 'mock spark'),
  (812, 'MOCK DOT', 'mock dot'), (813, 'ANN MOCK', 'ann mock'), (814, 'Dee Mock', 'dee mock');
insert into equine_db.results (source_row_key, event_id, horse_id, rider_id, owner_id, horse_name_raw, rider_name_raw,
  source_id, source_url, extra, place) values
  ('a1', 701, 801, 811, 813, 'Q-79485', 'MOCK SPARK', 480, 'https://sheet.test/1.pdf', '{"class": "results"}', 1),
  ('a2', 701, 802, 812, null, 'A1-9904', 'MOCK DOT', 480, 'https://sheet.test/1.pdf', '{"class": "results"}', 2),
  ('a3', 702, 801, 811, 813, 'Q-79485', 'MOCK SPARK', 480, 'https://sheet.test/1b.pdf', '{"class": "results"}', 1),
  ('b1', 703, 803, 814, null, 'x', 'y', 480, 'https://sheet.test/2.pdf', '{}', 1),
  ('b2', 703, 803, 814, null, 'x', 'y', 480, 'https://sheet.test/2.pdf', '{}', 2),
  ('c1', 704, 802, 812, null, 'A1-9904', 'MOCK DOT', 1, 'https://else.test', '{}', 2);"""
LED = "select h.reg_no from equine_db.horses o join equine_db.horses h on h.id = o.merged_into where o.id = 801"
STATE = """select concat((select json_agg(to_jsonb(r) - 'row_uuid' order by id) from equine_db.results r),
  (select json_agg(h order by id) from equine_db.horses h), (select json_agg(p order by id) from equine_db.people p),
  (select json_agg(e order by id) from equine_db.events e),
  (select json_agg(c order by id) from equine_db.event_classes c))"""


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ShowSheetsTest(unittest.TestCase):
    def setUp(self):
        sql("drop schema if exists records cascade")
        build()
        seed()
        sql(LIKE_LIVE)
        apply()
        for file in [*BEFORE, KINDS]:
            sql(f"begin;\n{text(file)}\ncommit;")
        sql(HELD)
        self.state = [sql(STATE), sql(BODIES)]
        sql(f"begin;\n{text(FILE)}\ncommit;")
        cols = ["source_url", "platform", *load.SHEET]
        sheets = [
            load.sheet({"file": u, "name": "Mock Nationals", "year": 2020, "same_as": same}, "MOCK SOCIETY", "")
            for u, same in ((ONE, None), (COPY, ONE), (THIN, None))
        ]
        rows, unread = sheet_read.read(PRINTED)
        self.assertEqual(unread, [])
        line = ["source_url", "line", "part", *load.LINE]
        sql("\n".join(load.insert("raw.show_sheets", cols, sheets)))
        sql("\n".join(load.insert("raw.show_sheet_lines", line, load.lines(rows, ONE))))
        sql("\n".join(load.insert("raw.show_sheet_lines", line, load.lines(rows[:1], THIN))))
        self.done = json.loads(sql("select json_object_agg(sheet, swapped) from records.apply_show_sheets()"))

    def test_the_event_shows_the_right_columns(self):
        rows = call("horsegpt_event_results", "k", "equine", "701")
        said = [(r["class_name"], r["place_n"], r["horse"], r["rider"]) for r in rows]
        self.assertEqual(
            said,
            [
                ("Mock Halter", 1, "MOCK SPARK", "ANN MOCK"),
                ("Mock Halter", 2, "MOCK DOT", "CAT MOCK"),
                ("Mock Trail", 1, "MOCK SPARK", "BEA MOCK"),
                ("Mock Trail", 2, "MOCK SPARK", "CAT MOCK"),
                ("Mock Trail", 3, "WHOLLY OTHER", "CAT MOCK"),
            ],
        )
        self.assertEqual(len({r["horse_ref"] for r in rows}), 3)
        (event,) = call("horsegpt_event_get", "k", "equine", "701")
        self.assertEqual((event["name"], event["results"]), ("Mock Nationals", 5))
        classes = sql("select json_agg(array[discipline_id, entries::text] order by id) from equine_db.event_classes")
        self.assertEqual(json.loads(classes)[-2:], [["halter", "4"], ["trail", "1"]])

    def test_a_copy_shows_nothing_and_a_thin_reading_changes_nothing(self):
        self.assertEqual(self.done, {ONE: True, COPY: True, THIN: False})
        self.assertEqual(call("horsegpt_event_results", "k", "equine", "702"), [])
        self.assertEqual(len(call("horsegpt_event_results", "k", "equine", "703")), 2)

    def test_a_number_leads_to_its_horse(self):
        found = {(h["kind"], h["name"]) for h in call("horsegpt_results_find", "k", "mock spark")}
        self.assertEqual(found, {("horse", "MOCK SPARK")})
        led = sql(
            "select h.reg_no from equine_db.horses o join equine_db.horses h on h.id = o.merged_into where o.id = 801"
        )
        self.assertEqual(led, "Q-79485")

    def test_what_another_show_uses_stays(self):
        kept = sql(
            "select json_agg(status) from (select status from equine_db.horses where id in (802, 803) union all "
            "select status from equine_db.people where id in (812, 813, 814)) s"
        )
        self.assertEqual(json.loads(kept), ["ok"] * 5)

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(STATE), sql(BODIES)], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
