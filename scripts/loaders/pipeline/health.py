"""Health checks for one pull: read the pull file and the pull's error output, return the alerts it earns.

Each alert is (kind, detail). Kinds match the pipeline.alerts check: login_expired, blocked, zero_rows,
row_drop, schema_drift, pages_skipped, timeout. Limits come from pipeline.settings, not from code.
"""

import json
import re

import db

SKIP_LINE = re.compile(r"^skip\b", re.IGNORECASE | re.MULTILINE)
SIGN_IN = ("login_expired", "sign in", "sign-in", "signin", "log in", "/login", "session expired", "401 client error")
BLOCKED = (
    "blocked:",
    "403 client error",
    "forbidden",
    "429 client error",
    "captcha",
    "cloudflare",
    "access denied",
    "too many requests",
)
SETTINGS = r"select key || '|' || value from pipeline.settings where key like 'alert\_%' or key like 'run\_%';"
LAST_GOOD = """select coalesce(percentile_cont(0.5) within group (order by rows_pulled), -1)::bigint from (
  select distinct on (date_trunc('minute', started_at)) rows_pulled from pipeline.load_runs
  where source_slug = :'slug' and status = 'ok' and rows_pulled is not null and not partial
  order by date_trunc('minute', started_at) desc limit 10) last_ten;"""


def settings():
    return {k: float(v) for k, v in (line.split("|", 1) for line in db.run(SETTINGS))}


def documents(path):
    """The pull file as a list of JSON documents (one file, or one per line for .jsonl files)."""
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    if not text.strip():
        return []
    try:
        return [json.loads(text)]
    except json.JSONDecodeError:
        return [json.loads(line) for line in text.splitlines() if line.strip()]


def records(docs, path):
    """Walk a path like 'classes.*.rows.*' through every document and return the records at its end."""
    found = docs
    for part in path.split("."):
        nxt = []
        for item in found:
            if part == "*":
                nxt.extend(item if isinstance(item, list) else [])
            elif isinstance(item, dict) and part in item:
                nxt.append(item[part])
        found = nxt
    return [r for r in found if isinstance(r, dict)]


def from_errors(text, rb):
    """Login and block problems named in the pull's error output (site markers from the runbook first)."""
    low = text.lower()
    alerts = []
    if any(m in low for m in rb.sign_in_markers + SIGN_IN):
        alerts.append(("login_expired", f"{rb.name} asked for a sign-in. {rb.fix_login}".strip()))
    if any(m in low for m in rb.block_markers + BLOCKED):
        alerts.append(("blocked", f"{rb.name} refused or rate-limited the requests (403/429/bot wall)."))
    return alerts


def from_pull(rb, pull_path, stdout, stderr, limits):
    """Alerts from one finished pull: rows, skipped pages, missing fields. Returns (alerts, row_count, skipped)."""
    rows = records(documents(pull_path), rb.records)
    skipped = len(SKIP_LINE.findall(stderr))
    pages = skipped + len([line for line in stdout.splitlines() if line.strip()])
    alerts = from_errors(stderr, rb) if skipped or not rows else []
    if len(rows) < rb.min_rows:
        alerts.append(("zero_rows", f"Pull brought back {len(rows)} rows; at least {rb.min_rows} expected."))
    if pages and 100.0 * skipped / pages >= limits.get("alert_pages_skipped_pct", 20):
        alerts.append(("pages_skipped", f"{skipped} of {pages} pages were skipped. First: {first_skip(stderr)}"))
    if rows:
        fill_min = limits.get("alert_schema_fill_min_pct", 1)
        empty = [
            f
            for f in rb.expected_fields
            if 100.0 * sum(1 for r in rows if r.get(f) not in (None, "")) / len(rows) < fill_min
        ]
        if empty:
            alerts.append(("schema_drift", f"The site's page or data changed: no values for {', '.join(empty)}."))
    return alerts, len(rows), skipped


def row_drop(slug, row_count, limits):
    """Alert when this pull is far smaller than the median of the last 10 good full pulls."""
    last = int(db.run(LAST_GOOD, slug=slug)[0])
    drop_pct = limits.get("alert_row_drop_pct", 50)
    if last > 0 and row_count < last * (1 - drop_pct / 100.0):
        return [("row_drop", f"Pull brought back {row_count} rows; the last 10 good pulls had a median of {last}.")]
    return []


def first_skip(stderr):
    match = SKIP_LINE.search(stderr)
    if not match:
        return ""
    return stderr[match.start() :].splitlines()[0][:200]
