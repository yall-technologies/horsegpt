#!/usr/bin/env python3
"""The one door to the AI on this Mac. It listens on this Mac only; a tunnel the owner turns on is what reaches it.

It asks for the key on every request and answers three things and nothing else: write an answer, list the model, search
the web. It keeps no questions or answers and logs only the time, the job, the result and the seconds.
Run: python3 scripts/mac_ai/door.py"""

import hmac
import json
import threading
import time
from http.client import HTTPConnection, HTTPResponse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

import settings
from search import SearchRefused, web_search
from turns import Turns
from two_parts import two_parts
from while_asked import while_asked

# What an answer request may hold. Anything else (a file path, an adapter) never reaches the model program.
ALLOWED = {
    "messages",
    "tools",
    "tool_choice",
    "stream",
    "stream_options",
    "temperature",
    "top_p",
    "max_tokens",
    "stop",
    "response_format",
}
answering = threading.BoundedSemaphore(settings.AT_ONCE)
turns = Turns()
searching = threading.BoundedSemaphore(settings.SEARCHES_AT_ONCE)


def note(*words: object) -> None:
    print(" ".join(map(str, (time.strftime("%Y-%m-%d %H:%M:%S"), *words))) + "\n", end="", flush=True)


def model_request(body: dict) -> dict:
    if body.get("model") != settings.MODEL_NAME:
        raise LookupError("model not found")
    kept = {name: value for name, value in body.items() if name in ALLOWED}
    asked = body.get("max_tokens") or body.get("max_completion_tokens") or settings.MAX_ANSWER_TOKENS
    kept["messages"] = two_parts(body.get("messages"))
    # No hidden thinking first for a background job, such as pulling facts out of pages, or when the app says so.
    if not (body.get("stream") and settings.THINK_FIRST) or body.get("reasoning_effort") == "none":
        kept["chat_template_kwargs"] = {"enable_thinking": False}
    return {**kept, "model": "default_model", "max_tokens": min(int(asked), settings.MAX_ANSWER_TOKENS)}


class Door(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version, sys_version = "door", ""
    timeout = 30
    key = ""

    def do_GET(self) -> None:
        self.answer({"/v1/models": self.models})

    def do_POST(self) -> None:
        self.answer({"/v1/chat/completions": self.chat, "/api/web_search": self.search})

    def answer(self, jobs: dict) -> None:
        start, self.result = time.time(), 0
        self.close_connection = True
        job = jobs.get(self.path)
        try:
            if not hmac.compare_digest(self.headers.get("Authorization", "").encode(), f"Bearer {self.key}".encode()):
                self.reply(401, {"error": "unauthorized"})
            elif job is None:
                self.reply(404, {"error": "not found"})
            else:
                job()
        except (BrokenPipeError, ConnectionResetError):
            self.result = self.result or 499
        except LookupError as error:
            self.reply(404, {"error": str(error)})
        except (ValueError, TypeError, AttributeError):
            self.reply(400, {"error": "bad request"})
        except Exception as error:  # say which kind went wrong, never what was asked
            note("error", type(error).__name__)
            if not self.result:
                self.reply(502, {"error": "the AI on this machine did not answer"})
        note(self.path if job else "other", self.result, f"{time.time() - start:.1f}s")

    def reply(self, status: int, body: dict) -> None:
        data = json.dumps(body).encode()
        self.result = status
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(data)

    def body(self) -> dict:
        size = int(self.headers.get("Content-Length", ""))
        if not 0 < size <= settings.MAX_BODY_BYTES:
            raise ValueError("size")
        return dict(json.loads(self.rfile.read(size)))

    def models(self) -> None:
        self.reply(200, {"object": "list", "data": [{"id": settings.MODEL_NAME, "object": "model"}]})

    def search(self) -> None:
        body = self.body()
        query = str(body["query"]).strip()[: settings.MAX_QUERY_CHARS]
        wanted = max(1, min(int(body.get("max_results") or 5), settings.MAX_RESULTS))
        self.if_free(searching, lambda: self.found(query, wanted))

    def found(self, query: str, wanted: int) -> None:
        try:
            self.reply(200, web_search(query, wanted))
        except SearchRefused:
            self.reply(429, {"error": "too many searches"})

    def chat(self) -> None:
        body = self.body()
        asked = json.dumps(model_request(body)).encode()
        self.if_free(answering, lambda: self.question(asked)) if body.get("stream") else self.job(asked)

    def question(self, asked: bytes) -> None:
        with turns.question():
            self.pass_on(asked)

    def job(self, asked: bytes) -> None:
        if not turns.job_may_start(settings.JOB_WAIT_SECONDS):
            return self.reply(429, {"error": "busy with questions"})
        try:
            self.pass_on(asked)
        finally:
            turns.job_done()

    def if_free(self, places: threading.BoundedSemaphore, job) -> None:
        if not places.acquire(blocking=False):
            return self.reply(429, {"error": "too many at once"})
        try:
            job()
        finally:
            places.release()

    def pass_on(self, asked: bytes) -> None:
        """Sends the request to the model program and hands each piece on as it is written."""
        to = urlsplit(settings.MODEL_URL)
        link = HTTPConnection(to.hostname or "", to.port, timeout=settings.MODEL_WAIT_SECONDS)
        try:
            link.request("POST", "/v1/chat/completions", asked, {"Content-Type": "application/json"})
            with while_asked(self.connection, link.sock):
                self.write_out(link.getresponse())
        finally:
            link.close()  # when the reader leaves, the model program stops writing too

    def write_out(self, reply: HTTPResponse) -> None:
        self.result = reply.status
        self.send_response(reply.status)
        self.send_header("Content-Type", reply.getheader("Content-Type", "application/json"))
        self.send_header("Connection", "close")
        self.end_headers()
        while piece := reply.read1(65536):
            self.wfile.write(piece)
            self.wfile.flush()

    def log_message(self, *_: object) -> None:
        """The door writes its own line, without addresses."""


class DoorServer(ThreadingHTTPServer):
    """One thread for each caller, up to a limit, so callers without the key can't use the machine up."""

    daemon_threads = True
    places = threading.BoundedSemaphore(settings.CALLERS_AT_ONCE)

    def process_request(self, request, client_address) -> None:
        if self.places.acquire(blocking=False):
            super().process_request(request, client_address)
        else:
            self.shutdown_request(request)

    def process_request_thread(self, request, client_address) -> None:
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.places.release()


def main() -> None:
    Door.key = settings.KEY_FILE.read_text().strip()
    if len(Door.key) < 32:
        raise SystemExit("The key file is missing or too short.")
    server = DoorServer(("127.0.0.1", settings.PORT), Door)
    print(f"door open on this Mac only, port {settings.PORT}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
