#!/usr/bin/env python3
"""New eBarrelRacing, Better Barrel Races and Stockyard shows reach their page; a show we hold, or one that stands on
another site's page, waits. Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 more_sites_test.py"""

import json
import os
import re
import unittest

import pulled_results_test as pulled
from more_sites_rows import BBR_CLASS, HELD_SHOW, LOAD, RAW, ROWS, SGP_SHOW, named
from no_times_test import BODIES, text
from pulled_results_test import STATE, rows, waits
from scratch import call, one, sql
from show_sport_test import NIGHT

FILE = "20261225_records_33_more_sites.sql"
PLACES = "20261219_records_2_places.sql"
NEW = "we hold this {}, and this line is new or changed since"
TOTALS = (
    "select concat_ws(' ', runs, class_results, money) from records.name_runs where kind = 'rider' and name_key = :'k'"
)
TWIN = "this run stands on the page of another site"


def night(*loads):
    """What a site brings, each as (statement, its values), then the night's job; how many lines went in."""
    for load, values in loads:
        sql(load, **{k: json.dumps(v) if isinstance(v, list) else str(v) for k, v in values.items()})
    return json.loads(sql("select records.add_pulled()"))["added"]


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class MoreSitesTest(unittest.TestCase):
    def setUp(self):
        pulled.PulledResultsTest.setUp(self)
        sql(re.search(r"create table records.state_codes.*?end \$\$;", text(PLACES), re.S)[0])
        sql(RAW)
        sql(LOAD, **{name: json.dumps(lines) for name, lines in ROWS.items()})
        sql(
            "select horsegpt_read.refresh_summaries_live(); select records.read_classes();"
            "select horsegpt_read.names_events()"
        )
        self.before = [
            sql(BODIES),
            sql(STATE),
            sql("select count(*) from records.pull_lines where added_at is not null"),
        ]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_a_new_ebarrelracing_show(self):
        got = {r["rider_name"]: r for r in rows("ebr-11")}
        fast, no_time = got["Mock Speedy"], got["Mock Knocker"]
        self.assertEqual(
            [fast[k] for k in ("division", "place", "time_sec", "payout", "draw_order", "source_class_id", "run_type")],
            ["1D", "1", 15.094, 520, "58", "ebr-11-open", "placing"],
        )
        self.assertEqual((no_time["division"], no_time["place"], no_time["time_sec"]), ("NT", None, 916.209))
        page = one("horsegpt_event_get", "k", "barrel", "ebr-11")
        self.assertEqual((page["name"], page["start_date"]), ("Mock Holiday Results", "2026-12-02"))

    def test_a_show_without_a_date_still_goes_in(self):
        self.assertEqual([r["event_date"] for r in rows("ebr-12")], [None])

    def test_a_new_better_barrel_races_show(self):
        got = {r["rider_name"]: r for r in rows("bbr-70")}
        first = got["Mock Point"]
        self.assertEqual(
            [first[k] for k in ("division", "place", "points", "city", "state", "rider_member_id", "source_class_id")],
            ["1D", None, 20, "Mockray", "KY", "101", "bbr-70-701"],
        )
        self.assertEqual((got["Mock Slowly"]["division"], got["Mock Slowly"]["time_sec"]), (None, 99.999))

    def test_a_new_class_of_a_held_show(self):
        self.assertEqual([r["rider_name"] for r in rows("bbr-71")], ["Mock Holder", "Mock Addition"])

    def test_a_new_stockyard_show(self):
        got = {(r["class_name"], r["rider_name"]): r for r in rows("stockyard-mock-bash")}
        win, clock, dash, out = (
            got[k]
            for k in (("Open", "Mock Yarder"), ("Open", "Mock Tipper"), ("Open", "Mock Dash"), ("Open", "Mock Out"))
        )
        self.assertEqual((win["division"], win["place"], win["payout"], win["state"]), ("1D", "1", 157, "NC"))
        self.assertEqual((clock["division"], clock["place"], clock["time_sec"]), ("NT", None, 15.9))
        self.assertEqual((dash["division"], dash["time_raw"], dash["time_sec"]), ("NT", "NT", None))
        self.assertEqual((out["division"], out["time_raw"]), ("SCR", None))
        self.assertEqual(one("horsegpt_event_details", "k", "barrel", "stockyard-mock-bash")["venue"], "Mock Farm")

    def test_a_side_pot_is_no_second_run(self):
        counts = call("horsegpt_event_counts", "k", "barrel", "stockyard-mock-bash")
        barrels = next(r for r in counts if r["sport"] == "Barrel racing")
        self.assertEqual(barrels["class_results"] - barrels["runs"], 1)

    def test_what_waits_says_why(self):
        got = waits()
        self.assertEqual(
            {k: got.get(k) for k in ("Mock Corrected", "Mock Latecomer", "Mock Yardlate", "Mock Twin1", "Mock Pair1")},
            {
                "Mock Corrected": NEW.format("show"),
                "Mock Latecomer": NEW.format("class"),
                "Mock Yardlate": NEW.format("show"),
                "Mock Twin1": TWIN,
                "Mock Pair1": TWIN,
            },
        )
        for same in ("Mock Steady", "Mock Holder", "Mock Yardheld"):
            self.assertNotIn(same, got)

    def test_two_sites_with_one_new_show_put_it_in_once(self):
        self.assertEqual((len(rows("bbr-73")), len(rows("ebr-14"))), (6, 0))

    def test_a_few_shared_runs_are_two_shows(self):
        self.assertEqual(len(rows("ebr-15")), 6)

    def test_only_the_shared_runs_of_a_long_show_wait(self):
        """A short list of another site shares three runs with a long show: the rest of the long show goes in."""
        self.assertEqual(len(rows("bbr-75")), 9)
        self.assertEqual(
            {k for k, why in waits().items() if k.startswith("Mock Long")}, {f"Mock Long{n}" for n in (1, 2, 3)}
        )

    def test_a_run_that_waits_holds_back_nothing(self):
        """BBR 76 goes in; eBarrelRacing 16 shares five of its fifteen runs; Stockyard's ten are the other ten of 16."""
        self.assertEqual((len(rows("bbr-76")), len(rows("ebr-16")), len(rows("stockyard-mock-chain"))), (5, 10, 0))
        waiting = [k for k in waits() if k.startswith("Mock Chain")]
        shown = [
            r["rider_name"]
            for ref in ("bbr-76", "ebr-16")
            for r in rows(ref)
            if r["rider_name"].startswith("Mock Chain")
        ]
        self.assertEqual((len(set(shown)), set(waiting) - set(shown)), (15, set()))

    def test_lines_without_a_show_number_are_kept_apart(self):
        """Five WPRA lines of five rodeos, no numbers: no two of them are one show, so nothing waits."""
        self.assertEqual(len(rows("ebr-17")), 6)

    def test_an_undated_show_needs_most_of_the_list(self):
        self.assertEqual(len(rows("ebr-18")), 12)

    def test_an_undated_show_just_read_waits(self):
        self.assertEqual(
            (rows("ebr-19"), waits()["Mock Fresh"]), ([], "the show has no date and was read only days ago")
        )

    def test_a_futurity_next_to_an_open_race_is_its_own_show(self):
        self.assertEqual(len(rows("bbr-74")), 5)

    def test_a_second_night_adds_nothing(self):
        state = sql(STATE)
        self.assertEqual(json.loads(sql("select records.add_pulled()"))["added"], 0)
        self.assertEqual(sql(STATE), state)

    def test_an_older_site_goes_first_the_same_night(self):
        both = named("Both", 6)
        bbr = {"class": 771, "show": 77, "name": "Open 4D Results", "runs": [*both, *named("Bbronly", 2)]}
        self.assertEqual(night((SGP_SHOW, {"runs": both}), (BBR_CLASS, bbr)), 8)
        self.assertEqual((len(rows("sgp-77")), len(rows("bbr-77")), waits()["Mock Both1"]), (6, 2, TWIN))

    def test_an_older_site_that_comes_later_waits(self):
        both = named("Both", 6)
        bbr = {"class": 771, "show": 77, "name": "Open 4D Results", "runs": both}
        self.assertEqual(night((BBR_CLASS, bbr)), 6)
        self.assertEqual(night((SGP_SHOW, {"runs": [*both, *named("Sgponly", 2)]})), 2)
        self.assertEqual((len(rows("sgp-77")), waits()["Mock Both1"], night()), (2, TWIN, 0))

    def test_prize_money_of_a_shared_run_goes_in_once(self):
        """SGP pays 500 for runs BBR lists without pay: the money goes in, the runs do not count twice."""
        both = named("Both", 6)
        bbr = {"class": 771, "show": 77, "name": "Open 4D Results", "runs": [*both[:4], *((*b, 80) for b in both[4:])]}
        night((BBR_CLASS, bbr))
        paid = [(*both[0], 500), (*both[1], 300), *both[2:4], (*both[4], 80.4), (*both[5], 200)]
        self.assertEqual(night((SGP_SHOW, {"runs": paid})), 3)
        sql(NIGHT)
        got = [sql(TOTALS, k=f"mock both{n}") for n in range(1, 7)]
        self.assertEqual(got, ["1 2 500", "1 2 300", "1 1 0", "1 1 0", "1 1 80", "1 2 280"])
        self.assertEqual(night(), 0)

    def test_a_small_class_waits_every_night(self):
        """Two shared runs in the Open, two more that are a whole class: four of one show, on the second night too."""
        shared, own = named("Shared", 4), named("Own", 3)
        big = {"class": 781, "show": 78, "name": "Open 4D Results", "runs": [*shared[:2], *own]}
        small = {"class": 782, "show": 78, "name": "Youth Results", "runs": shared[2:]}
        self.assertEqual(night((HELD_SHOW, {"runs": shared}), (BBR_CLASS, big), (BBR_CLASS, small)), 3)
        self.assertEqual([night(), night()], [0, 0])
        self.assertEqual({waits()[f"Mock Shared{n}"] for n in range(1, 5)}, {TWIN})

    def test_a_small_class_of_a_show_held_whole_waits(self):
        """The Open was loaded before anybody compared, so its two shared runs are on both pages already."""
        shared = named("Shared", 4)
        sql(HELD_SHOW.replace("sb-78", "bbr-78").replace("SaddleBook", "BBR"), runs=json.dumps(shared[:2]))
        small = {"class": 782, "show": 78, "name": "Youth Results", "runs": shared[2:]}
        self.assertEqual(night((HELD_SHOW, {"runs": shared}), (BBR_CLASS, small)), 0)

    def test_an_undated_stockyard_show_just_read_waits(self):
        sql(
            "insert into raw.stockyard_shows_pull (slug, event_name, pulled_at) values ('mock-new', 'Mock New', now());"
            "insert into raw.stockyard_runs_pull (slug, row_no, class_name, rider_name, time_raw, pulled_at)"
            " values ('mock-new', 1, 'Open', 'Mock Justread', '16.1', now())"
        )
        self.assertEqual((night(), waits()["Mock Justread"]), (0, "the show has no date and was read only days ago"))

    def test_one_site_can_be_taken_back(self):
        sql("update records.pull_readers set is_on = false where source = 'stockyard'")
        self.assertGreater(int(sql("select records.take_back_pulled('{stockyard}')")), 0)
        self.assertEqual((rows("stockyard-mock-bash"), len(rows("bbr-73")), len(rows("sgp-51")) > 0), ([], 6, True))
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_person where name_norm = 'mock yarder'"), "0")

    def test_nobody_outside_calls_them(self):
        for role in ("anon", "authenticated"):
            for fn in ("take_back_pulled(text[])", "pulled_stockyard()", "hold_twins()"):
                self.assertEqual(sql(f"select has_function_privilege('{role}', 'records.{fn}', 'execute')"), "f")

    def undone(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual(
            [sql(BODIES), sql(STATE), sql("select count(*) from records.pull_lines where added_at is not null")],
            self.before,
        )

    def test_undo(self):
        self.undone()

    def test_undo_after_a_night(self):
        sql("select records.add_pulled(); select records.read_classes(); select horsegpt_read.names_events()")
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_person where name_norm = 'mock speedy'"), "1")
        self.undone()


if __name__ == "__main__":
    unittest.main(verbosity=2)
