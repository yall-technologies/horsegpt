"""Long tables on eBarrelRacing show 100 rows and load the rest on a click. Ask for the whole table as the page does
(robots.txt allows that address) and put every row back into the page, so the readers see one plain table."""

import html
import json
import re

ASK = "https://ebarrelracing.com/barrel-racing-results/wp-admin/admin-ajax.php"
NONCE = re.compile(r'name="wdtNonceFrontendServerSide_(\d+)"[^>]*value="([^"]+)"')
TABLE = r'(<table[^>]*data-wpdatatable_id="{table}".*?<tbody[^>]*>)(.*?)(</tbody>)'
SETTINGS = r'<input[^>]*id="{name}"[^>]*?value=(["\'])(.*?)\1'
DESCRIBED = re.compile(r"data-described-by=[\"']([^\"']+)")


def question(columns, nonce):
    """The form the page itself sends, asking for all rows in the page's own order."""
    ask = {"draw": 1, "start": 0, "length": -1, "wdtNonce": nonce, "search[value]": "", "search[regex]": "false"}
    ask |= {"order[0][column]": 0, "order[0][dir]": "asc"}
    for n, name in enumerate(columns):
        col = f"columns[{n}]"
        ask |= {f"{col}[data]": n, f"{col}[name]": name, f"{col}[searchable]": "true", f"{col}[orderable]": "true"}
        ask |= {f"{col}[search][value]": "", f"{col}[search][regex]": "false"}
    return ask


def body(rows):
    return "".join("<tr>" + "".join(f"<td>{c or ''}</td>" for c in row) + "</tr>" for row in rows)


def whole(page, send):
    """The page with every row of each long table. send(url, params, form) gives the answer as text.
    An answer with fewer rows than it counts, or than the page showed, stops the pull: never save half a show."""
    for table, nonce in NONCE.findall(page):
        found = re.search(TABLE.format(table=table), page, re.S)
        described = DESCRIBED.search(found[1]) if found else None
        settings = re.search(SETTINGS.format(name=described[1]), page, re.S) if described else None
        if not settings:
            raise ValueError(f"table {table}: its settings are not on the page")
        columns = [c.get("name", "") for c in json.loads(html.unescape(settings[2]))["dataTableParams"]["columnDefs"]]
        got = json.loads(send(ASK, {"action": "get_wdtable", "table_id": table}, question(columns, nonce)))
        rows = got["data"]
        if len(rows) != int(got["recordsTotal"]) or len(rows) < found[2].count("<tr"):
            raise ValueError(f"table {table}: {len(rows)} rows came back, {got['recordsTotal']} expected")
        page = page[: found.start(2)] + body(rows) + page[found.end(2) :]
    return page
