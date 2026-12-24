"""Unit tests for the live site check, against a small server that answers right or wrong on purpose."""

from __future__ import annotations

import asyncio
import contextlib
import io
import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import live_smoke.__main__ as smoke
from live_smoke import check
from live_smoke.rules import MEMBER, RULES, Rule

ASSET = "/_next/static/chunks/a.js"


def right(rule: Rule) -> tuple[int, dict[str, str], str]:
    body = json.dumps(dict.fromkeys(rule.healthy, True)) if rule.healthy else f'{rule.has} <script src="{ASSET}">'
    return rule.status, {**dict.fromkeys(rule.headers, "x"), **({"location": rule.to} if rule.to else {})}, body


class SmokeTests(unittest.TestCase):
    def setUp(self):
        self.answers = {(r.host, r.path): right(r) for r in RULES} | {(MEMBER, ASSET): (200, {}, "")}
        answers = self.answers

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                status, headers, body = answers.get((self.headers["Host"], self.path), (404, {}, ""))
                self.send_response(status)
                for name, value in headers.items():
                    self.send_header(name, value)
                self.send_header("content-length", str(len(body.encode())))
                self.end_headers()
                self.wfile.write(body.encode())

            def log_message(self, *_args):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def run_all(self) -> tuple[int, str]:
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = asyncio.run(smoke.run(f"http://127.0.0.1:{self.server.server_port}"))
        return code, out.getvalue()

    def test_a_good_site_passes(self):
        code, out = self.run_all()
        self.assertEqual(code, 0, out)

    def test_every_rule_can_fail(self):
        for rule in RULES:
            with self.subTest(rule.host + rule.path):
                kept = self.answers[(rule.host, rule.path)]
                self.answers[(rule.host, rule.path)] = (500, {}, "")
                code, out = self.run_all()
                self.answers[(rule.host, rule.path)] = kept
                self.assertEqual(code, 1)
                self.assertIn(f"{rule.host}{rule.path}: {rule.why}\n       status 500", out)

    def test_member_data_left_open_fails(self):
        self.answers[(MEMBER, "/api/events")] = (200, {}, "[]")
        self.assertEqual(self.run_all()[0], 1)

    def test_a_sick_database_fails(self):
        self.answers[(MEMBER, "/api/health")] = (200, {}, json.dumps({"ok": False, "db": False}))
        self.assertIn("db is not healthy", self.run_all()[1])

    def test_a_missing_script_fails(self):
        del self.answers[(MEMBER, ASSET)]
        self.assertEqual(self.run_all()[0], 1)

    def test_a_page_that_names_no_files_fails(self):
        status, headers, _ = self.answers[(MEMBER, "/")]
        self.answers[(MEMBER, "/")] = (status, headers, "<h1>")
        self.assertEqual(self.run_all()[0], 1)

    def test_no_answer_fails(self):
        with mock.patch.object(check, "fetch", side_effect=ConnectionError("no answer")), \
             mock.patch.object(smoke, "fetch", side_effect=ConnectionError("no answer")):
            self.assertEqual(self.run_all()[0], 1)

    def test_every_live_address_is_one_the_app_serves(self):
        hosts = (Path(__file__).resolve().parents[1] / "web" / "src" / "core" / "hosts.ts").read_text()
        for host in {rule.host for rule in RULES}:
            self.assertIn(f'"{host}"', hosts)


if __name__ == "__main__":
    unittest.main()
