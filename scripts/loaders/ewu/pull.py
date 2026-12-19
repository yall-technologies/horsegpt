"""Pull EWU results PDFs for the given years: download (kept in a folder), read, parse; one JSON line per PDF.
Resumable. Usage: python pull.py out.jsonl [year ...]   (default: this year and the two before)
"""
import datetime
import json
import os
import sys

import client


def main(out_path, *years):
    years = years or [str(datetime.date.today().year - i) for i in range(3)]
    folder = os.path.join(os.path.dirname(os.path.abspath(out_path)), "pdf")
    os.makedirs(folder, exist_ok=True)
    done = set()
    if os.path.exists(out_path):
        done = {json.loads(line)["source_url"] for line in open(out_path, encoding="utf-8")}
    with open(out_path, "a", encoding="utf-8") as out:
        for year in years:
            try:
                urls = client.result_pdfs(year)
            except Exception as err:  # noqa: BLE001
                print(f"skip year {year}: {err}")
                continue
            for url in urls:
                if url in done:
                    continue
                path = os.path.join(folder, url.rsplit("/", 1)[1])
                try:
                    if not os.path.exists(path):
                        open(path, "wb").write(client.get(url).content)
                    text = client.pdf_text(path)
                except Exception as err:  # noqa: BLE001 - one bad file must not stop the pull
                    print(f"skip pdf {url}: {err}")
                    if "BLOCKED" in str(err):
                        raise
                    continue
                out.write(json.dumps({"year": year, "file": url.rsplit("/", 1)[1], "text": text,
                                      "rows": client.rows(text), "source_url": url,
                                      "pulled_at": datetime.datetime.now(datetime.UTC).isoformat()}) + "\n")
                out.flush()


if __name__ == "__main__":
    main(*sys.argv[1:])
