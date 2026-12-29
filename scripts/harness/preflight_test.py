#!/usr/bin/env python3
"""The quick checks: what stops a builder, what only points, and what couldn't run here.
Usage: python3 scripts/harness/preflight_test.py"""

import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
FILES = "web/supabase/migrations"
RIGHTS = "language plpgsql security definer set search_path = '' as $$"
TELL = f"""create function horsegpt.tell_rider(p_to uuid, p_note text) returns void {RIGHTS}
begin{{asks}}
  perform horsegpt.notify(p_to, 'x', p_note);
end $$;
grant execute on function horsegpt.tell_rider(uuid, text) to authenticated;
"""
DONE = f"""create function horsegpt.job_done() returns trigger {RIGHTS}
begin
  {{does}}
  return null;
end $$;
create trigger job_done after update on horsegpt.dates for each row execute function horsegpt.job_done();
"""
BARN_BILLS = """create table horsegpt.barn_bills (
  id uuid primary key,
  barn_id uuid not null,
  created_by uuid not null references auth.users (id) on delete cascade
);
"""
WORDS_TABLE = """create table horsegpt.trip_words (
  id uuid primary key,
  body text not null
);
create function horsegpt.trip_say(p_to uuid) returns void RIGHTS
begin
  perform horsegpt.youth_message_rule(p_to);
  insert into horsegpt.trip_words (body) values ('x');
end $$;
""".replace("RIGHTS", RIGHTS)
SWITCH = "insert into horsegpt.feature_flags (key, on_now)\nvalues ('new_thing', false);\n"
TEN = """import dataclasses
@dataclasses.dataclass
class R:
    name: str
    status: str
    summary: str
    detail: str
def build_specs(base): return [R(*r) for r in {results!r}]
def run_check(r): return r
"""


class Case(unittest.TestCase):
    def setUp(self) -> None:
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.root = Path(held.name).resolve()
        for f in ("harness/preflight.py", "harness/repeat_faults.py", "policy_check.py"):
            (self.root / "scripts/harness").mkdir(parents=True, exist_ok=True)
            shutil.copy(HERE.parent / f, self.root / "scripts" / f)
        self.put("web/src/core/policy/settings.ts", "")
        self.put("web/src/core/policy/switches.ts", "")
        self.put(f"{FILES}/20260101000000_first.sql", "select 1;\n")
        self.ten()
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.name", "t")
        self.git("config", "user.email", "t@example.com")
        self.save()
        self.git("branch", "before")

    def git(self, *command: str) -> None:
        subprocess.run(["git", *command], cwd=self.root, check=True, capture_output=True)

    def save(self) -> None:
        self.git("add", "-A")
        self.git("commit", "-qm", "x")

    def put(self, name: str, words: str) -> None:
        (self.root / name).parent.mkdir(parents=True, exist_ok=True)
        (self.root / name).write_text(words)

    def ten(self, *results: tuple[str, str, str, str]) -> None:
        self.put("scripts/preflight.py", TEN.format(results=results))

    def add(self, words: str, name: str = "20260102000000_new.sql") -> None:
        self.put(f"{FILES}/{name}", words)

    def go(self, *more: str) -> tuple[int, str]:
        got = subprocess.run([sys.executable, "scripts/harness/preflight.py", "--base", "before", *more],
                             cwd=self.root, capture_output=True, text=True)
        self.assertEqual(got.stderr, "")
        return got.returncode, got.stdout

    def points(self, words: str, look: str | None, name: str = "", line: int = 0) -> None:
        self.add(words)
        code, out = self.go("--quick")
        self.assertEqual(code, 0, out)  # a look never stops anyone
        if look:
            self.assertIn(f"LOOK  {FILES}/20260102000000_new.sql:{line}  {look} {name}: ", out)
        else:
            self.assertNotIn("LOOK", out)


class Looks(Case):
    def test_words_that_can_reach_a_teen(self) -> None:
        self.points("-- one\n\n" + TELL.format(asks=""), "teen-words", "tell_rider", 3)

    def test_words_are_fine_when_something_asks(self) -> None:
        self.points(TELL.format(asks="\n  perform horsegpt.youth_message_rule(p_to);"), None)

    def test_the_rule_may_sit_in_a_helper(self) -> None:
        self.points(TELL.format(asks="\n  perform horsegpt.first(p_to);")
                    + f"create function horsegpt.first(p uuid) returns void {RIGHTS} begin perform "
                    "horsegpt.youth_message_rule(p); end $$;\n", None)

    def test_the_rule_may_run_when_the_row_is_saved(self) -> None:
        saves = TELL.format(asks="\n  insert into horsegpt.words (t) values (p_note);")
        self.points(f"{saves}create function horsegpt.words_ask() returns trigger {RIGHTS} begin perform "
                    "horsegpt.youth_message_rule(new.x); return new; end $$;\ncreate trigger words_ask before insert "
                    "on horsegpt.words for each row execute function horsegpt.words_ask();\n", None)

    def test_words_only_admins_get(self) -> None:
        self.points(TELL.format(asks="\n  select a.user_id into p_to from horsegpt.admins a;"), None)

    def test_rows_lost_with_the_helpers_account(self) -> None:
        self.points(BARN_BILLS, "account-delete", "barn_bills", 1)
        self.points(BARN_BILLS.replace("on delete cascade", "on delete set null"), None)

    def test_words_a_parent_is_not_shown(self) -> None:
        self.points(WORDS_TABLE, "parent-sees", "trip_words", 1)
        self.points(WORDS_TABLE.replace("body text not null", "answer text check (answer in ('yes', 'no'))"), None)
        self.points(WORDS_TABLE + "create function horsegpt.guardian_teen_activity() returns void " + RIGHTS
                    + " begin perform 1 from horsegpt.trip_words; end $$;\n", None)

    def test_a_row_changed_by_a_typed_id(self) -> None:
        self.points(DONE.format(does="update horsegpt.jobs set done = true where id = new.source_id;"),
                    "change-by-id", "job_done", 1)
        self.points(DONE.format(does="update horsegpt.jobs set done = true where id = new.source_id and owner_id = "
                                     "(select auth.uid());"), None)
        for fine in ("update horsegpt.jobs set hidden_at = now() where id = new.source_id;",  # hiding what was reported
                     "update horsegpt.dates set done = true where id = new.source_id;"):  # its own table
            with self.subTest(fine):
                self.points(DONE.format(does=fine), None)

    def test_an_answer_is_counted_and_not_shown_again(self) -> None:
        self.add(TELL.format(asks="") + "-- looked: teen-words tell_rider: only the barn's staff can be picked\n")
        _, out = self.go("--quick")
        self.assertNotIn("LOOK", out)
        self.assertIn("1 looked at before", out)
        self.add(TELL.format(asks="") + "-- looked: teen-words tell_rider: fine\n")  # too short to say why
        self.assertIn("LOOK", self.go("--quick")[1])

    def test_what_was_already_there_is_left_alone(self) -> None:
        self.add(TELL.format(asks=""))
        self.save()
        self.git("branch", "-f", "before")
        self.add(TELL.format(asks="").replace("'x'", "'y'"), "20260103000000_later.sql")
        self.assertNotIn("LOOK", self.go("--quick")[1])

    def test_a_long_list_is_cut(self) -> None:
        self.add("".join(TELL.format(asks="").replace("tell_rider", f"tell_{n}") for n in range(20)))
        out = self.go("--quick")[1]
        self.assertEqual(out.count("LOOK"), 13)
        self.assertIn("and 8 more like these", out)


class Stops(Case):
    def test_a_switch_the_app_does_not_know(self) -> None:
        self.add(SWITCH)
        code, out = self.go("--quick")
        self.assertEqual(code, 1)
        self.assertIn("STOP  settings: feature_flags.new_thing: in the database, missing", out)
        self.put("web/src/core/policy/switches.ts", '  new_thing: { table: "feature_flags" },\n')
        self.assertEqual(self.go("--quick")[0], 0)

    def test_a_settings_check_that_breaks_is_a_stop(self) -> None:
        self.put("scripts/policy_check.py", "raise ValueError('broken')\n")
        code, out = self.go("--quick")
        self.assertEqual(code, 1)
        self.assertIn("STOP  settings: ValueError: broken", out)

    def test_the_ten_checks(self) -> None:
        lacking = ("line-law", "FAIL", "", "0 file(s) over 300\nFAIL DATABASE_URL is required to read policy rows")
        over = (lacking[0], "FAIL", "", lacking[3].replace("0 file", "2 file"))
        fine = ("a", "PASS", "ok", "")
        for results, code, words in (((fine,), 0, "0 to fix"), ((fine, ("b", "FAIL", "bad", "why")), 1, "STOP  b: why"),
                                     ((fine, lacking), 2, "NOT RUN HERE  line-law: 0 file(s) over 300"),
                                     ((over,), 1, "STOP  line-law: 2 file(s) over 300"),
                                     ((("ruff", "SKIP", "ruff not installed", ""),), 2, "NOT RUN HERE  ruff")):
            with self.subTest(words):
                self.ten(*results)
                got, out = self.go()
                self.assertEqual(got, code, out)
                self.assertIn(words, out)


if __name__ == "__main__":
    unittest.main()
