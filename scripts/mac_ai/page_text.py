"""Turns a web page into the text worth reading: the article, lists and tables, without menus, ads or code.
Uses trafilatura (github.com/adbar/trafilatura, Apache-2.0)."""

import trafilatura


def page_text(html: str, max_chars: int) -> str:
    text = trafilatura.extract(html, include_tables=True, include_comments=False, favor_recall=True) or ""
    return text[:max_chars]
