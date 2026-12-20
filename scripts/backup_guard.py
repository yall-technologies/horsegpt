"""Refuse restore targets that are live or shared production databases.

S-0-02-02 restore tests always go into a separate local copy. A URL that names
Supabase, matches a live secret, or leaves localhost is refused.
"""

from __future__ import annotations

import os
from urllib.parse import urlparse

LIVE_KEYS = (
    "SUPABASE_DB_URL",
    "SUPABASE_DB_URL_READONLY",
    "DATABASE_URL",
    "DB_URL",
)
LIVE_HOST_MARKERS = (
    "supabase.co",
    "supabase.com",
    "pooler.supabase.com",
    "amazonaws.com",
)
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class RestoreRefused(Exception):
    """The restore target is missing, live, or not an isolated local copy."""


def _host(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme in {"postgresql", "postgres"}:
        return (parsed.hostname or "").lower()
    if url.startswith("/") or url.startswith("postgresql:///") or "host=" in url:
        return "localhost"
    return (parsed.hostname or "").lower()


def _same_target(left: str, right: str) -> bool:
    a, b = urlparse(left), urlparse(right)
    return (
        (a.hostname or "").lower() == (b.hostname or "").lower()
        and (a.port or 5432) == (b.port or 5432)
        and (a.path or "/").rstrip("/") == (b.path or "/").rstrip("/")
    )


def require_isolated_restore_url(url: str | None, env: dict[str, str] | None = None) -> str:
    """Return the restore URL only when it is a separate local copy."""
    env = env if env is not None else dict(os.environ)
    target = (url or env.get("RESTORE_DATABASE_URL") or "").strip()
    if not target:
        raise RestoreRefused("RESTORE_DATABASE_URL is missing; restore fails closed")
    host = _host(target)
    if any(marker in host for marker in LIVE_HOST_MARKERS):
        raise RestoreRefused(f"restore target host {host} is a live database; refused")
    if host not in LOCAL_HOSTS and not host.startswith("/"):
        raise RestoreRefused(f"restore target host {host or '(empty)'} is not a local isolated copy")
    for key in LIVE_KEYS:
        live = (env.get(key) or "").strip()
        if not live:
            continue
        live_host = _host(live)
        if live_host in LOCAL_HOSTS:
            continue
        if _same_target(target, live) or host == live_host:
            raise RestoreRefused(f"restore target matches {key}; refused")
    dbname = urlparse(target).path.lstrip("/")
    if dbname in {"", "postgres"} and (env.get("RESTORE_ALLOW_DEFAULT_DB") or "") != "1":
        raise RestoreRefused("restore into the default postgres database is refused; use a separate copy name")
    return target


def require_env(env: dict[str, str], names: tuple[str, ...]) -> dict[str, str]:
    missing = [name for name in names if not (env.get(name) or "").strip()]
    if missing:
        raise RestoreRefused("missing required config: " + ", ".join(missing))
    return {name: env[name].strip() for name in names}
