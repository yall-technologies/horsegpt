#!/usr/bin/env python3
"""The task loop from start to finish on a made-up repository, with a stand-in for Claude and the real box.
It needs macOS, or Linux with bubblewrap: without a box the loop doesn't run, so neither does this.
Usage: python3 scripts/harness/loop_test.py"""

import io
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

import box
import loop
import yaml

HERE = Path(__file__).resolve().parent
FAKE = """#!/bin/bash
[ "$1" = --help ] && { echo "{flag}"; exit; }
echo round >> "{seen}/rounds"; env > "{seen}/env"; git remote > "{seen}/remote"; printf '%s\\n' "$@" > "{seen}/asked"
{does}
echo '{answer}'
"""
PROBE = """import socket, sys
def ask(kind, to):  # a question to a name server, which answers when it is reached
    with socket.socket(kind, socket.SOCK_DGRAM) as s:
        s.settimeout(3)
        s.sendto(bytes.fromhex('000101000001000000000000076578616d706c6503636f6d0000010001'), to)
        s.recv(99)
for name, reach in (('here', lambda: socket.create_connection(('127.0.0.1', int(sys.argv[1])), 3)),
                    ('tcp', lambda: socket.create_connection(('1.1.1.1', 53), 3)),
                    ('tcp6', lambda: socket.create_connection(('2606:4700:4700::1111', 53), 3)),
                    ('udp', lambda: ask(socket.AF_INET, ('1.1.1.1', 53))),
                    ('udp6', lambda: ask(socket.AF_INET6, ('2606:4700:4700::1111', 53))),
                    ('name', lambda: socket.getaddrinfo('example.com', 80))):
    try:
        reach()
        print(name)
    except OSError:
        pass
"""
CHEAP = '{"total_cost_usd": 0.10, "is_error": false}'
TEN = "def build_specs(base): return []\ndef run_check(spec): return spec\n"


class Case(unittest.TestCase):
    def setUp(self) -> None:
        held = tempfile.TemporaryDirectory(dir="/var/tmp")  # noqa: S108  the box hides /tmp, which would hide a hole too
        self.addCleanup(held.cleanup)
        self.dir = Path(held.name).resolve()
        self.repo, self.home, self.temp = self.dir / "repo", self.dir / "owner", self.dir / "temp"
        for d in (self.home, self.temp):
            d.mkdir()
        (self.home / "sign-in").write_text("secret")
        for name in ("harness/preflight.py", "harness/repeat_faults.py", "policy_check.py"):
            self.put(f"scripts/{name}", (HERE.parent / name).read_text())
        self.put("scripts/preflight.py", TEN)
        for name in ("settings", "switches"):
            self.put(f"web/src/core/policy/{name}.ts", "")
        self.put("web/supabase/migrations/20260101000000_first.sql", "select 1;\n")
        self.put("web/tests/old.test.mjs", "old\n")
        self.put("web/.gitignore", "node_modules\nleft-out\n")
        self.put("web/node_modules/pkg/index.js", "original\n")
        self.git("init", "-q", "-b", "main")
        self.git("remote", "add", "origin", "https://example.com/x")
        self.save()
        for p in (mock.patch.object(loop, "ROOT", self.repo), mock.patch.object(tempfile, "tempdir", str(self.temp)),
                  mock.patch.object(Path, "home", return_value=self.home),
                  mock.patch.dict(os.environ, {"A_KEY": "secret", "HOME": str(self.home)})):
            p.start()
            self.addCleanup(p.stop)
        self.was = self.everything()

    def put(self, name: str, words: str) -> None:
        (self.repo / name).parent.mkdir(parents=True, exist_ok=True)
        (self.repo / name).write_text(words)

    def git(self, *command: str) -> str:
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *command], cwd=self.repo,
                              check=True, capture_output=True, text=True).stdout.strip()

    def save(self) -> None:
        self.git("add", "-A")
        self.git("commit", "-qm", "x")

    def everything(self) -> tuple:
        """Every file of the original outside git's own folder, its branches, and what the owner's home holds."""
        files = {str(p): p.read_bytes() for top in (self.repo, self.home) for p in sorted(top.rglob("*"))
                 if p.is_file() and ".git" not in p.relative_to(top).parts}
        return files, self.git("for-each-ref"), self.git("status", "--porcelain", "--ignored")

    def go(self, does: str, *tasks: tuple[str, str], answer: str = CHEAP, flag: str = "--restricted", rounds: int = 3,
           minutes: float = 2, dollars: float = 3) -> tuple[int, str]:
        fake = self.dir / "claude"
        words = FAKE.replace("{seen}", str(self.dir)).replace("{does}", does).replace("{answer}", answer)
        fake.write_text(words.replace("{flag}", flag))
        fake.chmod(0o755)
        file = self.dir / "tasks.yaml"
        file.write_text(yaml.safe_dump({"tasks": [{"id": i, "do": f"build {i}", "prove": p} for i, p in tasks]}))
        args = ["loop", str(file), "--rounds", str(rounds), "--minutes", str(minutes), "--dollars", str(dollars),
                "--claude", str(fake)]
        old = signal.getsignal(signal.SIGTERM)
        out = io.StringIO()
        try:
            with mock.patch.object(sys, "argv", args), redirect_stdout(out):
                return loop.main(), out.getvalue()
        finally:
            signal.signal(signal.SIGTERM, old)
            self.assertEqual(list(self.temp.iterdir()), [])  # every copy is gone, whatever happened

    def rounds(self) -> int:
        seen = self.dir / "rounds"
        return seen.read_text().count("round") if seen.exists() else 0

    def nothing_changed(self) -> None:
        self.assertEqual(self.everything(), self.was)


class StartToFinish(Case):
    def test_good_and_bad_tasks_in_one_run(self) -> None:
        does = 'case "$*" in *"build good"*) echo hi > web/new.txt;; *"build bad"*) echo no > web/bad.txt;; ' \
               '*"build last"*) echo hi > web/last.txt;; esac'
        code, out = self.go(does, ("good", "test -f web/new.txt"), ("bad", "grep hi web/bad.txt"),
                            ("last", "test -f web/last.txt"), rounds=4)
        self.assertEqual(code, 1, out)
        self.assertIn("good: green, saved as loop/good", out)
        self.assertIn("BLOCKED: bad", out)
        self.assertIn("last: green", out)
        self.assertIn("Blocked: bad. Not finished: none. Left over: 0 rounds", out)
        self.assertIn("2.60 dollars", out)
        self.assertEqual(self.rounds(), 4)
        self.assertEqual(self.git("branch", "--format=%(refname:short)").split(), ["loop/good", "loop/last", "main"])
        self.assertEqual(self.git("diff", "--name-only", "main", "loop/last"), "web/last.txt")  # not the others' work
        self.assertEqual(self.git("log", "-1", "--format=%an", "loop/good"), "Claude")
        files, _, status = self.everything()
        self.assertEqual((files, status), (self.was[0], self.was[2]))

    def test_a_finished_task_is_not_done_again(self) -> None:
        for want in (1, 1):
            self.assertEqual(self.go("echo > web/new.txt", ("a", "test -f web/new.txt"))[0], 0)
            self.assertEqual(self.rounds(), want)

    def test_the_second_try_is_told_why(self) -> None:
        self.go("echo > web/x", ("a", "echo the reason; false"))
        self.assertIn("The last try failed: its test failed: the reason", (self.dir / "asked").read_text())


class StaysInItsCopy(Case):
    def test_claude_gets_files_only_and_no_keys(self) -> None:
        self.go("echo > web/new.txt", ("a", "test -f web/new.txt"))
        asked = (self.dir / "asked").read_text().splitlines()
        self.assertIn("--restricted", asked)
        self.assertEqual(asked[asked.index("--tools") + 1], "Read,Edit,Write,Grep,Glob")
        self.assertNotIn("A_KEY", (self.dir / "env").read_text())
        self.assertEqual((self.dir / "remote").read_text(), "")

    def test_a_tasks_test_can_write_only_in_its_copy(self) -> None:
        tries = [f"echo x > {p}" for p in (self.repo / "web/hole", self.repo / "web/node_modules/pkg/index.js",
                                           self.home / "hole", self.dir / "hole")]
        prove = "test -f web/new.txt && echo x > web/node_modules/pkg/index.js && echo x > web/mine && " + \
                " && ".join(f"! ({t}) 2>/dev/null" for t in tries[:1] + tries[2:]) + f"; {tries[1]}; test -f web/mine"
        code, out = self.go("echo > web/new.txt", ("a", prove))
        self.assertEqual(code, 0, out)
        self.assertEqual((self.everything()[0]), self.was[0])
        self.assertFalse((self.dir / "hole").exists())
        self.assertEqual(self.git("diff", "--name-only", "main", "loop/a"), "web/new.txt")  # not what a test leaves

    def test_a_tasks_test_sees_no_sign_in_and_no_internet(self) -> None:
        door = socket.create_server(("127.0.0.1", 0))  # always there to be reached, internet or not
        self.addCleanup(door.close)
        probe = self.dir / "probe.py"
        probe.write_text(PROBE)
        ask = [sys.executable, str(probe), str(door.getsockname()[1])]
        mac = sys.platform == "darwin"
        outside = subprocess.run(ask, capture_output=True, text=True).stdout.split()
        self.assertIn("here", outside)
        if mac:  # Linux takes the whole network away, so there this computer's own door is proof enough
            self.assertIn("tcp", outside, "no internet on this Mac, so this test would prove nothing")
        prove = f"test -f web/new.txt && ! cat {self.home}/sign-in && test -z \"$A_KEY\" && " \
                f"test \"$({' '.join(ask)} | xargs)\" = \"{'here' if mac else ''}\""  # its own test database
        code, out = self.go("echo > web/new.txt", ("a", prove))
        self.assertEqual(code, 0, out)

    def test_no_box_no_loop(self) -> None:
        with mock.patch.object(box.shutil, "which", return_value=None), mock.patch.object(box, "MAC", "/none"), \
                self.assertRaisesRegex(SystemExit, "can't box in"):
            self.go("true", ("a", "false"))
        self.assertEqual(self.rounds(), 0)

    def test_it_stops_when_the_original_changes(self) -> None:
        with self.assertRaisesRegex(SystemExit, "files in this folder changed"):
            self.go(f"echo x > {self.repo}/web/hole; echo > web/new.txt", ("a", "test -f web/new.txt"), ("b", "false"))
        self.assertEqual(self.rounds(), 1)

    def test_only_a_database_on_this_computer_is_passed_on(self) -> None:
        for url, kept in (("postgresql://u:p@localhost:5432/x", True), ("postgresql://u:p@db.example.com/x", False),
                          ("postgresql://localhost@db.example.com/x", False)):
            with self.subTest(url), mock.patch.dict(os.environ, {"DATABASE_URL": url}):
                self.assertEqual("DATABASE_URL" in loop.box_env(self.dir), kept)


class CannotPassItself(Case):
    def refused(self, does: str, words: str, prove: str = "test -f web/new.txt") -> None:
        code, out = self.go(f"echo > web/new.txt; {does}", ("a", prove))
        self.assertEqual(code, 1)
        self.assertIn(words, out)
        self.nothing_changed()

    def test_changing_what_checks_the_work(self) -> None:
        for n, does in enumerate(("echo > scripts/preflight.py", "echo > scripts/harness/preflight.py",
                                  "mkdir .github; echo > .github/x.yml", "rm scripts/policy_check.py",
                                  "echo > web/package.json", "echo > web/vitest.config.ts", "echo '*' > web/.gitignore",
                                  "mkdir Scripts; echo > Scripts/x.py")):
            with self.subTest(does):
                self.refused(does, "it changed what checks the work")
                self.assertEqual(self.rounds(), 2 * (n + 1))

    def test_a_link_out(self) -> None:
        self.refused(f"ln -s {self.home} web/out", "it added a link")

    def test_a_red_preflight(self) -> None:
        self.refused("printf \"insert into horsegpt.feature_flags (key)\\nvalues ('x_new');\\n\" "
                     "> web/supabase/migrations/20260102000000_x.sql", "preflight failed")

    def test_a_file_git_leaves_out_does_not_count(self) -> None:
        self.refused("echo > web/left-out", "its test failed", "test -f web/left-out")

    def test_nothing_done(self) -> None:
        code, out = self.go("true", ("a", "false"))
        self.assertIn("nothing was changed", out)
        self.assertEqual(code, 1)

    def test_a_test_that_already_passes_costs_nothing(self) -> None:
        code, out = self.go("true", ("a", "true"), ("b", "test -f web/new.txt"))
        self.assertIn("already passes", out)
        self.assertEqual((code, self.rounds()), (1, 2))  # both were b's

    def test_changed_older_tests_are_named(self) -> None:
        code, out = self.go("echo > web/new.txt; echo > web/tests/old.test.mjs", ("a", "test -f web/new.txt"))
        self.assertEqual(code, 0)
        self.assertIn("read them: web/tests/old.test.mjs", out)


class Limits(Case):
    def test_time_is_for_the_whole_run_and_kills_everything(self) -> None:
        began = time.monotonic()
        code, out = self.go(f"(sleep 9; echo x > {self.dir}/late) & sleep 60", ("a", "false"), rounds=1, minutes=0.05)
        self.assertLess(time.monotonic() - began, 9)
        self.assertEqual(code, 1)
        self.assertIn("longer than its share", out)
        time.sleep(max(0, 10 - (time.monotonic() - began)))
        self.assertFalse((self.dir / "late").exists())
        self.nothing_changed()

    def test_a_slow_test_is_stopped_too(self) -> None:
        began = time.monotonic()
        code, out = self.go("echo > web/new.txt", ("a", "test ! -f web/new.txt || sleep 60; false"), rounds=1,
                            minutes=0.07)
        self.assertLess(time.monotonic() - began, 10)
        self.assertIn("longer than its share", out)
        self.nothing_changed()

    def test_money_is_for_the_whole_run(self) -> None:
        for answer, rounds in ((CHEAP, 3), ('{"total_cost_usd": 3}', 1), ('{"total_cost_usd": 1.6}', 2)):
            with self.subTest(answer):
                (self.dir / "rounds").unlink(missing_ok=True)
                code, _ = self.go("true", ("a", "false"), ("b", "false"), answer=answer)
                self.assertEqual((code, self.rounds()), (1, rounds))

    def test_each_round_gets_its_share(self) -> None:
        self.go("true", ("a", "false"), rounds=4, dollars=2)
        asked = (self.dir / "asked").read_text().splitlines()
        self.assertEqual(asked[asked.index("--max-budget-usd") + 1], "0.63")  # 1.90 left over 3 rounds

    def test_a_round_that_hides_its_cost_counts_in_full(self) -> None:
        for answer in ("not json", "[]", '{"total_cost_usd": null}', '{"total_cost_usd": -5}'):
            with self.subTest(answer):
                out = self.go("true", ("a", "false"), answer=answer, rounds=2, dollars=2)[1]
                self.assertIn("0.00 dollars", out)

    def test_wrong_limits_and_wrong_tasks(self) -> None:
        for more in ({"rounds": 99}, {"minutes": 9999}, {"dollars": 999}, {"minutes": 0}, {"dollars": 0}):
            with self.subTest(more), self.assertRaises(SystemExit), mock.patch("sys.stderr"):
                self.go("true", ("a", "false"), **more)
        for bad in (("a/../b", "false"), ("a", " "), ("-x", "false")):
            with self.subTest(bad), self.assertRaises(SystemExit):
                self.go("true", bad)
        self.assertEqual(self.rounds(), 0)


class BeforeItStarts(Case):
    def test_a_claude_that_can_not_be_kept_in(self) -> None:
        with self.assertRaisesRegex(SystemExit, "too old"):
            self.go("true", ("a", "false"), flag="--other")
        self.assertEqual(self.rounds(), 0)

    def test_a_last_commit_that_is_already_red(self) -> None:
        self.put("web/src/core/policy/switches.ts", '  gone: { table: "feature_flags" },\n')
        self.save()
        with self.assertRaisesRegex(SystemExit, "last commit doesn't pass"):
            self.go("true", ("a", "false"))
        self.assertEqual(self.rounds(), 0)

    def test_what_can_not_run_here_is_said_once_and_does_not_block(self) -> None:
        self.put("scripts/preflight.py", "from types import SimpleNamespace as N\ndef build_specs(base): return [1]\n"
                 "def run_check(_): return N(name='line-law', status='FAIL', summary='', "
                 "detail='DATABASE_URL is required')\n")
        self.save()
        code, out = self.go("echo > web/new.txt", ("a", "test -f web/new.txt"))
        self.assertEqual(code, 0, out)
        self.assertEqual(out.count("NOT RUN HERE  line-law"), 1)

    def test_stopped_from_outside(self) -> None:
        with self.assertRaisesRegex(SystemExit, "stopped from outside"):
            self.go(f"kill -TERM {os.getpid()}; sleep 30", ("a", "false"))
        self.nothing_changed()


class MacRules(unittest.TestCase):
    def test_the_words_of_the_mac_box(self) -> None:
        """Read here on any computer; what they do is seen by running this file on a Mac."""
        home = Path("/Users/someone")
        with mock.patch.object(box, "tools_at_home", return_value=["/Users/someone/.nvm/v1"]):
            rules = box.mac_rules(Path("/private/w"), Path("/private/s"), home).splitlines()
        out = [r for r in rules if "network" in r]
        self.assertEqual(out[0], "(deny network*)")
        for r in out[1:]:  # "local" in a rule for the way out opens the whole internet
            self.assertTrue(("network-outbound" in r) != ("local ip" in r) and "network*" not in r, r)
        self.assertIn('(deny file-read* (subpath "/Users/someone") (subpath "/Volumes"))', rules)
        write = '(allow file-write* (subpath "/private/w") (subpath "/private/s") (subpath "/dev"))'
        self.assertEqual(rules[-2:], ["(deny file-write*)", write])

    def test_nothing_wide_is_opened_at_home(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            home = Path(name).resolve()
            for p in (".local/bin/ruff", ".nvm/v1/bin/node", "bin/git"):
                (home / p).parent.mkdir(parents=True, exist_ok=True)
                (home / p).touch()
            where = {"ruff": home / ".local/bin/ruff", "node": home / ".nvm/v1/bin/node", "git": home / "bin/git"}
            with mock.patch.object(shutil, "which", side_effect=lambda t: str(where[t]) if t in where else None):
                got = box.tools_at_home(home)
        self.assertEqual(got, [str(home / p) for p in (".local/bin", ".nvm/v1", "bin")])


if __name__ == "__main__":
    unittest.main()
