"""Tests for scripts/pinned_steps.py: the wrong ways are caught and the right ones pass."""

import unittest

from pinned_steps import problems

SHA = "a" * 40


class PinnedSteps(unittest.TestCase):
    def test_moving_tags_and_branches_are_caught(self) -> None:
        for ref in ("actions/checkout@v4", "someone/step@main", f"someone/step@{SHA[:12]}", "someone/step"):
            self.assertEqual(len(problems("x.yml", f"      - uses: {ref}\n")), 1, ref)

    def test_quotes_and_images_are_caught(self) -> None:
        self.assertEqual(len(problems("x.yml", "        uses: 'actions/cache@v4'\n        image: postgres:17\n")), 2)

    def test_a_download_piped_straight_in_is_caught(self) -> None:
        self.assertEqual(len(problems("x.yml", "          curl -sSfL https://example.com/a.tgz | tar -xz\n")), 1)

    def test_exact_versions_and_own_files_pass(self) -> None:
        image = f"  image: a/b:17@sha256:{'b' * 64}\n"
        good = f"- uses: actions/checkout@{SHA}  # v4\n- uses: ./.github/workflows/a.yml\n{image}"
        self.assertEqual(problems("x.yml", good), [])


if __name__ == "__main__":
    unittest.main()
