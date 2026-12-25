#!/usr/bin/env python3
"""A show's page takes its name, dates, arena, address and producer from every list we hold, and an event number
belongs to one site. Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 show_facts_test.py"""

import json
import os
import unittest

import event_counts_test as counts
from no_times_test import BODIES, text
from scratch import call, one, sql

NUMBERS = "20261225_records_23_show_numbers.sql"
FACTS = "20261225_records_24_show_facts.sql"
COLS = (
    "event_id name venue city state start_date end_date platform source_url producer_name venue_address scraped_at"
).split()
LISTS = ("sgp_brasil_events", "split_timing_events", "bpitaly_events", "au_events", "arena_saddl_events")
TABLES = (
    "".join(f"create table raw.{t} ({', '.join(c + ' text' for c in COLS)});" for t in LISTS)
    + """
create table barrel_db.event_details (source_event_id text, source text, event_name text, producer text,
  producer_website text, venue text, city text, state text, start_date text, end_date text,
  entry_fee text, added_money text, source_url text);
create table barrel_db.event_addresses (source_event_id text, venue text, street_address text, city text,
  state text, producer text);
create table barrel_db.ebr_combined_typed (event_date_raw text, arena text, rider text, time_sec numeric,
  producer_code text);
insert into raw.sgp_brasil_events (event_id, platform, name, venue, city, state, start_date, end_date)
  values ('sgpbr-1', 'SGP Brasil', 'Prova Mock', 'Haras Mock', 'Mockville', 'SP', '2024-06-01', '2024-06-02');
insert into raw.bpitaly_events (event_id, platform, name, venue, city, producer_name, start_date)
  values ('7', 'bpitaly', 'Coppa Mock', 'Mockara', 'Mockara', 'Mock Italia', '2017-05-19');
insert into raw.events (event_id, platform, name, producer_name, venue, start_date, scraped_at)
  values ('7', 'SGP', 'Mock Futurity', 'Mock Futurities LLC', 'Mock Expo', '2024-03-01', '2024-01-01');
insert into raw.au_events (event_id, platform, name, producer_name, venue, venue_address)
  values ('apra_mock', 'APRA', 'Mock Rodeo', 'Mock Rodeo Association', 'Mock Complex - 1 Sample Rd, Mockton',
    '1 Sample Rd');
insert into barrel_db.event_details (source_event_id, source, event_name, producer, start_date, entry_fee, added_money)
  values ('sb-5', 'SaddleBook', 'Mock Bash', 'Mock Bash Productions', '2024-08-07', '35.00', '0.00');
insert into barrel_db.event_addresses (source_event_id, producer, venue)
  values ('sb-5', 'Someone Else', '12 Sample St, Mockton'),
    ('sb-6', 'Mock Six', 'Mock Six Arena, 6 Sample Rd, Mockton');"""
)
SHOWS = [("SGP Brasil", "sgpbr-1"), ("SGP", "7"), ("bpitaly", "7"), ("APRA", "apra_mock"), ("SaddleBook", "sb-5")]
SHOWS += [("SaddleBook", "sb-6"), ("BBR", "bbr-1")]
# show, runs, runs the list has, its arena, producer, day; the last show's runs stand under two arenas alike
RACES = [("ebr-1", 20, 15, "MOCK COUNTY", "MCB", "05-0{}-24"), ("ebr-2", 20, 9, "Few", "FEW", "05-04-24")]
RACES += [("ebr-4", 20, 20, "Three", "TRE", "05-04-24")]  # run in December, whatever the list says
RACES += [("ebr-3", 20, 20, "One", "ONE", "05-04-24"), ("ebr-3", 0, 20, "Two", "TWO", "05-18-24")]
ADD = """insert into barrel_db.results (source_platform, source_event_id, class_name, rider_name, rider_key, time_sec)
select x->>0, x->>1, 'Open', x->>2, lower(x->>2), (x->>3)::numeric from json_array_elements(:'rows'::json) x"""
YEARLY = """insert into barrel_db.ebr_combined_typed (event_date_raw, arena, producer_code, rider, time_sec)
select x->>0, x->>1, x->>2, x->>3, (x->>4)::numeric from json_array_elements(:'rows'::json) x"""


def add_rows():
    """Two runs for each listed show; the eBarrelRacing shows and what the yearly lists have of them."""
    rows = [(p, e, f"Rider {p} {i}", 16 + i) for p, e in SHOWS for i in range(2)]
    listed = []
    for ref, runs, there, arena, producer, day in RACES:
        rows += [("eBarrelRacing", ref, f"Mock {ref} {i}", 15 + i / 1000) for i in range(runs)]
        listed += [(day.format(4 + i % 2 * 0), arena, producer, f"MOCK {ref} {i}", 15 + i / 1000) for i in range(there)]
    sql(ADD, rows=json.dumps(rows))
    sql(YEARLY, rows=json.dumps(listed))
    sql("update barrel_db.results set event_date = '2024-12-05' where source_event_id = 'ebr-4'")


def page(ref):
    return one("horsegpt_event_details", "k", "barrel", ref)


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ShowFactsTest(unittest.TestCase):
    def setUp(self):
        counts.EventCountsTest.setUp(self)
        sql(TABLES)
        add_rows()
        sql("select horsegpt_read.refresh_summaries_live()")
        self.before = [
            sql(q)
            for q in (
                BODIES,
                "select md5(string_agg(e::text, '' order by event_ref)) from horsegpt_read.barrel_events e",
            )
        ]
        for file in (NUMBERS, FACTS):
            sql(f"begin;\n{text(file)}\ncommit;")

    def test_two_sites_with_the_same_number_are_two_shows(self):
        self.assertEqual(
            sql("select count(*) from horsegpt_read.shared_event_numbers() where 'bpitaly' = any (platforms)"), "0"
        )
        here, italy = (one("horsegpt_event_get", "k", "barrel", r) for r in ("7", "bpit-7"))
        self.assertEqual((here["name"], here["results"]), ("Mock Futurity", 2))
        self.assertEqual((italy["name"], italy["results"], italy["start_date"]), ("Coppa Mock", 2, "2017-05-19"))
        self.assertEqual((page("7")["producer"], page("bpit-7")["producer"]), ("Mock Futurities LLC", "Mock Italia"))

    def test_a_show_with_no_name_gets_it_from_its_list(self):
        got = one("horsegpt_event_get", "k", "barrel", "sgpbr-1")
        self.assertEqual(
            [got[k] for k in ("name", "start_date", "city", "venue")],
            ["Prova Mock", "2024-06-01", "Mockville", "Haras Mock"],
        )
        self.assertEqual(page("sgpbr-1")["end_date"], "2024-06-02")
        got = page("apra_mock")
        self.assertEqual(
            [got[k] for k in ("producer", "venue", "address")],
            ["Mock Rodeo Association", "Mock Complex", "1 Sample Rd"],
        )

    def test_the_better_list_wins_and_the_next_one_fills_the_gaps(self):
        got = page("sb-5")
        self.assertEqual(
            [got[k] for k in ("producer", "venue", "address")], ["Mock Bash Productions", None, "12 Sample St, Mockton"]
        )
        self.assertEqual(got["details"], [["Entry fee", "35.00"]])
        self.assertEqual((page("sb-6")["producer"], page("sb-6")["venue"]), ("Mock Six", "Mock Six Arena"))

    def test_bbr_pages_loaded_later_show_without_the_private_lines(self):
        sql("""insert into raw.bbr_shows (event_id, name, start_date, end_date, venue, address, producer,
            producer_person, producer_address, phone, email, event_info)
          values ('bbr-1', 'Mock Classic', '2024-02-01', '2024-02-03', 'Mock Barn', '3 Sample Ln', 'Mock Classics',
            'Pat Mock', 'PO Box 1', '555-010-0100', 'x@example.test', 'Open at 5pm')""")
        sql("select horsegpt_read.names_events()")
        got = page("bbr-1")
        self.assertEqual(
            [got[k] for k in ("producer", "venue", "address", "end_date")],
            ["Mock Classics", "Mock Barn", "3 Sample Ln", "2024-02-03"],
        )
        self.assertEqual([k for k, _ in got["details"]], ["About this show", "Contact", "Phone"])
        self.assertNotIn("example.test", json.dumps(got))
        self.assertNotIn("PO Box", json.dumps(got))

    def test_yearly_lists_only_on_proof(self):
        got = page("ebr-1")
        self.assertEqual(
            (got["producer"], got["venue"], got["details"]),
            ("MCB", "Mock County", [["Run days in the yearly list", "May 4, 2024"]]),
        )
        self.assertEqual(
            sql("select string_agg(event_ref, ',' order by event_ref) from horsegpt_read.list_shows"), "ebr-1,ebr-4"
        )
        late = page("ebr-4")
        self.assertEqual((late["producer"], late["venue"], late["details"]), ("TRE", "Three", []))
        self.assertIsNone(late["pulled_at"])

    def test_a_second_night_changes_nothing(self):
        self.assertEqual(sql("select horsegpt_read.names_events()"), "0")

    def test_nobody_outside_reads_the_lists(self):
        for table in ("raw.bbr_shows", "horsegpt_read.list_shows", "horsegpt_read.event_facts"):
            for role in ("anon", "authenticated"):
                self.assertEqual(sql(f"select has_table_privilege('{role}', '{table}', 'select')"), "f")

    def test_undo(self):
        for file in (FACTS, NUMBERS):
            sql(text(f"UNDO_{file}"))
        self.assertEqual(sql("select count(*) from barrel_db.results where source_event_id = '7'"), "4")
        sql("select horsegpt_read.refresh_summaries_live()")
        self.assertEqual(
            [
                sql(q)
                for q in (
                    BODIES,
                    "select md5(string_agg(e::text, '' order by event_ref)) from horsegpt_read.barrel_events e",
                )
            ][0],
            self.before[0],
        )
        self.assertEqual(call("horsegpt_event_details", "k", "barrel", "sgpbr-1"), [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
