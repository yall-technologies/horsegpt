#!/usr/bin/env python3
"""Proves a cut download or a half-written line can't stick, and that every skipped page is counted.
Usage: python3 scripts/loads/pipeline/pulls_test.py (no database or network needed)"""

import contextlib
import datetime
import importlib.util
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import health
import pulls
import runbook

LOADS = Path(__file__).resolve().parent.parent


def site_pull(site, client):
    """The site's own pull.py with a stand-in for its client."""
    spec = importlib.util.spec_from_file_location(f"{site}_pull", LOADS / site / "pull.py")
    module = importlib.util.module_from_spec(spec)
    with mock.patch.dict(sys.modules, client=client):
        spec.loader.exec_module(module)
    return module


def run(module, *args):
    """Run a pull; returns (error raised or None, stdout, stderr)."""
    out, err, raised = io.StringIO(), io.StringIO(), None
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        try:
            module.main(*args)
        except Exception as error:
            raised = error
    return raised, out.getvalue(), err.getvalue()


def refuse(message):
    def fail(*_args):
        raise RuntimeError(message)
    return fail


class FilesTest(unittest.TestCase):
    def test_a_half_written_last_line_is_dropped(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp, "x.pull")
            path.write_text('{"id": 1}\n{"id": 2}\n{"id": 3, "na', encoding="utf-8")
            self.assertEqual(pulls.held(path, lambda rec: rec["id"]), {1, 2})
            self.assertEqual(path.read_text(encoding="utf-8"), '{"id": 1}\n{"id": 2}\n')

    def test_a_first_line_cut_short_leaves_an_empty_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp, "x.pull")
            path.write_text('{"id": 1', encoding="utf-8")
            self.assertEqual(pulls.held(path, lambda rec: rec["id"]), set())

    def test_a_cut_save_leaves_no_file_behind(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "a.pdf")
            with mock.patch("pulls.os.replace", side_effect=OSError("cut")), self.assertRaises(OSError):
                pulls.save(path, b"half")
            self.assertFalse(os.path.exists(path))
            pulls.save(path, b"whole")
            self.assertEqual(Path(path).read_bytes(), b"whole")


class SkipsTest(unittest.TestCase):
    def apra(self, tmp, get):
        media = [{"id": i, "source_url": f"u{i}", "date": "2026-01-01", "title": {"rendered": "t"}} for i in range(4)]
        client = SimpleNamespace(result_pdfs=lambda: media, get=get, rows=lambda _text: [{"name": "Ann"}],
                                 pdf_text=lambda path: Path(path).read_text(encoding="utf-8"))
        return run(site_pull("apra", client), os.path.join(tmp, "apra.pull"))

    def test_a_failed_pdf_is_read_on_the_next_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.apra(tmp, refuse("cut"))
            _, out, err = self.apra(tmp, lambda _url: SimpleNamespace(content=b"text"))
            self.assertEqual((len(out.split()), err), (4, ""))

    def test_a_busy_page_saved_as_a_pdf_is_fetched_again(self):
        def pdf_text(path):
            text = Path(path).read_text(encoding="utf-8")
            return text if text != "busy" else refuse("not a PDF")()
        for site, args in (("apra", ()), ("ewu", ("2026",))):
            media = [{"id": 1, "source_url": "s/u1", "date": "2026-01-01", "title": {"rendered": "t"}}]
            with tempfile.TemporaryDirectory() as tmp:
                for content, skipped in ((b"busy", 1), (b"text", 0)):
                    client = SimpleNamespace(
                        result_pdfs=lambda *year, m=media: ["s/u1"] if year else m, rows=lambda _text: [],
                        pdf_text=pdf_text, get=lambda _url, c=content: SimpleNamespace(content=c))
                    _, _, err = run(site_pull(site, client), os.path.join(tmp, "x.pull"), *args)
                    self.assertEqual(len(health.SKIP_LINE.findall(err)), skipped, (site, content))

    def test_three_of_four_skipped_raises_an_alert(self):
        def get(url):
            return SimpleNamespace(content=b"text") if url == "u0" else refuse("cut")()
        with tempfile.TemporaryDirectory() as tmp:
            _, out, err = self.apra(tmp, get)
            found, rows, skipped = health.from_pull(runbook.load("apra"), os.path.join(tmp, "apra.pull"), out, err, {})
        self.assertEqual((rows, skipped), (1, 3))
        self.assertIn("pages_skipped", [kind for kind, _ in found])

    def test_a_blocked_year_is_named(self):
        with tempfile.TemporaryDirectory() as tmp:
            client = SimpleNamespace(result_pdfs=refuse("BLOCKED: 403 x"))
            raised, _, err = run(site_pull("ewu", client), os.path.join(tmp, "ewu.pull"), "2026")
        self.assertIn("BLOCKED", str(raised))
        self.assertIn("skip year 2026", err)

    def test_a_skipped_race_is_counted(self):
        client = SimpleNamespace(SITE="s", meetings=lambda _day: ["/fr/courses/reunion/20260101/1"], race=refuse("cut"),
                                 races=lambda _path: {"races": ["/r1"], "meeting_url": "m", "venue": "v"})
        with tempfile.TemporaryDirectory() as tmp:
            _, _, err = run(site_pull("france_galop", client), os.path.join(tmp, "f.pull"))
        self.assertEqual(len(health.SKIP_LINE.findall(err)), 1)

    def test_one_bad_detail_page_does_not_end_the_pull(self):
        def details(event_id):
            return {"event_id": event_id} if event_id == "a" else refuse("cut")()
        client = SimpleNamespace(list_event_ids=lambda: ["a", "b"], get_event_details=details,
                                 get_event=lambda i: {"event_id": i, "classes": [], "entries": [], "runs": []})
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "b.json")
            raised, _, err = run(site_pull("barrelentrypro", client), path)
            got = json.loads(Path(path).read_text(encoding="utf-8"))["events"]
        self.assertIsNone(raised)
        self.assertEqual(([e["event_id"] for e in got], len(health.SKIP_LINE.findall(err))), (["a"], 1))


class HeldShowsTest(unittest.TestCase):
    def test_sgp_reads_only_new_shows_and_ones_read_too_early(self):
        module = site_pull("sgp_events", SimpleNamespace())
        after, early = datetime.date(2026, 1, 9), datetime.date(2026, 1, 3)
        held = {"held": (after, True), "early": (early, True), "empty": (after, False)}
        shows = [{"event_id": i, "list_date": "01/02/2026"} for i in ("held", "early", "empty", "new", "done")]
        for today, names in ((datetime.date(2026, 1, 10), ["early", "empty", "new"]),
                             (datetime.date(2026, 3, 1), ["early", "new"])):  # an empty one is given up after a month
            self.assertEqual([s["event_id"] for s in shows if module.wanted(s, {"done"}, held, today)], names)

    def test_an_sgp_list_with_no_shows_is_an_error(self):
        module = site_pull("sgp_events", SimpleNamespace(list_events=lambda _year: []))
        with mock.patch.object(module, "finished", return_value={}), self.assertRaises(SystemExit):
            module.main("unused.pull", [2026])


class StartTest(unittest.TestCase):
    def test_a_pull_too_long_to_ever_start_is_refused(self):
        with mock.patch.object(runbook, "LONGEST_WHOLE", 10):
            self.assertTrue(any("never starts" in p for p in runbook.problems("wpra_events")))


if __name__ == "__main__":
    unittest.main()
