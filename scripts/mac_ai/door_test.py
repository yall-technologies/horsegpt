#!/usr/bin/env python3
"""Tests the Mac's AI door with a pretend model and a pretend search. Run: python3 scripts/mac_ai/door_test.py"""

import contextlib
import json
import socket
import threading
import time
import unittest
import unittest.mock
from http.client import HTTPConnection, HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import door
import search
import settings
from best_parts import best_parts
from page_text import page_text
from public_page import PageRefused, public_address, read_page
from two_parts import SPLIT, two_parts


KEY = "k" * 40
seen: list[dict] = []
hold = threading.Event()


class Pretend(BaseHTTPRequestHandler):
    def do_POST(self) -> None:
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        seen.append(body)
        if body["messages"] == "wait":
            hold.wait(5)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        with contextlib.suppress(OSError):
            self.wfile.write(b"data: one\n\n")
        if body["messages"] == "wait after the first words":
            hold.wait(5)
        with contextlib.suppress(OSError):  # the door hangs up when the asker has left
            self.wfile.write(b"data: [DONE]\n\n")

    def do_GET(self) -> None:
        self.send_response(200)
        self.end_headers()
        if "refused" in self.path:
            self.wfile.write(b'{"results": [], "unresponsive_engines": [["google", "too many requests"]]}')
            return
        self.wfile.write(
            json.dumps(
                {
                    "results": [
                        {"title": "Home", "url": "http://127.0.0.1/", "content": "snippet"},
                        {"url": "file:///etc/hosts"},
                    ]
                }
            ).encode()
        )

    def log_message(self, *_: object) -> None: ...


def serve(handler: type, kind: type = ThreadingHTTPServer) -> int:
    server = kind(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server.server_address[1]


settings.MODEL_URL = settings.SEARCH_URL = f"http://127.0.0.1:{serve(Pretend)}"
door.Door.key = KEY
PORT = serve(door.Door, door.DoorServer)


def ask(path: str, body: object = None, key: str = KEY, method: str = "POST") -> tuple[int, bytes]:
    link = HTTPConnection("127.0.0.1", PORT, timeout=10)
    link.request(method, path, None if body is None else json.dumps(body), {"Authorization": f"Bearer {key}"})
    reply = link.getresponse()
    return reply.status, reply.read()


NO_THINKING = {"chat_template_kwargs": {"enable_thinking": False}}  # only when nobody watches it being written
CHAT = {"model": settings.MODEL_NAME, "messages": []}
QUESTION = {**CHAT, "stream": True}  # somebody is watching it being written


class DoorTest(unittest.TestCase):
    def test_no_key_or_wrong_key_gets_nothing(self) -> None:
        for path in ("/v1/chat/completions", "/api/web_search", "/v1/models", "/"):
            self.assertEqual(ask(path, CHAT, key="wrong")[0], 401)
            self.assertEqual(ask(path, CHAT, key="")[0], 401)

    def test_only_the_three_jobs(self) -> None:
        for path in ("/", "/v1/completions", "/api/pull", "/v1/chat/completions/../models", "/health"):
            self.assertEqual(ask(path, CHAT)[0], 404)
        self.assertEqual(ask("/v1/models", method="GET")[0], 200)
        self.assertEqual(ask("/v1/chat/completions", method="GET")[0], 404)

    def test_answer_comes_through_with_only_allowed_fields(self) -> None:
        status, data = ask(
            "/v1/chat/completions",
            {**CHAT, "adapters": "/etc", "draft_model": "x", "max_tokens": 10**9, "temperature": 0.2},
        )
        self.assertEqual((status, data), (200, b"data: one\n\ndata: [DONE]\n\n"))
        self.assertEqual(
            seen[-1],
            {
                "messages": [],
                "temperature": 0.2,
                "model": "default_model",
                "max_tokens": settings.MAX_ANSWER_TOKENS,
                **NO_THINKING,
            },
        )

    def test_the_app_can_ask_for_one_round_without_thinking(self) -> None:
        asked = door.model_request({**QUESTION, "stream": True, "reasoning_effort": "none"})
        self.assertEqual(asked["chat_template_kwargs"], {"enable_thinking": False})
        self.assertNotIn("reasoning_effort", asked)
        self.assertNotIn("chat_template_kwargs", door.model_request({**QUESTION, "stream": True}))

    def test_thinking_first_can_be_switched_off(self) -> None:
        self.assertNotIn("chat_template_kwargs", door.model_request(QUESTION))
        with unittest.mock.patch.object(settings, "THINK_FIRST", 0):
            self.assertEqual(door.model_request(QUESTION)["chat_template_kwargs"], {"enable_thinking": False})

    def test_another_model_is_refused(self) -> None:
        before = len(seen)
        self.assertEqual(ask("/v1/chat/completions", {**CHAT, "model": "someone/else"})[0], 404)
        self.assertEqual(len(seen), before)

    def test_callers_who_say_nothing_cant_fill_the_door(self) -> None:
        quiet = [socket.create_connection(("127.0.0.1", PORT)) for _ in range(settings.CALLERS_AT_ONCE)]
        time.sleep(0.3)
        with self.assertRaises((ConnectionError, HTTPException)):
            ask("/v1/models", method="GET")
        for one in quiet:
            one.close()
        time.sleep(0.3)
        self.assertEqual(ask("/v1/models", method="GET")[0], 200)

    def test_bad_requests(self) -> None:
        self.assertEqual(ask("/v1/chat/completions", [1])[0], 400)
        self.assertEqual(ask("/v1/chat/completions")[0], 400)

    def test_one_too_many_is_told_so_and_the_place_comes_back(self) -> None:
        hold.clear()
        waiting = [
            threading.Thread(target=ask, args=("/v1/chat/completions", {**QUESTION, "messages": "wait"}))
            for _ in range(settings.AT_ONCE)
        ]
        before = len(seen)
        for one in waiting:
            one.start()
        while len(seen) < before + settings.AT_ONCE:
            pass
        self.assertEqual(ask("/v1/chat/completions", QUESTION)[0], 429)
        hold.set()
        for one in waiting:
            one.join()
        self.assertEqual(ask("/v1/chat/completions", QUESTION)[0], 200)

    def test_a_place_comes_back_when_the_asker_leaves(self) -> None:
        for when in ("wait", "wait after the first words"):
            with self.subTest(when):
                self.leave_early(when)

    def leave_early(self, when: str) -> None:
        hold.clear()
        before, body = len(seen), json.dumps({**QUESTION, "messages": when})
        head = (
            f"POST /v1/chat/completions HTTP/1.1\r\nAuthorization: Bearer {KEY}\r\nContent-Length: {len(body)}\r\n\r\n"
        )
        askers = [socket.create_connection(("127.0.0.1", PORT)) for _ in range(settings.AT_ONCE)]
        for one in askers:
            one.sendall((head + body).encode())
        while len(seen) < before + settings.AT_ONCE:
            pass
        for one in askers:
            one.close()
        time.sleep(0.3)
        free = [door.answering.acquire(blocking=False) for _ in range(settings.AT_ONCE)]
        for _ in filter(None, free):
            door.answering.release()
        hold.set()
        self.assertTrue(all(free))

    def test_background_work_waits_for_questions(self) -> None:
        hold.clear()
        question = threading.Thread(target=ask, args=("/v1/chat/completions", {**QUESTION, "messages": "wait"}))
        before = len(seen)
        question.start()
        while len(seen) == before:
            pass
        with unittest.mock.patch.object(settings, "JOB_WAIT_SECONDS", 0.2):
            self.assertEqual(ask("/v1/chat/completions", CHAT)[0], 429)
        job = threading.Thread(target=ask, args=("/v1/chat/completions", CHAT))
        job.start()
        time.sleep(0.2)
        self.assertEqual(len(seen), before + 1)  # still waiting, the model has not been asked
        hold.set()
        job.join(5)
        self.assertEqual(len(seen), before + 2)

    def test_background_work_goes_one_at_a_time(self) -> None:
        turns = door.Turns()
        self.assertTrue(turns.job_may_start(0))
        self.assertFalse(turns.job_may_start(0.05))
        turns.job_done()
        self.assertTrue(turns.job_may_start(0))

    def test_the_parts_every_question_shares_come_first(self) -> None:
        system = f"rules{SPLIT}one horse"
        asked = [
            {"role": "user", "content": "old"},
            {"role": "assistant", "content": "ok"},
            {"role": "user", "content": "new"},
        ]
        always, old, _, new = two_parts([{"role": "system", "content": system}, *asked])
        self.assertEqual((always["content"], old["content"]), ("rules", "old"))
        self.assertTrue("one horse" in new["content"] and new["content"].endswith("new"))
        plain = [{"role": "system", "content": "rules"}, {"role": "user", "content": SPLIT}]
        self.assertEqual(two_parts(plain), plain)

    def test_the_app_uses_the_same_line(self) -> None:
        app = (Path(__file__).parents[2] / "web/src/core/ai/question-part.ts").read_text()
        self.assertIn(json.dumps(SPLIT), app)

    def test_search_never_reads_a_private_page(self) -> None:
        status, data = ask("/api/web_search", {"query": "x", "max_results": 5})
        self.assertEqual(
            (status, json.loads(data)),
            (200, {"results": [{"title": "Home", "url": "http://127.0.0.1/", "content": "snippet"}]}),
        )

    def test_a_refused_search_is_not_an_empty_one(self) -> None:
        self.assertEqual(ask("/api/web_search", {"query": "refused"})[0], 429)


class PageTest(unittest.TestCase):
    def test_private_addresses_are_refused(self) -> None:
        for host in (
            "127.0.0.1",
            "localhost",
            "10.0.0.1",
            "192.168.1.1",
            "169.254.169.254",
            "100.100.1.1",
            "::1",
            "::ffff:127.0.0.1",
            "2130706433",
        ):
            with self.assertRaises(PageRefused, msg=host):
                public_address(host, 80)

    def test_odd_addresses_are_refused(self) -> None:
        for url in ("file:///etc/hosts", "http://user@example.com/", "http://example.com:8021/", "https:///x"):
            with self.assertRaises(PageRefused, msg=url):
                read_page(url, 1, 100)

    def test_text_without_menus_or_code(self) -> None:
        table = "<table><tr><th>Place</th><th>Time</th></tr><tr><td>1</td><td>14.2</td></tr></table>"
        story = "<p>The sample barrel race ran on Saturday, and forty horses made a clean run &amp; were placed.</p>"
        article = f"<article><h1>Results</h1>{story}{table}</article>"
        html = f"<body><nav>Menu Shop</nav><script>var x</script>{article}</body>"
        text = page_text(html)
        self.assertIn("clean run & were placed", text)
        self.assertIn("14.2", text)
        self.assertNotIn("Menu", text)
        self.assertNotIn("var x", text)

    def test_the_parts_that_fit_the_question_are_kept(self) -> None:
        page = "\n".join(
            ["Sample horse page", *["Nothing to see here at all."] * 50, "Sample Biscuit was foaled in 1987."]
        )
        text = best_parts(page, "what year was Sample Biscuit foaled", 200)
        self.assertTrue(text.startswith("Sample horse page") and text.endswith("foaled in 1987."))
        self.assertLessEqual(len(text), 200)
        self.assertEqual(best_parts("short", "x", 200), "short")

    def test_search_module_keeps_order(self) -> None:
        self.assertEqual(len(search.find("x")), 2)


if __name__ == "__main__":
    unittest.main()
