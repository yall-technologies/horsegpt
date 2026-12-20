"""Write and close break alerts in pipeline.alerts (one open alert per site and kind)."""

import re

import db

SECRET = re.compile(r"postgres(?:ql)?://\S+|password=\S+|(?:api[_-]?key|token)=\S+", re.IGNORECASE)

RAISE = """insert into pipeline.alerts (source_slug, kind, detail, load_run_id)
values (:'slug', :'kind', :'detail', nullif(:'run_id', '')::bigint)
on conflict (source_slug, kind) where resolved_at is null
do update set last_seen = now(), times_seen = pipeline.alerts.times_seen + 1, detail = excluded.detail,
  load_run_id = coalesce(excluded.load_run_id, pipeline.alerts.load_run_id);"""
CLOSE = """update pipeline.alerts set resolved_at = now()
where source_slug = :'slug' and resolved_at is null
  and kind <> all (string_to_array(:'keep', ','));"""  # '' gives {}: a clean run closes every open alert


def clean(text):
    """Error text with anything that looks like a login or key removed, cut to 1,000 characters."""
    return SECRET.sub("[hidden]", text or "")[-1000:]


def record(slug, alerts, run_id=None, pull_ran=True, keep=()):
    """Raise each alert; when the pull ran, close this site's open alerts that did not happen again,
    except the kinds in `keep` (ones this run could not re-check, such as quality_failed with no new rows)."""
    for kind, detail in alerts:
        db.run(RAISE, slug=slug, kind=kind, detail=clean(detail), run_id=run_id or "")
    if pull_ran:
        db.run(CLOSE, slug=slug, keep=",".join(sorted({kind for kind, _ in alerts} | set(keep))))
