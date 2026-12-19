"""Turn the TDC rodeo events sheet (CSV export of each tab) into add-only SQL for yalls-backend.

Sheet: TDC_2026-10-27_Rodeo_Events_Producers_3yr_v1 in Kinnon's Drive. One new raw.tdc_<tab> table per
tab, every column text as in the sheet, plus row_number, source_url and pulled_at.
Usage: python load.py <folder of CSVs> <pulled_at ISO> > load.sql
"""
import csv
import glob
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

SHEET = "https://docs.google.com/spreadsheets/d/1nXlV83FHsVd2HiR4bRDsk09nuXoqYIy8s-TDnENhhY8/edit#gid="
TABS = {  # tab title -> (table, gid)
    "Events": ("raw.tdc_events", 0),
    "Classes": ("raw.tdc_classes", 1),
    "Producers": ("raw.tdc_producers", 2),
    "Platforms": ("raw.tdc_platforms", 1653332084),
    "Events - SGP+Stockyard+BEP (to merge)": ("raw.tdc_events_to_merge", 1209729531),
    "Classes - SGP (to merge)": ("raw.tdc_classes_sgp_to_merge", 1095250413),
}


def column(name):
    col = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_") or "blank"
    if col in ("source_url", "pulled_at", "row_number"):  # the sheet's own column; ours keep the plain name
        col = "sheet_" + col
    return "c_" + col if col[0].isdigit() else col


def lit(value):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(value)


def tab_sql(path, pulled_at):
    title = os.path.basename(path).split(" - ", 1)[1][:-4]
    table, gid = TABS[title]
    rows = list(csv.reader(open(path, encoding="utf-8")))
    header = [column(h) for h in rows[0]]
    keep = [i for i, h in enumerate(rows[0]) if h.strip()]  # drop unnamed empty columns
    cols = [header[i] for i in keep]
    out = [f"create table {table} (row_number int primary key, "
           + ", ".join(f"{c} text" for c in cols)
           + ", source_url text not null, pulled_at timestamptz not null);"]
    data = [r for r in rows[1:] if any(cell.strip() for cell in r)]
    for start in range(0, len(data), 500):
        values = []
        for n, r in enumerate(data[start:start + 500], start=start + 1):
            r = r + [""] * (len(header) - len(r))
            values.append(f"({n}, " + ", ".join(lit(r[i]) for i in keep)
                          + f", {lit(f'{SHEET}{gid}')}, {lit(pulled_at)})")
        out.append(f"insert into {table} (row_number, {', '.join(cols)}, source_url, pulled_at) values\n"
                   + ",\n".join(values) + "\non conflict (row_number) do nothing;")
    return "\n".join(out)


def main(folder, pulled_at):
    for path in sorted(glob.glob(os.path.join(folder, "*.csv"))):
        print(tab_sql(path, pulled_at))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
