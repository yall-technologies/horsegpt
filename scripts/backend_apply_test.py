"""Usage: python3 scripts/backend_apply_test.py
With SCRATCH_DB_URL=<an empty scratch database> it also runs the real thing."""

from __future__ import annotations

import contextlib
import datetime
import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import backend_apply
from db_apply import Refused, psql
from db_guard import Refused as GuardRefused

URL = os.environ.get("SCRATCH_DB_URL", "")
NAME, FILE = "20261226_fix", "20261226_fix_one.sql"
RUN = {"DB_OWNER": "o", "GITHUB_EVENT_NAME": "workflow_dispatch", "GITHUB_REF": "refs/heads/main", "GITHUB_ACTOR": "o",
       "GITHUB_TRIGGERING_ACTOR": "o", "BUNDLE": NAME, "CONFIRM": f"APPLY {NAME}", "SOURCE_REF": "main",
       "BACKEND_DB_URL": URL}
BUNDLE = """project: yalls-backend
branch: claude/fix
files: [{file: 20261226_fix_one.sql}]
not_between: never_blocked
totals: same
ready_if: ["select count(*) = 2 from barrel_db.results"]
done_if: ["select bool_and(who = '100% fixed') from barrel_db.results"]
"""
LOCKED = """"select count(*) = 1 from pg_locks where relation = 'barrel_db.results'::regclass
  and mode = 'ShareRowExclusiveLock' and granted" """
FIX = "-- fixes\nbegin;\nupdate barrel_db.results set who = '100% fixed';\ncommit;\n"
SETUP = """drop schema if exists barrel_db cascade; drop schema if exists supabase_migrations cascade;
create schema barrel_db; create table barrel_db.results (id int primary key, who text, payout numeric);
insert into barrel_db.results values (1, 'Secret Person', 5), (2, 'b', null);
create schema supabase_migrations; create table supabase_migrations.schema_migrations
(version text primary key, statements text[], name text, created_by text, idempotency_key text, rollback text[]);"""


class Case(unittest.TestCase):
    def setUp(self) -> None:
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.dir = Path(held.name)
        self.write(BUNDLE, FIX)

    def write(self, bundle: str = BUNDLE, fix: str = FIX) -> None:
        (self.dir / f"bundle_{NAME}.yaml").write_text(bundle)
        (self.dir / FILE).write_text(fix)
        (self.dir / f"UNDO_{FILE}").write_text("begin;\nselect 1;\ncommit;\n")

    def go(self, mode: str = "check", **env: str) -> str:
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            backend_apply.main(mode, {**RUN, "BACKEND_DIR": str(self.dir), **env})
        return said.getvalue()


class Guard(Case):
    def test_only_the_owner_by_hand_from_main_with_the_typed_line(self) -> None:
        self.assertIn(FILE, self.go())
        self.go(SOURCE_REF="claude/fix")
        for wrong in ({"GITHUB_ACTOR": "x"}, {"GITHUB_TRIGGERING_ACTOR": "x"}, {"GITHUB_REF": "refs/heads/b"},
                      {"CONFIRM": "yes"}, {"GITHUB_EVENT_NAME": "push"}, {"SOURCE_REF": "claude/other"}):
            with self.subTest(wrong), self.assertRaises(GuardRefused):
                self.go(**wrong)

    def test_a_bundle_or_file_that_could_slip_past_its_checks_is_refused(self) -> None:
        for old, new in (("yalls-backend", "horsegpt"), ("totals: same", "totals: maybe"), ("never_blocked", "never"),
                         ("ready_if: [", "ready: ["), ("done_if: [\"select", "done_if: [] #"), (FILE, "../x.sql"),
                         ("= 2 from", "= 2; commit; select true from")):
            with self.subTest(new), self.assertRaises(Refused):
                self.write(BUNDLE.replace(old, new))
                self.go()
        for fix in (FIX + "drop table x;", "begin;\n\\! env\ncommit;\n",
                    "begin;\nselect 1; commit; select 2;\ncommit;\n"):
            with self.subTest(fix), self.assertRaises(Refused):
                self.write(fix=fix)
                self.go()
        self.write()
        (self.dir / f"UNDO_{FILE}").unlink()
        with self.assertRaises(Refused):
            self.go()

    def test_the_night_window(self) -> None:
        at = datetime.time
        self.assertTrue(backend_apply.blocked(["07:20", "10:05"], at(9)))
        self.assertFalse(backend_apply.blocked(["07:20", "10:05"], at(10, 5)))
        self.assertTrue(backend_apply.blocked(["23:00", "01:00"], at(0, 30)))
        self.write(BUNDLE.replace("never_blocked", '["00:00", "23:59"]'))
        with mock.patch.object(backend_apply, "psql") as asked, self.assertRaises(Refused):
            self.go("try")
        asked.assert_not_called()


@unittest.skipUnless(URL, "needs SCRATCH_DB_URL")
class Real(Case):
    def setUp(self) -> None:
        super().setUp()
        psql(URL, SETUP)

    def who(self) -> str:
        return psql(URL, "select string_agg(who, ',' order by id) || (select count(*) from "
                         "supabase_migrations.schema_migrations) from barrel_db.results;").strip()

    def test_a_trial_keeps_nothing_then_apply_keeps_it_once(self) -> None:
        self.assertIn("before: 2 results, 5 paid; after: 2 results, 5 paid", self.go("try"))
        self.assertEqual(self.who(), "Secret Person,b0")
        self.go("apply")
        self.assertEqual(self.who(), "100% fixed,100% fixed1")
        with self.assertRaisesRegex(Refused, "not run before"):
            self.go("apply")

    def test_nobody_else_writes_results_while_a_repair_runs(self) -> None:
        self.write(BUNDLE.replace("ready_if: [", f"ready_if: [{LOCKED}, "))
        self.assertIn("before: 2 results", self.go("try"))

    def test_a_no_keeps_nothing(self) -> None:
        for bundle, fix, why in ((BUNDLE.replace("= 2", "= 3"), FIX, "ready_if"),
                                 (BUNDLE, FIX.replace("100% fixed", "wrong"), "done_if"),
                                 (BUNDLE, FIX.replace("set who", "set payout = 9, who"), "totals")):
            with self.subTest(why), self.assertRaisesRegex(Refused, f"^{why} says no"):
                self.write(bundle, fix)
                self.go("apply")
            self.assertEqual(self.who(), "Secret Person,b0")

    def test_the_public_log_never_shows_a_name(self) -> None:
        for extra in ("select who::int from barrel_db.results", "create unique index on barrel_db.results ((1))"):
            self.write(fix=FIX.replace("update", extra + ";\nupdate"))
            with self.assertRaises(Refused) as said:
                self.go("try")
            self.assertRegex(str(said.exception), r"^the database stopped it, error \w{5}; nothing was kept$")
        for kept, said in ((FIX.replace("update", "do $$ begin raise exception 'too many rows'; end $$;\nupdate"),
                            "too many rows"),
                           (FIX.replace("update", "do $$ begin raise exception 'odd: %', (select who from "
                                        "barrel_db.results where id = 1); end $$;\nupdate"),
                            "the database stopped it")):
            self.write(fix=kept)
            with self.assertRaisesRegex(Refused, f"^{said}"):
                self.go("try")
        self.write(fix=FIX.replace("update", "select 'running ' || who from barrel_db.results;\nupdate"))
        self.assertNotIn("Secret", self.go("try"))


if __name__ == "__main__":
    unittest.main()
