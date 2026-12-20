"""Read one rule page and reduce it to a stable fingerprint: visible text for web pages, bytes for files."""

import hashlib
import html
import re

import requests

AGENT = "Mozilla/5.0 (compatible; rulebook-watch/1.0)"
TIMEOUT_SECONDS = 30
EXCERPT_CHARS = 500
DROP = re.compile(r"<(script|style|noscript|svg)\b.*?</\1>", re.IGNORECASE | re.DOTALL)
TAGS = re.compile(r"<[^>]+>")
SPACE = re.compile(r"\s+")


def visible_text(body):
    """The words a person sees on a web page, with spacing made uniform."""
    text = TAGS.sub(" ", DROP.sub(" ", body))
    return SPACE.sub(" ", html.unescape(text)).strip()


def fetch(url):
    """Returns (http_status, content_hash, text_bytes, excerpt); status 0 means the site did not answer."""
    try:
        response = requests.get(url, headers={"User-Agent": AGENT}, timeout=TIMEOUT_SECONDS)
    except requests.RequestException as err:
        return 0, None, 0, str(err)[:EXCERPT_CHARS]
    if response.status_code >= 400:
        return response.status_code, None, 0, ""
    kind = response.headers.get("content-type", "").split(";")[0].strip().lower()
    if kind in ("text/html", "application/xhtml+xml", "text/plain", ""):
        text = visible_text(response.text)
        return response.status_code, hashlib.sha256(text.encode()).hexdigest(), len(text), text[:EXCERPT_CHARS]
    raw = response.content
    return response.status_code, hashlib.sha256(raw).hexdigest(), len(raw), kind
