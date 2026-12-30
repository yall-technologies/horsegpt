"""Which files count as real code, and which file each import points at. Tests, mocks and scripts are not callers:
a function only a test calls is still a dead end for members."""

import os
import re
import sys
from functools import cache
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1] / "blueprint"))
from app_lists import make

# In CI the base branch's copy of these checks runs against the PR checkout named by PLAYBOOK_ROOT.
ROOT = Path(os.environ.get("PLAYBOOK_ROOT") or Path(__file__).resolve().parents[2]).resolve()
WEB = ROOT / "web"
CODE_EXT = (".ts", ".tsx", ".mjs", ".cjs", ".js")
APP_DIRS = ("app", "src", "lib", "components")
APP_FILES = ("proxy.ts", "instrumentation.ts", "instrumentation-client.ts")
SKIP_PARTS = {"node_modules", ".next", "tests", "test", "__tests__"}
TEST_NAME = re.compile(r"\.(test|spec)\.[cm]?[jt]sx?$")
ALIASES = (("@core/", WEB / "src" / "core"), ("@features/", WEB / "src" / "features"), ("@/", WEB))
IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)["']([^"']+)["']""", re.M)


@cache
def _made(web: Path) -> None:
    """The lists joined from the apps' own files are code the screens read, and git leaves them out: make them first."""
    make(web)


def _keep(p: Path) -> bool:
    return p.suffix in CODE_EXT and not (SKIP_PARTS & set(p.parts)) and not TEST_NAME.search(p.name)


def app_code() -> list[Path]:
    """Member-facing code: web/app, web/src, web/lib, web/components and the root hooks. No tests."""
    _made(WEB)
    out = [WEB / f for f in APP_FILES if (WEB / f).exists()]
    for d in APP_DIRS:
        out += [p for p in sorted((WEB / d).rglob("*")) if p.is_file() and _keep(p)]
    return out


def edge_code() -> list[Path]:
    """Supabase server functions (Deno)."""
    return [p for p in sorted((WEB / "supabase" / "functions").rglob("*.ts")) if _keep(p)]


def caller_text_files() -> list[Path]:
    """Places outside the app code that may call a route or function: schedules, workflows, loaders, config."""
    out = list((ROOT / ".github" / "workflows").glob("*.yml"))
    out += [p for p in (ROOT / "scripts").rglob("*.py")
            if "deadends" not in p.parts and not p.name.endswith("_test.py")]
    out += [p for p in (ROOT / "scripts").rglob("*.sh")]
    out += [p for p in WEB.glob("supabase/yalls-backend/*") if p.suffix in (".sh", ".plist", ".cjs", ".sql")]
    out += [p for p in (WEB / "vercel.json", ROOT / "vercel.json") if p.exists()]
    out += [p for p in (WEB / "public").glob("*.js")]
    return out


def read(p: Path) -> str:
    try:
        return p.read_text(errors="replace")
    except OSError:
        return ""


def _resolve_base(spec: str, src: Path) -> Path | None:
    if spec.startswith("."):
        return (src.parent / spec).resolve()
    for prefix, base in ALIASES:
        if spec.startswith(prefix):
            return (base / spec[len(prefix):]).resolve()
    return None


def resolve(spec: str, src: Path) -> Path | None:
    """The file an import names, or None for packages and files that do not exist."""
    base = _resolve_base(spec, src)
    if base is None:
        return None
    if base.is_file():
        return base
    for ext in CODE_EXT:
        if base.with_name(base.name + ext).is_file():
            return base.with_name(base.name + ext)
    for ext in CODE_EXT:
        if (base / f"index{ext}").is_file():
            return base / f"index{ext}"
    return None


def imports_of(p: Path, text: str) -> list[Path]:
    out = []
    for spec in IMPORT.findall(text):
        hit = resolve(spec, p)
        if hit is not None:
            out.append(hit)
    return out


def rel(p: Path) -> str:
    return str(p.resolve().relative_to(ROOT))
