#!/usr/bin/env python3
"""Pulled lines we don't hold become results on their show's page; doubtful ones wait with the reason, and the undo
takes back only what was added. Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 pulled_results_test.py"""

import json
import os
import unittest

import show_facts_test as facts
from new_pages_test import helpers
from new_runs_test import LISTS
from no_times_test import BODIES, text
from pulled_rows import APRA, APRA_FILES, APRA_ROWS, BEP_ROWS, LOAD, RAW, SGP, SGP_ROWS, SGP_SHOWS, WPRA, WPRA_ROWS
from scratch import call, one, sql

FILE = "20261225_records_27_pulled_results.sql"
PAGES = "20261225_records_21_pages.sql"
STATE = """select md5(string_agg(t, '' order by t)) from (select to_jsonb(r)::text t from barrel_db.results r
  union all select to_jsonb(p)::text from barrel_db.riders p union all select to_jsonb(h)::text from barrel_db.horses h
  union all select to_jsonb(e)::text from horsegpt_read.barrel_events e
  union all select concat(e.event_ref, e.name, e.results) from horsegpt_read.ent_event e
  union all select concat(p.slug, p.name, p.results, p.money, p.sources) from horsegpt_read.ent_person p
  union all select concat(h.slug, h.name, h.results, h.money, h.sources) from horsegpt_read.ent_horse h
  union all select to_jsonb(l)::text from horsegpt_read.ent_horse_person l
  union all select concat(c.kind, c.slug, c.results, c.made) from records.page_changes c
  union all select concat(c.kind, c.name_key, c.slug) from records.page_names c
  union all select concat(j.jobname, j.schedule) from cron.job j
  union all select to_jsonb(n)::text from records.name_runs n) x"""
WAITING = """select json_object_agg(run ->> 'rider_name', why) from records.pull_lines
where added_at is null and run ->> 'rider_name' is not null"""


def rows(ref):
    return json.loads(
        sql(
            "select coalesce(json_agg(r order by class_name, place), '[]') from barrel_db.results r "
            "where source_event_id = :'ref'",
            ref=ref,
        )
    )


def waits():
    return json.loads(sql(WAITING))


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class PulledResultsTest(unittest.TestCase):
    def setUp(self):
        facts.ShowFactsTest.setUp(self)
        sql(LISTS)
        if sql("select to_regprocedure('records.recount_names()') is null") == "t":
            sql(
                "create table records.name_counts (kind text, name_key text, old jsonb,"
                "counted_at timestamptz not null default now(), primary key (kind, name_key))"
            )
        sql(helpers())
        sql(f"begin;\n{text(PAGES)}\ncommit;")
        sql(RAW)
        sql(
            LOAD,
            wpra=WPRA,
            sgp=SGP,
            apra=APRA,
            wrows=json.dumps(WPRA_ROWS),
            shows=json.dumps(SGP_SHOWS),
            srows=json.dumps(SGP_ROWS),
            files=json.dumps(APRA_FILES),
            arows=json.dumps(APRA_ROWS),
            brows=json.dumps(BEP_ROWS),
        )
        sql(
            "select horsegpt_read.refresh_summaries_live(); select records.read_classes();"
            "select horsegpt_read.names_events()"
        )
        self.before = [sql(BODIES), sql(STATE)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_a_new_rodeo_gets_its_page(self):
        got = rows("wpra-prorodeo-900")
        self.assertEqual(
            [(r["class_name"][:23], r["rider_name"], r["place"], r["time_sec"], r["payout"]) for r in got],
            [
                ("Futurity (Futurity) - 1", "Mock Colty", "1", 16.0, 0),
                ("Mockton, NV Guaranteed ", "Mock Champ", None, None, 10000),
                ("NFR (Barrels) - Round 1", "Mock Champ", "1", 13.5, 900),
                ("NFR (Barrels) - Round 1", "Mock Moved", "6", 13.9, 0),
                ("NFR (Barrels) - Round 2", "Mock Champ", "2", 13.7, 800),
            ],
        )
        self.assertEqual(
            {(r["event_date"], r["event_end_date"], r["city"], r["state"]) for r in got},
            {("2026-12-03", "2026-12-12", "Mockton", "NV")},
        )
        page = one("horsegpt_event_get", "k", "barrel", "wpra-prorodeo-900")
        self.assertEqual((page["name"], page["start_date"]), ("Mockton, NV Rodeo", "2026-12-03"))

    def test_a_futurity_line_names_its_horse(self):
        got = [(r["rider_name"], r["horse_key"]) for r in rows("wpra-prorodeo-900") if r["horse_name"]]
        self.assertEqual(got, [("Mock Colty", "mock filly")])
        self.assertNotIn("Mock Colty", waits())

    def test_prize_money_is_pay_and_not_a_run(self):
        counts = {
            r["sport"]: (r["runs"], r["class_results"])
            for r in call("horsegpt_event_counts", "k", "barrel", "wpra-prorodeo-900")
        }
        self.assertEqual(counts, {"Barrel racing": (4, 5)})
        champ = "select concat_ws(' ', runs, class_results, money::int) from records.name_runs where name_key = '{}'"
        self.assertEqual(sql(champ.format("mock champ")), "2 3 11700")

    def test_a_new_class_stands_on_the_page_of_its_show(self):
        self.assertEqual([r["rider_name"] for r in rows("7001")], ["MOCK HELD", "MOCK YOUNG"])
        self.assertEqual(rows("sgp-50"), [])

    def test_a_new_show_under_the_master_columns(self):
        got = {r["rider_name"]: r for r in rows("sgp-51")}
        fast, slow, draw = (got[f"MOCK {n}"] for n in ("FAST", "SLOW", "WAIT"))
        self.assertEqual(
            [fast[k] for k in ("horse_reg_no", "time_sec", "payout", "place", "run_type", "horse_key")],
            ["7654321", 15.5, 100, "1", "placing", "mock rocket"],
        )
        self.assertEqual((slow["time_sec"], slow["horse_reg_no"], slow["run_type"]), (1000, None, "run"))
        self.assertEqual((draw["place"], draw["run_type"]), (None, "draw"))
        page = one("horsegpt_event_details", "k", "barrel", "sgp-51")
        self.assertEqual((page["venue"], page["end_date"]), ("New Pen", "2026-06-07"))

    def test_the_newest_report_of_an_australian_rodeo(self):
        got = rows("apra_mock-downs-rodeo-nsw-2026")
        self.assertEqual(
            [(r["rider_name"], r["payout"], r["place"], r["payout_currency"]) for r in got],
            [("Mock Sheila", 110, "1", "AUD"), ("Mock Junior", 0, None, "AUD")],
        )
        self.assertEqual(
            (got[0]["event_date"], got[0]["event_end_date"], got[0]["state"]), ("2026-11-28", "2026-11-29", "NSW")
        )
        self.assertEqual(rows("apra_mock-flat-rodeo-vic-2026")[0]["event_date"], "2026-01-24")

    def test_one_shared_time_does_not_hold_back_a_rodeo(self):
        self.assertEqual(len(rows("apra_mock-hill-rodeo-qld-2026")), 3)

    def test_poles_and_practice_are_no_barrel_runs(self):
        list_says = (
            "select concat_ws(' ', results, coalesce(usd_won, 0)::int) from barrel_db.riders where rider_key = '{}'"
        )
        self.assertEqual([sql(list_says.format(k)) for k in ("mock poler", "mock tryer")], ["0 0", "0 0"])

    def test_a_later_correction_waits(self):
        sql(
            "update raw.sgp_runs_pull set time_raw = '15.250' where rider_name = 'MOCK FAST';"
            "update raw.barrelentrypro_runs set final_time = 16.5 where entry_id = 'e1';"
            "insert into raw.wpra_results_pull select 'later', rodeo_id, rodeo, rodeo_type, go_name, place, rider_name,"
            " time_or_score, 950, source_url, '2026-12-22' from raw.wpra_results_pull where time_or_score = '13.500';"
            "select records.add_pulled()"
        )
        got = waits()
        self.assertEqual(
            [got.get(n) for n in ("MOCK FAST", "Mock Paper", "Mock Champ")],
            [
                "we hold this class, and this line is new or changed since",
                "we hold this show, and this line is new or changed since",
                "we hold this rodeo, and WPRA has changed this line since",
            ],
        )
        self.assertEqual({r["time_sec"] for r in rows("sgp-51") if r["rider_name"] == "MOCK FAST"}, {15.5})

    def test_barrelentrypro(self):
        got = rows("bep-b1")
        self.assertEqual(
            {(r["event_name"], r["horse_name"], r["time_sec"], r["run_type"]) for r in got},
            {("$500 added Mock", None, 16.25, "run"), ("$500 added Mock", "Mock Real", None, "draw")},
        )

    def test_what_waits_says_why(self):
        got = waits()
        self.assertEqual(got.pop("Mock Sheila"), "a newer report of this rodeo is out")
        self.assertEqual(
            got,
            {
                "Mock Moved": "an older print of the same line",
                "Mock Twotimes": "WPRA printed two times for this run",
                "Mock Words": "the time can not be read",
                "Mock Fixed": "we hold this rodeo, and WPRA has changed this line since",
                "Mock Paid": "we hold this rodeo, and WPRA has changed this line since",
                "MOCK LATE": "we hold this class, and this line is new or changed since",
                "Mock Early": "the show is not over long enough",
                "MOCK RUSH": "read before the show was over",
                "Mock Again": "we hold this rodeo from another report",
                "Mock Nowhere": "the site does not say the show is over",
            },
        )
        self.assertEqual(sql("select why from records.pull_lines where run ->> 'rider_name' is null"), "no rider")

    def test_a_second_night_adds_nothing(self):
        state = sql(STATE)
        self.assertEqual(json.loads(sql("select records.add_pulled()"))["added"], 0)
        self.assertEqual(sql(STATE), state)

    def test_a_name_counts_its_new_runs(self):
        self.assertEqual(
            sql("select concat(rider_name, results, usd_won) from barrel_db.riders where rider_key = 'mock fast'"),
            "MOCK FAST1100",
        )

    def test_nobody_outside_reads_the_lines(self):
        for table in ("pull_lines", "pull_shows", "pull_readers"):
            for role in ("anon", "authenticated"):
                self.assertEqual(sql(f"select has_table_privilege('{role}', 'records.{table}', 'select')"), "f")

    def test_it_runs_before_the_classes(self):
        self.assertEqual(sql("select schedule from cron.job where jobname = 'horsegpt-new-results'"), "0 9 * * *")

    def test_undo_after_a_night(self):
        """The night makes pages for the new names; the undo takes those back too."""
        made = "select count(*) from horsegpt_read.ent_person where name_norm in ('mock fast', 'mock sheila')"
        sql("select records.add_pulled(); select records.read_classes(); select horsegpt_read.names_events()")
        self.assertEqual(sql(made), "2")
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual(sql(made), "0")
        self.assertEqual([sql(BODIES), sql(STATE)], self.before)

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(STATE)], self.before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
