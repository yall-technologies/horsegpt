"""Split a many-export file in a mini-app into one file per exported function (the one-export law), and fix importers.

Usage: python3 scripts/refactor/split_module.py web/src/features/<app>/actions/phone-actions.ts [--to services]
Each exported function goes to <dir>/<kebab-name>.ts (or --to dir), with only the imports it uses. Exported types
travel with the one function that uses them. Private helpers and anything used by two or more new files go to
domain/<file>-shared.ts (constants, types, plain functions) or services/<kebab>.ts (async helpers), so nothing is
copied twice. Importers anywhere in web/ are rewritten to the new files. A "use server" line is kept on new action
files. Run eslint afterwards: it is the check, this is only the mover."""

import os
import re
import subprocess
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[2] / "web"
TOP = re.compile(r"^(import|export|const|let|var|function|async|type|interface|class|enum|//|/\*|\"use|'use)")
NAME = re.compile(
    r"^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|type|interface|class|enum)"
    r"\s+([A-Za-z_$][\w$]*)"
)
WORD = re.compile(r"[A-Za-z_$][\w$]*")
EXPORTABLE = r"^(const|let|function|async function|type|interface)"
IMPORT = re.compile(r"import\s+(type\s+)?(.*?)\s+from\s+([\"'])([^\"']+)\3;?", re.S)


def kebab(name: str) -> str:
    return re.sub(r"(?<=[a-z0-9])([A-Z])", r"-\1", name).lower()


def blocks(text: str) -> tuple[str, list[str]]:
    lines, head, out, cur, pending = text.split("\n"), [], [], [], []
    directive = ""
    for ln in lines:
        if not out and not cur and re.match(r"^[\"']use (server|client)[\"'];?$", ln):
            directive = ln
            continue
        if TOP.match(ln) and not ln.startswith(("//", "/*")):
            if cur:
                out.append("\n".join(cur))
            cur = [*pending, ln]
            pending = []
        elif ln.startswith(("//", "/*")) and (not cur or not cur[-1].rstrip().endswith((",", "(", "{", "["))):
            if cur:
                out.append("\n".join(cur))
                cur = []
            pending.append(ln)
        else:
            (cur if cur else pending).append(ln)
    if cur:
        out.append("\n".join(cur))
    head = [b for b in out if b.lstrip().startswith("import")]
    body = [b for b in out if not b.lstrip().startswith("import")]
    if pending:
        body.append("\n".join(pending))
    return directive, head + body


def code_line(block: str) -> str:
    return next((ln for ln in block.split("\n") if ln and not ln.startswith(("//", " *", "/*"))), "")


def parse_imports(heads: list[str]) -> list[tuple[str, str, str, str | None, str]]:
    """(local, imported, spec, default_or_ns_kind, type_prefix) per bound name."""
    res = []
    for h in heads:
        m = IMPORT.search(h)
        if not m:
            res.append(("", "", h, "raw", ""))
            continue
        tonly, clause, spec = m.group(1) or "", m.group(2).strip(), m.group(4)
        named = re.search(r"\{(.*)\}", clause, re.S)
        rest = re.sub(r"\{.*\}", "", clause, flags=re.S).strip().strip(",").strip()
        if rest.startswith("* as"):
            res.append((rest.split()[-1], "*", spec, "ns", tonly))
        elif rest:
            res.append((rest, "default", spec, "default", tonly))
        for part in (named.group(1).split(",") if named else []):
            part = part.strip()
            if not part:
                continue
            t = "type " if part.startswith("type ") or tonly else ""
            part = part.removeprefix("type ").strip()
            imp, _, loc = part.partition(" as ")
            res.append((loc.strip() or imp.strip(), imp.strip(), spec, None, t))
    return res


def render_imports(used: set[str], imps, respec) -> str:
    by_spec: dict[str, list] = {}
    out = []
    for loc, imp, spec, kind, t in imps:
        if kind == "raw":
            if "server-only" in spec or not re.search(r"\{|\w+\s+from", spec):
                out.append(spec.strip())
            continue
        if loc in used:
            by_spec.setdefault(respec(spec), []).append((loc, imp, kind, t))
    for spec, items in by_spec.items():
        default = [i for i in items if i[2] == "default"]
        ns = [i for i in items if i[2] == "ns"]
        named = [i for i in items if i[2] is None]
        allt = all(i[3] for i in items) and not default and not ns
        parts = []
        if default:
            parts.append(default[0][0])
        if ns:
            parts.append(f"* as {ns[0][0]}")
        if named:
            names = [(("" if allt else i[3]) + (i[1] if i[1] == i[0] else f"{i[1]} as {i[0]}")) for i in named]
            parts.append("{ " + ", ".join(names) + " }")
        out.append(f"import {'type ' if allt else ''}{', '.join(parts)} from \"{spec}\";")
    return "\n".join(dict.fromkeys(out))


def main() -> None:
    src = Path(sys.argv[1]).resolve()
    to_dir = src.parent.parent / sys.argv[sys.argv.index("--to") + 1] if "--to" in sys.argv else src.parent
    feature = src.parent.parent
    directive, bl = blocks(src.read_text())
    heads = [b for b in bl if code_line(b).startswith("import")]
    imps = parse_imports(heads)
    items = []  # (name, block, exported, is_fn, is_async, is_type)
    for b in bl:
        if b in heads:
            continue
        c = code_line(b)
        m = NAME.match(c)
        if not m:
            raise SystemExit(f"cannot name block: {c[:80]}")
        exp = c.startswith("export")
        isfn = bool(re.match(r"^(export\s+)?(async\s+)?function|^(export\s+)?const\s+\w+\s*=\s*(async\s*)?\(", c))
        items.append((m.group(1), b, exp, isfn, "async" in c.split("=")[-1][:20] or "async function" in c,
                      bool(re.match(r"^(export\s+)?(type|interface)\b", c))))
    names = {i[0] for i in items}
    uses = {i[0]: (set(WORD.findall(i[1])) & names) - {i[0]} for i in items}
    home: dict[str, Path] = {}
    for n, _b, exp, isfn, *_ in items:
        if exp and isfn:
            home[n] = to_dir / f"{kebab(n)}.ts"
    users: dict[str, set[Path]] = {}
    for n in home:
        stack = [n]
        while stack:
            for d in uses[stack.pop()]:
                if d not in home and home[n] not in users.setdefault(d, set()):
                    users[d].add(home[n])
                    stack.append(d)
    shared = feature / "domain" / f"{src.stem}-shared.ts"
    for n, _b, exp, isfn, isasync, istype in items:
        if n in home:
            continue
        u = users.get(n, set())
        if len(u) == 1 and (istype or not exp):
            home[n] = next(iter(u))
        elif isfn and isasync:
            home[n] = feature / "services" / f"{kebab(n)}.ts"
        else:
            home[n] = shared
    files: dict[Path, list] = {}
    for it in items:
        files.setdefault(home[it[0]], []).append(it)
    for path, its in files.items():
        body = []
        for n, b, exp, *_ in its:
            needs_export = exp or any(home[o] != path and n in uses[o] for o in names)
            done = b.startswith("export") or b.split("\n")[-1].startswith("export") or not needs_export
            body.append(b if done else re.sub(EXPORTABLE, r"export \1", b, count=1, flags=re.M))
        text = "\n\n".join(body)
        used = set(WORD.findall(text))
        local = {i[0] for i in its}
        internal = sorted({home[w] for w in used & names if w not in local and home[w] != path})
        lines = []
        for p in internal:
            want = sorted(w for w in used & names if home[w] == p and w not in local)
            rel = os.path.relpath(p.with_suffix(""), path.parent)
            lines.append(f"import {{ {', '.join(want)} }} from \"{rel if rel.startswith('.') else './' + rel}\";")

        def respec(spec: str, path: Path = path) -> str:
            if not spec.startswith("."):
                return spec
            rel = os.path.relpath((src.parent / spec).resolve(), path.parent)
            return rel if rel.startswith(".") else "./" + rel
        head = render_imports(used, imps, respec)
        keep_directive = directive and path.parent.name == "actions"
        top = "\n".join(x for x in [directive if keep_directive else "", head, *lines] if x)
        out = top + "\n\n" + text.strip() + "\n"
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and path != src:
            raise SystemExit(f"would overwrite {path}")
        path.write_text(out)
        print("wrote", path.relative_to(WEB))
    if src not in files:
        subprocess.run(["git", "rm", "-q", "-f", str(src)], cwd=WEB, check=True)
    rewrite_importers(src, home)


def rewrite_importers(src: Path, home: dict[str, Path]) -> None:
    ls = ["git", "ls-files", "--cached", "--others", "--exclude-standard", "*.ts", "*.tsx", "*.mjs"]  # new files too
    files = subprocess.run(ls, cwd=WEB, capture_output=True, text=True).stdout.split()
    key = str(src.relative_to(WEB).with_suffix(""))
    for f in files:
        p = WEB / f
        if not p.exists():
            continue
        text = p.read_text()
        changed = False
        for m in list(IMPORT.finditer(text)):
            spec = m.group(4)
            t = spec[2:] if spec.startswith("@/") else ("src/features/" + spec[10:]) if spec.startswith("@features/") \
                else os.path.normpath(os.path.join(os.path.dirname(f), spec)) if spec.startswith(".") else None
            if t is None or re.sub(r"\.(ts|tsx|mjs)$", "", t) != key:
                continue
            ext = ".ts" if spec.endswith(".ts") else ""
            imps = parse_imports([m.group(0)])
            new = []
            for path in sorted({home[i[1]] for i in imps}):
                rel = os.path.relpath(path.with_suffix(""), p.parent)
                spec2 = (rel if rel.startswith(".") else "./" + rel) + ext
                if spec.startswith("@"):
                    spec2 = "@features/" + str(path.relative_to(WEB / "src/features").with_suffix("")) \
                        if "src/features" in str(path) else spec2
                new.append(render_imports({i[0] for i in imps if home[i[1]] == path}, imps, lambda s, s2=spec2: s2))
            text = text.replace(m.group(0), "\n".join(new))
            changed = True
        if changed:
            p.write_text(text)
            print("fixed importer", f)


if __name__ == "__main__":
    main()
