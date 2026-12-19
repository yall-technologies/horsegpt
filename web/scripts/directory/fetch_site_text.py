#!/usr/bin/env python3
"""Fetch the home page text of every directory listing that has a website (HorseGPT, 2026-12-16).

Plain script, no AI. One polite visit per site: robots.txt is checked first, then the home page (one request,
10 s timeout, 2 MB cap). Keeps the page title, meta description and the first 6,000 characters of visible text.
Input: listings.csv (export.sql). Output: sitetext.jsonl (one line per listing, appended; re-running skips done rows).
Usage: python3 fetch_site_text.py listings.csv sitetext.jsonl [threads]
Stop early: touch STOP in the working folder.
"""

import csv
import json
import os
import re
import sys
import threading
import html
import queue
import time
import urllib.request
import urllib.robotparser
import urllib.parse
from html.parser import HTMLParser

csv.field_size_limit(10**9)
UA = "Mozilla/5.0 (compatible; HorseGPTDirectoryBot/1.0; business listing check)"
SKIP_HOSTS = re.compile(
    r"(facebook|instagram|twitter|x\.com|tiktok|youtube|linkedin|yelp|google|godaddysites|wixsite\.com/$)", re.I
)


class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.skip, self.title, self.meta, self._t = [], 0, "", "", False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "svg", "nav", "footer"):
            self.skip += 1
        if tag == "title":
            self._t = True
        if tag == "meta":
            a = dict(attrs)
            if (a.get("name") or a.get("property") or "").lower() in ("description", "og:description") and a.get(
                "content"
            ):
                self.meta = self.meta or a["content"][:500]

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "svg", "nav", "footer") and self.skip:
            self.skip -= 1
        if tag == "title":
            self._t = False

    def handle_data(self, d):
        if self._t:
            self.title += d
        elif not self.skip:
            d = d.strip()
            if d:
                self.out.append(d)


def web_only_opener():
    """Opener that can only speak http and https (no file:, ftp: or data: handlers), sending our User-Agent."""
    o = urllib.request.OpenerDirector()
    for h in (
        urllib.request.HTTPHandler,
        urllib.request.HTTPSHandler,
        urllib.request.HTTPRedirectHandler,
        urllib.request.HTTPDefaultErrorHandler,
        urllib.request.HTTPErrorProcessor,
    ):
        o.add_handler(h())
    o.addheaders = [("User-Agent", UA), ("Accept", "text/html")]
    return o


OPENER = web_only_opener()


def fetch(url):
    u = urllib.parse.urlsplit(url)
    if u.scheme not in ("http", "https") or not u.netloc or SKIP_HOSTS.search(u.netloc):
        return {"status": "skipped"}
    base = f"{u.scheme}://{u.netloc}"
    rp = urllib.robotparser.RobotFileParser()
    try:
        with OPENER.open(base + "/robots.txt", timeout=8) as r:
            rp.parse(r.read(200_000).decode("utf-8", "ignore").splitlines())
        if not rp.can_fetch(UA, url):
            return {"status": "robots_no"}
    except (OSError, ValueError) as e:  # no robots.txt = allowed
        print("robots.txt not read for", base, "-", e, file=sys.stderr)
    with OPENER.open(url, timeout=10) as r:
        if "html" not in (r.headers.get("Content-Type") or "html"):
            return {"status": "not_html"}
        raw = r.read(2_000_000)
        cs = r.headers.get_content_charset() or "utf-8"
        final = r.geturl()
    p = Text()
    p.feed(raw.decode(cs, "ignore"))
    text = re.sub(r"\s+", " ", " ".join(p.out))[:6000]
    return {
        "status": "ok",
        "final_url": final[:300],
        "title": html.unescape(p.title.strip())[:200],
        "meta": p.meta,
        "text": text,
    }


def main():
    src, out = sys.argv[1], sys.argv[2]
    n_threads = int(sys.argv[3]) if len(sys.argv) > 3 else 24
    done = set()
    if os.path.exists(out):
        for line in open(out):
            try:
                done.add(json.loads(line)["listing_id"])
            except (ValueError, KeyError) as e:
                print("skipped a bad line in", out, "-", e, file=sys.stderr)
    # One visit per web host: chain stores (hundreds of listings on one site) share the answer.
    by_host = {}
    for r in csv.DictReader(open(src, newline="")):
        if r["website"] and r["hidden"] == "f" and r["listing_id"] not in done:
            host = urllib.parse.urlsplit(r["website"]).netloc.lower().removeprefix("www.")
            by_host.setdefault(host, []).append((r["listing_id"], r["website"]))
    q = queue.Queue()
    for items in by_host.values():
        q.put(items)
    total = q.qsize()
    print("hosts to visit:", total, flush=True)
    lock = threading.Lock()
    f = open(out, "a")
    count = [0]

    def work():
        while not os.path.exists("STOP"):
            try:
                items = q.get_nowait()
            except queue.Empty:
                return
            lid, url = items[0]
            try:
                res = fetch(url)
            except Exception as e:
                res = {"status": "error", "error": type(e).__name__ + ": " + str(e)[:120]}
            at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            with lock:
                for lid, u in items:
                    f.write(json.dumps(dict(res, listing_id=lid, url=u, at=at, shared=len(items) > 1)) + "\n")
                f.flush()
                count[0] += 1
                if count[0] % 500 == 0:
                    print(f"{count[0]}/{total}", flush=True)

    ts = [threading.Thread(target=work, daemon=True) for _ in range(n_threads)]
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    print("done", count[0], "of", total, flush=True)


if __name__ == "__main__":
    main()
