"""Pull every APRA results PDF: download (kept in a folder), read, parse; one JSON line per PDF. Resumable.
Usage: python pull.py out.jsonl [pdf_folder]   (default: a pdf folder next to out.jsonl)
"""
import datetime
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import pulls


def main(out_path, folder=None):
    folder = folder or os.path.join(os.path.dirname(os.path.abspath(out_path)), "pdf")
    done = pulls.held(out_path, lambda rec: rec["media_id"])
    os.makedirs(folder, exist_ok=True)
    with open(out_path, "a", encoding="utf-8") as out:
        for media in client.result_pdfs():
            if media["id"] in done:
                continue
            path = os.path.join(folder, f"{media['id']}.pdf")
            try:
                if not os.path.exists(path):
                    pulls.save(path, client.get(media["source_url"]).content)
                text = client.pdf_text(path)
            except Exception as err:  # one bad file must not stop the pull
                print(f"skip pdf {media['id']}: {err}", file=sys.stderr, flush=True)
                if "BLOCKED" in str(err):
                    raise
                continue
            lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
            dates = re.search(r"Date:\s*([\d-]+)\s*-\s*([\d-]+)", text)
            out.write(json.dumps({
                "media_id": media["id"], "posted_at": media["date"], "title": media["title"]["rendered"],
                "rodeo": lines[0] if lines else None, "date_from": dates and dates.group(1),
                "date_to": dates and dates.group(2), "text": text, "rows": client.rows(text),
                "source_url": media["source_url"],
                "pulled_at": datetime.datetime.now(datetime.UTC).isoformat()}) + "\n")
            out.flush()
            print(media["id"], flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
