# Re-check every site whose fetch failed with a DNS error.
# A site counts as dead only if its host still does not resolve now (twice).
import csv
import json
import socket
from collections import Counter
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor

socket.setdefaulttimeout(8)
rows = []
for line in open("sitetext.jsonl"):
    try:
        j = json.loads(line)
    except ValueError as e:
        print("skipped a bad line:", e)
        continue
    if j.get("status") == "error" and "nodename nor servname" in (j.get("error") or ""):
        rows.append(j)


def resolves(host):
    for _ in range(2):
        try:
            socket.getaddrinfo(host, 80)
            return True
        except socket.gaierror:
            pass
        except Exception:
            return True  # unsure counts as alive
    return False


def check(j):
    host = (urlparse(j["url"]).hostname or "").lower()
    if not host:
        return (j["listing_id"], j["url"], host, "nohost")
    return (
        j["listing_id"],
        j["url"],
        host,
        "alive" if resolves(host) or resolves(host[4:] if host.startswith("www.") else "www." + host) else "dns_gone",
    )


with ThreadPoolExecutor(64) as ex:
    out = list(ex.map(check, rows))
w = csv.writer(open("final_i/dead_sites.csv", "w", newline=""))
w.writerow(["listing_id", "url", "host", "result"])
w.writerows(out)
print(len(out), Counter(r[3] for r in out))
