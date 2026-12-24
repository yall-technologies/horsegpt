"""Look at the live site the way a signed-out visitor would, after a release. Reads only.

  python3 -m scripts.live_smoke                                  the live site
  python3 -m scripts.live_smoke --via http://127.0.0.1:3000      a test server, asked by the live names

Exit 1 when any promise in rules.py is broken.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import time

from .check import Answer, assets, faults, fetch
from .rules import MEMBER, RULES, Rule


async def look(rule: Rule, via: str) -> tuple[list[str], float, Answer | None]:
    start = time.monotonic()
    try:
        got = await asyncio.to_thread(fetch, rule.host, rule.path, via)
    except ConnectionError as err:
        return [str(err)], time.monotonic() - start, None
    return faults(rule, got), time.monotonic() - start, got


async def run(via: str) -> int:
    found = await asyncio.gather(*(look(rule, via) for rule in RULES))
    results = [(rule, bad, took) for rule, (bad, took, _) in zip(RULES, found, strict=True)]
    front = next(got for rule, (_, _, got) in zip(RULES, found, strict=True) if (rule.host, rule.path) == (MEMBER, "/"))
    files = [Rule(MEMBER, path, 200, "front page file is served") for path in (assets(front) if front else [])]
    if not files:
        files = [Rule(MEMBER, "/", 200, "front page names its files", has="/_next/static/")]
    more = await asyncio.gather(*(look(rule, via) for rule in files))
    results += [(rule, bad, took) for rule, (bad, took, _) in zip(files, more, strict=True)]
    for rule, bad, took in results:
        print(f"{'FAIL' if bad else 'ok  '} {took:5.2f}s {rule.host}{rule.path}: {rule.why}"
              + "".join(f"\n       {line}" for line in bad))
    broken = sum(1 for _, bad, _ in results if bad)
    print(f"live smoke: {len(results)} checks, {broken} broken")
    return 1 if broken else 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--via", default="", help="a test server to send every request to")
    return asyncio.run(run(ap.parse_args().via))


if __name__ == "__main__":
    sys.exit(main())
