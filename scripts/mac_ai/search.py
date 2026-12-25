"""Web search on this Mac, free: SearXNG finds the pages, then each page is read. Answers in the same shape as Ollama's
web search ({"results": [{"title", "url", "content"}]}), so the app needs no second way to search."""

import json
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from urllib.parse import urlencode, urlsplit

import settings
from page_text import page_text
from public_page import read_page

SHORT_PAGE = 200  # letters; a page with less text than this is a wall or a loader, so the search snippet is kept


def find(query: str) -> list[dict]:
    asked = urlencode({"q": query, "format": "json", "language": "en-US", "safesearch": 1})
    to = urlsplit(settings.SEARCH_URL)
    link = HTTPConnection(to.hostname or "", to.port, timeout=settings.PAGE_WAIT_SECONDS * 2)
    try:
        link.request("GET", f"/search?{asked}")
        return json.load(link.getresponse()).get("results", [])
    finally:
        link.close()


def with_text(hit: dict) -> dict:
    snippet = str(hit.get("content") or "")
    try:
        html = read_page(hit["url"], settings.PAGE_WAIT_SECONDS, settings.MAX_PAGE_BYTES)
        text = page_text(html, settings.MAX_PAGE_CHARS)
    except Exception:  # one page that can't be read never stops the others
        text = ""
    content = f"{snippet}\n{text}".strip() if len(text) >= SHORT_PAGE else snippet
    return {"title": str(hit.get("title") or hit["url"]), "url": hit["url"], "content": content}


def web_search(query: str, wanted: int) -> dict:
    hits = [hit for hit in find(query) if str(hit.get("url", "")).startswith(("http://", "https://"))][:wanted]
    if not hits:
        return {"results": []}
    with ThreadPoolExecutor(len(hits)) as readers:
        return {"results": [hit for hit in readers.map(with_text, hits) if hit["content"]]}
