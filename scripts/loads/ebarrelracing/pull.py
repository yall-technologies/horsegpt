"""Pull eBarrelRacing results posts not yet held to a JSON-lines file, one show per line. Resumable.

Usage: python pull.py out.jsonl SINCE_DATE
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


def finished():
    """Posts already loaded."""
    if db.run("select to_regclass('raw.ebr_posts_pull') is null;") == ["t"]:
        return set()  # the very first load makes the table
    return {int(post_id) for post_id in db.run("select post_id from raw.ebr_posts_pull;")}


def still_edited(post, now):
    """The site puts a post up before the show and fills it in after; it is done once left alone a while."""
    changed = datetime.datetime.fromisoformat(post["modified_gmt"]).replace(tzinfo=datetime.UTC)
    return now - changed < datetime.timedelta(days=settled.SETTLE_DAYS)


def main(out_path, since):
    done = pulls.held(out_path, lambda rec: rec["post_id"]) | finished()
    now, seen = datetime.datetime.now(datetime.UTC), 0
    with open(out_path, "a", encoding="utf-8") as out:
        for post in client.posts(since):
            seen += 1
            if post["id"] in done or still_edited(post, now):
                continue
            title = client.text(post["title"]["rendered"])
            try:
                rows = client.runs(post["content"]["rendered"])
            except ValueError as err:
                print(f"skip {post['id']} {title}: {err}", file=sys.stderr, flush=True)
                continue
            if not rows:  # a draw or a link to a live sheet: the finished table is a post of its own
                continue
            first, last = client.dates(title, post["date"])
            out.write(json.dumps({
                "post_id": post["id"], "title": title, "posted_at": post["date"],
                "changed_at": post["modified_gmt"] + "Z", "event_date": first and first.isoformat(),
                "event_end_date": last and last.isoformat(), "source_url": post["link"], "rows": rows,
                "pulled_at": now.isoformat()}) + "\n")
            out.flush()
            print(post["id"], title, len(rows), flush=True)
    if not seen:  # nothing new is normal, a feed with no posts at all is not
        raise SystemExit("the results feed names no posts: the site has changed")


if __name__ == "__main__":
    main(*sys.argv[1:])
