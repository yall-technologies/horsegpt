import re
import html
import sys
import csv
import glob
import os

# Parse WPRA results-wpra-pro-rodeo month pages -> one row per printed result line (barrels only)
out = csv.writer(open(sys.argv[1], "w", newline=""))
out.writerow(["file", "rodeo_id", "rodeo_label", "kind", "go_title", "line_no", "place", "rider", "time_sec", "payoff"])
for f in sorted(glob.glob(os.path.expanduser("~/equine_load/wpra_penny/raw/m_*.html"))):
    t = open(f, encoding="utf-8", errors="ignore").read()
    for rb in re.split(r'<div class="results-rodeo"', t)[1:]:
        lab = re.search(r'data-search="([^"]*)"', rb)
        rid = re.search(r"#rodeo(\d+)", rb)
        kind = re.search(r'<span style="color:red;">([^<]*)</span>', rb)
        for gb in re.split(r'<div class="results-go"', rb)[1:]:
            g = re.search(r'class="gosName"><strong>(.*?)</strong>', gb, re.S)
            go = html.unescape(g.group(1)).strip() if g else ""
            if "Barrel" not in go:
                continue
            n = 0
            for line in re.findall(r'class="results" data-search="[^"]*">(.*?)</div>', gb, re.S):
                s = html.unescape(re.sub(r"<[^>]+>", "", line))
                m = re.match(r"\s*(\S+)\.\s+(.*?)\s+-\s+([\d.]*)\s*-\s+\$([\d,.]+)", s)
                if not m:
                    continue
                n += 1
                out.writerow(
                    [
                        os.path.basename(f),
                        rid.group(1) if rid else "",
                        html.unescape(lab.group(1)) if lab else "",
                        kind.group(1) if kind else "",
                        go,
                        n,
                        m.group(1),
                        m.group(2).strip(),
                        m.group(3),
                        m.group(4).replace(",", ""),
                    ]
                )
