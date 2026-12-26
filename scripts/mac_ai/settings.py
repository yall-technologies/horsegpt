"""Settings of the Mac's AI door. Every value can be changed with an environment variable of the same name."""

import os
from pathlib import Path


def number(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


PORT = number("MAC_AI_PORT", 8020)
MODEL_NAME = os.environ.get("MAC_AI_MODEL_NAME", "ornith-1.5-122b")  # the only model name the door knows
MODEL_URL = os.environ.get("MAC_AI_MODEL_URL", "http://127.0.0.1:8023")  # the model program, this Mac only
THINK_FIRST = number("MAC_AI_THINK_FIRST", 1)  # 0: the model answers without hidden thinking, which is faster
SEARCH_URL = os.environ.get("MAC_AI_SEARCH_URL", "http://127.0.0.1:8022")  # SearXNG, this Mac only
KEY_FILE = Path(os.environ.get("MAC_AI_KEY_FILE", Path.home() / ".horsegpt-mac-ai" / "key"))
AT_ONCE = number("MAC_AI_AT_ONCE", 6)  # answers being written at the same time; more are told to try elsewhere
CALLERS_AT_ONCE = number("MAC_AI_CALLERS_AT_ONCE", 64)  # with or without the key; more are hung up on
SEARCHES_AT_ONCE = number("MAC_AI_SEARCHES_AT_ONCE", 8)
MAX_BODY_BYTES = number("MAC_AI_MAX_BODY_BYTES", 8_000_000)
MAX_ANSWER_TOKENS = number("MAC_AI_MAX_ANSWER_TOKENS", 16_000)
JOB_WAIT_SECONDS = number("MAC_AI_JOB_WAIT_SECONDS", 30)  # how long a background job waits for a quiet moment
MODEL_WAIT_SECONDS = number("MAC_AI_MODEL_WAIT_SECONDS", 120)
PAGE_WAIT_SECONDS = number("MAC_AI_PAGE_WAIT_SECONDS", 5)
MAX_PAGE_BYTES = number("MAC_AI_MAX_PAGE_BYTES", 2_000_000)
MAX_PAGE_CHARS = number("MAC_AI_MAX_PAGE_CHARS", 2_500)  # the parts of a page that fit the question best
MAX_RESULTS = number("MAC_AI_MAX_RESULTS", 10)
MAX_QUERY_CHARS = 400
