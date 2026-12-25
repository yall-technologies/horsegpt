"""Files a pull writes: a downloaded file appears whole or not at all, and a half-written last line is dropped."""

import json
import os


def save(path, content):
    """Write bytes to `path` under a temporary name first, so a cut download never passes for the real file."""
    part = f"{path}.part"
    with open(part, "wb") as fh:
        fh.write(content)
    os.replace(part, path)


def read(path, url, get, parse):
    """parse(path), downloading the file with get(url) first when we don't have it. One that can't be read is not
    kept: a busy site can answer with a page instead of the file, and the next run must fetch it again."""
    if not os.path.exists(path):
        save(path, get(url).content)
    try:
        return parse(path)
    except Exception:
        os.remove(path)
        raise


def trim(path):
    """Drop what follows the last finished line: a pull killed while writing leaves half a line."""
    if not os.path.exists(path):
        return
    with open(path, "rb+") as fh:
        fh.truncate(fh.read().rfind(b"\n") + 1)


def held(path, key):
    """The set of key(record) for every record already in a JSON-lines pull file."""
    trim(path)
    if not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as fh:
        return {key(json.loads(line)) for line in fh if line.strip()}
