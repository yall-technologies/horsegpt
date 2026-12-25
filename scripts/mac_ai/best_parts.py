"""Keeps the parts of a page that fit the question, in the order of the page. The model reads less and answers sooner."""

import re

SHORT_WORD = 3  # letters; "the" and "of" say nothing about the question


def words(text: str) -> set[str]:
    return {word for word in re.findall(r"[\w']+", text.lower()) if len(word) > SHORT_WORD or word.isdigit()}


def best_parts(text: str, query: str, max_chars: int) -> str:
    if len(text) <= max_chars:
        return text
    asked, parts = words(query), [part for part in text.split("\n") if part.strip()]
    # The start of a page says what it is about, so it wins a draw.
    order = sorted(range(len(parts)), key=lambda i: (-len(asked & words(parts[i])), i))
    kept, room = {}, max_chars
    for i in [0, *(i for i in order if i)]:
        if room <= 0:
            break
        kept[i] = parts[i][:room]
        room -= len(kept[i]) + 1
    return "\n".join(kept[i] for i in sorted(kept))
