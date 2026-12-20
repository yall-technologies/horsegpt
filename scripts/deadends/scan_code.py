"""Code dead ends: files no screen reaches, exports nobody uses, pages nothing links to, API routes nothing calls,
timed routes with no schedule, and server functions nothing invokes."""

import re
from pathlib import Path

from files import WEB, app_code, caller_text_files, edge_code, imports_of, read, rel

NEXT_ENTRY = {"page", "layout", "route", "error", "loading", "not-found", "global-error", "template", "default",
              "sitemap", "robots", "manifest", "icon", "apple-icon", "opengraph-image", "twitter-image"}
NEXT_EXPORTS = {"default", "metadata", "generateMetadata", "generateStaticParams", "generateViewport", "viewport",
                "dynamic", "dynamicParams", "revalidate", "runtime", "preferredRegion", "maxDuration", "fetchCache",
                "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "config"}
EXPORT_DECL = re.compile(r"^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)", re.M)
EXPORT_LIST = re.compile(r"^export\s*\{([^}]*)\}", re.M)
WORD = re.compile(r"[A-Za-z_$][\w$]*")


REGISTRIES = ("src/features/index.ts", "src/features/catalog.ts", "src/core/policy/registry.ts",
              "src/core/events/registry.ts", "src/core/policy/index.ts")


def _is_entry(p: Path) -> bool:
    """Pages, layouts, routes and root hooks, plus the typed registries the gate reads (they are rules, not screens)."""
    app = WEB / "app"
    if (app in p.parents and p.stem in NEXT_ENTRY) or p.parent == WEB or p.name == "manifest.ts":
        return True
    return str(p.relative_to(WEB)) in REGISTRIES


def reachable(files: list[Path], texts: dict[Path, str]) -> set[Path]:
    """Every file a page, layout, route or root hook reaches through imports."""
    seen = {p.resolve() for p in files if _is_entry(p)}
    todo = list(seen)
    while todo:
        p = todo.pop()
        for q in imports_of(p, texts.get(p, read(p))):
            if q not in seen:
                seen.add(q)
                todo.append(q)
    return seen


def exported_values(text: str) -> list[str]:
    names = EXPORT_DECL.findall(text)
    for block in EXPORT_LIST.findall(text):
        for part in block.split(","):
            part = part.strip()
            if not part or part.startswith("type "):
                continue
            names.append(part.split(" as ")[-1].strip())
    return [n for n in names if n not in NEXT_EXPORTS]


def _url_of(page: Path) -> str:
    parts = [x for x in page.parent.relative_to(WEB / "app").parts if not x.startswith("(") and not x.startswith("@")]
    return "/" + "/".join(parts)


def _static_prefix(url: str) -> str:
    keep = []
    for part in url.strip("/").split("/"):
        if part.startswith("["):
            break
        keep.append(part)
    return "/" + "/".join(keep)


def _links(url: str, dynamic: bool, text: str) -> int:
    """How many times text links to url (a dynamic page counts links with something after its fixed part)."""
    if url == "/":
        return 1
    if dynamic:
        return len(re.findall(re.escape(url) + r"/(?:\$\{|[\w-]|[\"'`])", text))
    return len(re.findall(r"[\"'`]" + re.escape(url) + r"(?:[\"'`?#]|/?\$\{)", text))


def scan(external: set[str]) -> dict[str, list[str]]:
    files = app_code()
    texts = {p.resolve(): read(p) for p in files + edge_code()}
    live = reachable(files, texts)
    kinds = ("file-no-screen", "export-no-caller", "page-no-link", "api-no-caller", "timed-route-no-schedule",
             "server-function-no-caller")
    out: dict[str, list[str]] = {k: [] for k in kinds}
    for p in files:
        if p.resolve() not in live and not _scaffold_door(p):
            out["file-no-screen"].append(rel(p))
    words: dict[str, set[Path]] = {}
    for p, t in texts.items():
        for w in set(WORD.findall(t)):
            words.setdefault(w, set()).add(p)
    for p in files:
        if p.resolve() not in live:
            continue
        for name in exported_values(texts[p.resolve()]):
            if len(re.findall(r"\b" + re.escape(name) + r"\b", texts[p.resolve()])) > 1:
                continue  # used inside its own file: alive, the export word is just extra
            if not (words.get(name, set()) - {p.resolve()}) - _doors_reexporting(name, p, texts):
                out["export-no-caller"].append(f"{rel(p)}:{name}")
    other = "\n".join(read(p) for p in caller_text_files())
    hay = "\n".join(texts.values()) + other
    for p in files:
        if p.stem not in ("page", "route") or (WEB / "app") not in p.parents:
            continue
        url = _url_of(p)
        if url in external or url == "/":
            continue
        dyn = "[" in url
        target = _static_prefix(url) if dyn else url
        linked = _links(target, dyn, hay) - _links(target, dyn, texts[p.resolve()])
        # admin.horsegpt.com serves /studio/... at the public /admin/... address (web/src/core/hosts.ts).
        if url.startswith("/studio"):
            public = "/admin" + url[len("/studio"):]
            pub_target = _static_prefix(public) if dyn else public
            linked += _links(pub_target, dyn, hay) - _links(pub_target, dyn, texts[p.resolve()])
        if linked > 0:
            continue
        if p.stem == "page":
            out["page-no-link"].append(url)
        else:
            out["timed-route-no-schedule" if url.startswith("/api/cron/") else "api-no-caller"].append(url)
    sql = _sql_text()
    for fn in sorted((WEB / "supabase" / "functions").iterdir()):
        if fn.is_dir() and f"fn:{fn.name}" not in external:
            pat = re.compile(r"[\"'`/]" + re.escape(fn.name) + r"[\"'`/?]")
            if not any(pat.search(t) for q, t in texts.items() if fn not in q.parents) and not pat.search(other + sql):
                out["server-function-no-caller"].append(fn.name)
    return out


def _doors_reexporting(name: str, src: Path, texts: dict[Path, str]) -> set[Path]:
    """Door files (index.ts, server.ts) that only pass the name through do not count as callers."""
    out = set()
    for p, t in texts.items():
        if p.name in ("index.ts", "server.ts") and re.search(r"^export\s*\{[^}]*\b" + re.escape(name) + r"\b", t, re.M):
            out.add(p)
    return out


def _scaffold_door(p: Path) -> bool:
    """A door of an app with no screens yet is counted once, as app-no-screen, not again here."""
    man = p.parent / "manifest.ts"
    if p.name not in ("index.ts", "server.ts") or not man.exists():
        return False
    return re.search(r"^\s*routes:\s*\[\s*\]", read(man), re.M) is not None


def _sql_text() -> str:
    return "\n".join(read(p) for p in sorted((WEB / "supabase" / "migrations").glob("*.sql")))
