"""Pull EWU results PDFs for the given years: download (kept in a folder), read, parse; one JSON line per PDF.
Resumable. Usage: python pull.py out.jsonl [year ...]   (default: this year and the two before)
"""
import datetime
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import pulls


def main(out_path, *years):
    years = years or [str(datetime.date.today().year - i) for i in range(3)]
    folder = os.path.join(os.path.dirname(os.path.abspath(out_path)), "pdf")
    os.makedirs(folder, exist_ok=True)
    done = pulls.held(out_path, lambda rec: rec["source_url"])
    with open(out_path, "a", encoding="utf-8") as out:
        for year in years:
            try:
                urls = client.result_pdfs(year)
            except Exception as err:
                print(f"skip year {year}: {err}", file=sys.stderr, flush=True)
                if "BLOCKED" in str(err):
                    raise
                continue
            for url in urls:
                if url in done:
                    continue
                path = os.path.join(folder, url.rsplit("/", 1)[1])
                try:
                    if not os.path.exists(path):
                        pulls.save(path, client.get(url).content)
                    text = client.pdf_text(path)
                except Exception as err:  # one bad file must not stop the pull
                    print(f"skip pdf {url}: {err}", file=sys.stderr, flush=True)
                    if "BLOCKED" in str(err):
                        raise
                    continue
                out.write(json.dumps({"year": year, "file": url.rsplit("/", 1)[1], "text": text,
                                      "rows": client.rows(text), "source_url": url,
                                      "pulled_at": datetime.datetime.now(datetime.UTC).isoformat()}) + "\n")
                out.flush()
                print(url, flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
