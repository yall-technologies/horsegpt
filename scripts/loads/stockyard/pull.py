"""Pull finished Stockyard Events shows not yet held to a JSON-lines file, one show per line. Resumable.

Usage: python pull.py out.jsonl
"""
import datetime
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import db
import pulls
import settled


def main(out_path):
    done = pulls.held(out_path, lambda rec: rec["slug"]) | set(db.held("raw.stockyard_shows_pull", "slug", "row_count"))
    today, slugs = datetime.datetime.now(datetime.UTC).date(), client.past_shows()
    if not slugs:
        raise SystemExit("the site lists no finished shows: it has changed")
    with open(out_path, "a", encoding="utf-8") as out:
        for slug in slugs:
            if slug in done:
                continue
            try:
                show = client.show(slug, today)
            except Exception as err:  # keep going; the show is tried again on the next run
                if "BLOCKED" in str(err):
                    raise
                print(f"skip show {slug}: {err}", file=sys.stderr, flush=True)
                continue
            over_on = show["end_date"] and show["end_date"] + settled.WAIT
            if not show["rows"] or not settled.wanted(over_on, today):
                continue
            show |= {"slug": slug, "source_url": f"{client.BASE}/{slug}?tab=results",
                     "pulled_at": datetime.datetime.now(datetime.UTC).isoformat()}
            out.write(json.dumps(show, default=str) + "\n")
            out.flush()
            print(slug, show["start_date"], len(show["rows"]), flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
