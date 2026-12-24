"""Tests for env_names.py."""

import unittest

from env_names import EXAMPLE, app_names, names_read, problems


class EnvNamesTest(unittest.TestCase):
    def test_finds_every_way_the_code_reads_a_setting(self):
        code = """const a = process.env.ONE_KEY; const b = process.env["TWO_KEY"]; f((e) => e.THREE_MODEL); g(env?.FOUR_URL)"""
        self.assertEqual(names_read(code), {"ONE_KEY", "TWO_KEY", "THREE_MODEL", "FOUR_URL"})

    def test_comments_and_names_set_for_us_do_not_count(self):
        code = "// process.env.OLD_KEY\n/* env.OLDER_KEY */ if (process.env.NODE_ENV) go('https://x.test'); env.REAL_KEY"
        self.assertEqual(names_read(code), {"REAL_KEY"})

    def test_missing_unused_and_filled_in_names_each_fail(self):
        found = problems({"NEW_KEY", "SAME_KEY"}, "SAME_KEY=abc\nGONE_FLAG=\n")
        self.assertEqual([p.split(":")[0] for p in found], ["NEW_KEY", "GONE_FLAG", "SAME_KEY"])

    def test_the_real_file_matches_the_real_app(self):
        self.assertEqual(problems(app_names(), EXAMPLE.read_text()), [])


if __name__ == "__main__":
    unittest.main()
