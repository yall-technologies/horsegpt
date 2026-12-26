"""Web search on this Mac, free: SearXNG finds the pages, then each page is read. Answers in the same shape as Ollama's
web search ({"results": [{"title", "url", "content"}]}), so the app needs no second way to search."""

import json
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from urllib.parse import urlencode, urlsplit

import settings
from best_parts import best_parts
from page_text import page_text
from public_page import read_page

SHORT_PAGE = 200  # letters; a page with less text than this is a wall or a loader, so the search snippet is kept


class SearchRefused(Exception):
    """The search sites turned this Mac away, which is not the same as finding nothing."""


def find(query: str) -> list[dict]:
    asked = urlencode({"q": query, "format": "json", "language": "en-US", "safesearch": 1})
    to = urlsplit(settings.SEARCH_URL)
    link = HTTPConnection(to.hostname or "", to.port, timeout=settings.PAGE_WAIT_SECONDS * 2)
    try:
        link.request("GET", f"/search?{asked}")
        found = json.load(link.getresponse())
    finally:
        link.close()
    if not found.get("results") and found.get("unresponsive_engines"):
        raise SearchRefused
    return found.get("results", [])


def with_text(hit: dict, query: str) -> dict:
    snippet = str(hit.get("content") or "")
    try:
        html = read_page(hit["url"], settings.PAGE_WAIT_SECONDS, settings.MAX_PAGE_BYTES)
        text = best_parts(page_text(html), query, settings.MAX_PAGE_CHARS)
    except Exception:  # one page that can't be read never stops the others
        text = ""
    content = f"{snippet}\n{text}".strip() if len(text) >= SHORT_PAGE else snippet
    return {"title": str(hit.get("title") or hit["url"]), "url": hit["url"], "content": content}


def web_search(query: str, wanted: int) -> dict:
    hits = [hit for hit in find(query) if str(hit.get("url", "")).startswith(("http://", "https://"))][:wanted]
    if not hits:
        return {"results": []}
    with ThreadPoolExecutor(len(hits)) as readers:
        return {"results": [hit for hit in readers.map(lambda one: with_text(one, query), hits) if hit["content"]]}
