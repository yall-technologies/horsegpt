"""Pull Canadian Pro Rodeo results posts not yet held, or changed since, to a JSON-lines file, one post per
line. Resumable.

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


def main(out_path, since):
    done = pulls.held(out_path, lambda rec: (rec["id"], rec["modified_gmt"]))
    read_at = db.read_at("raw.cpra_results_posts", "post_id")
    now = datetime.datetime.now(datetime.UTC)
    categories = client.results_categories()
    if not categories:
        raise SystemExit("the site names no results categories: it has changed")
    with open(out_path, "a", encoding="utf-8") as out:
        for post in client.results_posts(categories, since):
            changed = post["modified_gmt"]
            if (post["id"], changed) in done or not settled.post_wanted(changed, read_at.get(post["id"]), now):
                continue
            post |= {"rows": list(client.result_rows(post["content"]["rendered"])), "pulled_at": now.isoformat()}
            out.write(json.dumps(post) + "\n")
            out.flush()
            print(post["id"], post["title"]["rendered"], len(post["rows"]), flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
