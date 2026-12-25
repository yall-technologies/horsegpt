"""Save results pages once each, gzipped, in a folder, with a pages.txt that load.py reads. It goes on where it stopped.

Usage: python pull.py folder urls.txt
"""

import concurrent.futures
import gzip
import re
import sys
import time
from pathlib import Path

import requests
import whole

AGENT = "results-reader/1.0"
AT_ONCE = 4
PAUSE_S = 1
WAIT_S = 20
TRIES = 3
TIMEOUT_S = 90
STYLE = re.compile(r"<style.*?</style>", re.S)


def post(site, page, url, params, form):
    """What the page itself sends when someone asks for more rows."""
    got = site.post(url, params=params, data=form, timeout=TIMEOUT_S, headers={"Referer": page})
    got.raise_for_status()
    return got.text


def fetch(url):
    """One page's HTML without its styles, or None when the site won't give it after a few tries.
    A day-old copy can carry a key that no longer opens the long tables, so a second try asks for a new copy."""
    for attempt in range(1, TRIES + 1):
        try:
            with requests.Session() as site:
                site.headers["User-Agent"] = AGENT
                got = site.get(url, params={"fresh": time.time_ns()} if attempt > 1 else None, timeout=TIMEOUT_S)
                got.raise_for_status()
                return STYLE.sub("", whole.whole(got.text, lambda *ask: post(site, url, *ask)))
        except (requests.RequestException, ValueError) as err:
            print("try", attempt, url, type(err).__name__, file=sys.stderr)
            time.sleep(WAIT_S * attempt)
    return None


def save(folder, url):
    """'file url' once the page is in the folder; None when it could not be read."""
    path = folder / (url.rstrip("/").rsplit("/", 1)[-1] + ".gz")
    if not path.exists():
        text = fetch(url)
        if text is None:
            return None
        part = path.with_suffix(".part")
        part.write_bytes(gzip.compress(text.encode()))
        part.rename(path)
        time.sleep(PAUSE_S)
    return f"{path.name} {url}"


def main(folder, urls):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    wanted = [u for u in Path(urls).read_text().split() if u]
    with concurrent.futures.ThreadPoolExecutor(AT_ONCE) as pool:
        saved = [s for s in pool.map(lambda u: save(folder, u), wanted) if s]
    listed = folder / "pages.txt"
    earlier = listed.read_text().splitlines() if listed.exists() else []
    listed.write_text("\n".join(dict.fromkeys([*earlier, *saved])) + "\n")
    print(f"{len(saved)} of {len(wanted)} pages saved", file=sys.stderr)
    if len(saved) < len(wanted):
        sys.exit("some pages could not be read: run it again")


if __name__ == "__main__":
    main(*sys.argv[1:3])
