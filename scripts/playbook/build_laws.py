"""Three of the universal_build_laws in AGENTS.yaml, checked by a machine. They hold for every AI and every person.
  1. No new .md file, anywhere.
  2. No new import of an AI, payment, storage or message company's package outside web/src/core/, and no new call to
     one by its web address. Tests may name an address, to check what core sends. No new payment, storage or message
     adapter outside web/src/core/ either (adapters.py says what counts as one).
  3. No new DROP FUNCTION or DROP TABLE in a database file. Undo files may drop.
Only what a change adds counts, saved in git or not; what was there before never blocks anyone. There is no switch
and no exception list. scripts/preflight.py and .github/workflows/gate.yml run this same file.
Usage: python3 scripts/playbook/build_laws.py [--base origin/main]
       python3 scripts/playbook/build_laws.py --all     every case in the repo today, old ones too; never fails"""

import argparse
import json
import re
import sys
from collections import Counter
from collections.abc import Iterator
from pathlib import Path

import adapters
import proof_check
from readings import blank, in_note, joined, twice, without_js_notes

sys.path.insert(1, str(Path(__file__).resolve().parents[1]))
from db_apply import TOKENS

CORE = "web/src/core/"
NOTES = (".md", ".mdx", ".mdc", ".markdown", ".mdown", ".mkd", ".mkdn")
SCRIPTS = (".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs")
APP = ("web/src/", "web/app/", "web/components/", "web/lib/", "web/supabase/functions/")
# The packages as npm names them; "/*" is every package of that company. A company that isn't here isn't caught: add it.
VENDORS = {
    "AI": "ai @ai-sdk/* openai @openai/* @anthropic-ai/* @google/genai @google/generative-ai @google-cloud/vertexai "
          "@mistralai/* cohere-ai groq-sdk together-ai ollama replicate @huggingface/* langchain "
          "@langchain/* llamaindex @azure/openai @openrouter/* @cerebras/* @fal-ai/* @deepgram/* elevenlabs "
          "@elevenlabs/* assemblyai",
    "payment": "stripe @stripe/* braintree braintree-web @braintree/* @paypal/* square @adyen/* razorpay plaid "
               "@mollie/* @lemonsqueezy/* @paddle/* dwolla-v2 @coinbase/*",
    "storage": "aws-sdk @aws-sdk/* @google-cloud/storage @azure/storage-blob @vercel/blob @supabase/storage-js "
               "firebase firebase-admin cloudinary @cloudinary/* uploadthing @uploadthing/* minio imagekit @imagekit/* "
               "dropbox",
    "message": "resend @sendgrid/* mailgun.js postmark nodemailer @getbrevo/* twilio telnyx @vonage/* "
               "messagebird plivo web-push onesignal-node @onesignal/* expo-server-sdk",
}
PYTHON = {
    "AI": "openai anthropic google.generativeai google.genai mistralai cohere groq together ollama replicate litellm "
          "langchain langchain_openai langchain_anthropic langchain_community huggingface_hub vertexai",
    "payment": "stripe braintree paypalrestsdk square plaid razorpay",
    "storage": "boto3 botocore aioboto3 google.cloud.storage azure.storage cloudinary minio dropbox firebase_admin",
    "message": "resend sendgrid postmarker twilio telnyx vonage messagebird plivo pywebpush",
}
# The addresses their services answer on, as patterns. Ordinary pages, like stripe.com/privacy, are fine to link to.
ADDRESSES = {
    "AI": r"api\.openai\.com|[\w-]+\.openai\.azure\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com"
          r"|[\w-]*aiplatform\.googleapis\.com|bedrock[\w.-]*\.amazonaws\.com|api\.x\.ai|api\.mistral\.ai"
          r"|api\.cohere\.(?:ai|com)|api\.groq\.com|api\.together\.(?:xyz|ai)|ollama\.com/(?:api|v1)"
          r"|openrouter\.ai/api|api\.replicate\.com|(?:api-inference|router)\.huggingface\.co|api\.cerebras\.ai|api\.deepseek\.com"
          r"|api\.perplexity\.ai|api\.fireworks\.ai|fal\.run|api\.deepgram\.com|api\.elevenlabs\.io"
          r"|api\.assemblyai\.com|ai-gateway\.vercel\.sh",
    "payment": r"(?:api|files|js)\.stripe\.com|api(?:-m)?(?:\.sandbox)?\.paypal\.com|connect\.squareup(?:sandbox)?\.com"
               r"|api\.razorpay\.com|(?:production|sandbox)\.plaid\.com|api(?:-sandbox)?\.dwolla\.com"
               r"|api\.lemonsqueezy\.com|(?:sandbox-)?api\.paddle\.com|api\.mollie\.com|[\w.]*braintreegateway\.com",
    "storage": r"(?!bedrock)[\w-][\w.-]*\.amazonaws\.com|[\w.-]+\.r2\.cloudflarestorage\.com|storage\.googleapis\.com"
               r"|[\w-]+\.blob\.core\.windows\.net|blob\.vercel-storage\.com|api\.cloudinary\.com"
               r"|api\.uploadthing\.com|[\w.-]+\.backblazeb2\.com|(?:api|content)\.dropboxapi\.com",
    "message": r"api\.resend\.com|api\.sendgrid\.com|api(?:\.eu)?\.mailgun\.net|api\.postmarkapp\.com"
               r"|api\.brevo\.com|mandrillapp\.com/api|api\.mailjet\.com|[\w-]+\.twilio\.com/\d{4}|(?:api|verify|messaging)\.twilio\.com"
               r"|api\.telnyx\.com|(?:api|rest)\.nexmo\.com|rest\.messagebird\.com|api\.plivo\.com|fcm\.googleapis\.com"
               r"|(?:api\.)?onesignal\.com/api|exp\.host|api(?:\.sandbox)?\.push\.apple\.com",
}
ADDRESS = re.compile("|".join(rf"(?P<{k}>(?<![\w.-])(?:{v}))" for k, v in ADDRESSES.items()), re.IGNORECASE)
TESTS = ("web/tests/", "web/supabase/test/")
NAMED = re.compile(r"""\b(?:import|from)\s*(?P<q>['"])(?P<name>[^'"\n]+)(?P=q)""")
CALLED = re.compile(r"""\b(?:import|require|require\.resolve)\s*\(\s*(?P<q>['"`])(?P<name>[^'"`\n]+)(?P=q)""")
BUILT = re.compile(r"(?<![.\w])(?:import|require)\((?!\s*(?:\)|(['\"`])\s*\1\s*[),]))")
HIDDEN = "imports a package by a name put together while running, which nobody can check"
HOST = r"https?://[^/]+/(?:npm[/:]|jsr/|x/|stable/|-/|v\d+/|\*)*"
WHERE_FROM = re.compile(rf"^(?:npm:|jsr:|{HOST}|(?:.*/)?node_modules/)/?")
FROM_GITHUB = re.compile(rf"^{HOST}gh/([^/]+)/([^/@?#]+)")  # .../gh/<owner>/<project>
PACKAGE = re.compile(r"(?:@[^/@]+/)?[^/@?#]+")
PY_IMPORT = re.compile(r"^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import[ \t]*(\((?:#[^\n]*|[^)#])*|[\w ,]*)"
                       r"|import[ \t]+([^\n#;]+))", re.M)
DROP = re.compile(r"\bdrop\s+(?:foreign\s+)?(?:function|table|routine|procedure|aggregate)\b[^;]*", re.IGNORECASE)


def without_sql_notes(text: str) -> str:
    """Notes go, strings and function bodies stay, as in the database pipeline's own reading."""
    def part(m: re.Match) -> str:
        if m[0].startswith("$"):
            tag = m[0][: m[0].index("$", 1) + 1]
            return tag + without_sql_notes(m[0][len(tag): -len(tag)]) + tag
        return blank(m[0]) if m[0].startswith(("--", "/*")) else m[0]
    return TOKENS.sub(part, text)


def vendor(name: str) -> str | None:
    """What kind of company a package name, or a web address of a package, belongs to."""
    name = joined(name)[0]
    if found := FROM_GITHUB.match(name):
        packages = [found[1].lower(), f"@{found[1].lower()}/", found[2].lower()]
    else:
        packages = [found[0].lower()] if (found := PACKAGE.match(WHERE_FROM.sub("", name))) else []
    for kind, names in VENDORS.items():
        listed = names.split()
        if any(p in listed or f"{p.split('/')[0]}/*" in listed for p in packages):
            return kind
    return None


def python_vendor(module: str) -> str | None:
    for kind, names in PYTHON.items():
        if any(f"{module}.".startswith(f"{n}.") for n in names.split()):
            return kind
    return None


def script_finds(path: str, text: str) -> Iterator[tuple[int, str]]:
    app = path.startswith(APP)
    for pattern in (NAMED, CALLED):
        for place, m in twice(pattern, text, "name"):
            if kind := vendor(m["name"]):
                yield place, f"imports the {kind} package {m['name']}"
            elif app and m["q"] == "`" and "${" in m["name"] and m["name"][0] not in "./@":
                yield place, HIDDEN
    if app:
        for m in BUILT.finditer(without_js_notes(text, words=False)):
            yield m.start(), HIDDEN


def address_finds(path: str, text: str) -> Iterator[tuple[int, str]]:
    if path.startswith(TESTS) or path.endswith("_test.py"):
        return
    if path.lower().endswith(SCRIPTS):
        found = twice(ADDRESS, text)
    else:
        found = ((m.start(), m) for m in ADDRESS.finditer(text) if not in_note(text, m.start(), "#"))
    for place, m in found:
        yield place, f"calls the {m.lastgroup} address {m[0].lower()}"


def python_finds(text: str) -> Iterator[tuple[int, str]]:
    for m in PY_IMPORT.finditer(text.replace("\\\n", "  ")):  # a line that goes on after a backslash is one line
        listed = re.sub(r"#[^\n]*", "", m[2] or m[3] or "").strip("( \t").split(",")
        names = [n.split()[0] for n in listed if n.strip()]
        for name in [f"{m[1]}.{n}" for n in names] or [m[1]] if m[1] else names:
            if kind := python_vendor(name):
                yield m.start(), f"imports the {kind} package {name}"


def package_finds(text: str) -> Iterator[tuple[int, str]]:
    """A package.json can give a company's package another name, and the import would then look harmless."""
    parts = json.loads(text)
    for part in ("dependencies", "devDependencies", "optionalDependencies", "peerDependencies"):
        for name, version in (parts.get(part) or {}).items():
            if str(version).startswith("npm:") and (kind := vendor(str(version))) and not vendor(name):
                yield 0, f"gives the {kind} package {version} the other name {name}"


def may_drop(path: str) -> bool:
    """Undo files, by their name, and the test database's own files. A file in migrations/ never may."""
    folder, _, name = path.rpartition("/")
    return "migrations" not in folder.split("/") and (name.startswith("UNDO_") or folder == "web/supabase/test")


def finds(path: str, text: str) -> list[tuple[int, str]]:
    """Every case in a file, by line. Two on one line count as two."""
    return [(text.count("\n", 0, place) + 1, what) for place, what in places(path, text)]


def places(path: str, text: str) -> list[tuple[int, str]]:
    low = path.lower()
    out = [(0, "is a .md file")] if low.endswith(NOTES) else []
    if low.endswith(".sql") and not may_drop(path):
        clean = without_sql_notes(text)
        for m in DROP.finditer(clean):
            out.append((m.start(), f"has {' '.join(m[0].split())[:90]}"))
    if path.startswith(CORE):
        return out
    if low.endswith((*SCRIPTS, ".py", ".sh")):
        out += address_finds(path, text)
    if low.endswith(SCRIPTS):
        out += script_finds(path, text)
    elif low.endswith(".py"):
        out += python_finds(text)
    elif low.endswith("/package.json"):
        out += package_finds(text)
    if low.endswith((*SCRIPTS, ".py")) and not path.startswith(TESTS) and not path.endswith("_test.py"):
        out += adapters.finds(path, text)
    return out


ADVICE = (
    ("is a .md", "Use a .yaml, .json or .py file."),
    ("has ", "Never drop in a feature. Give the new version one more input without a default, or a new name, and leave "
             "the old one for pages still open."),
    ("builds ", "Payment, storage and message adapters live in web/src/core/ only. Move it there."),
    ("reads ", "Only an adapter in web/src/core/ reads that key. Ask the adapter if it is ready."),
    ("", "Only web/src/core/ may do that. Call the adapter there."),
)


def changes(base: str) -> dict[str, str]:
    """Every file this branch adds or changes, saved in git or not, with the path it had before."""
    start = proof_check.merge_base(base, "HEAD")
    diff = start and proof_check.git("diff", "--name-status", "-M", "-z", start)
    new = proof_check.git("ls-files", "--others", "--exclude-standard", "-z")
    if not start or diff.returncode or new.returncode:
        sys.exit(f"build laws: git can't compare {base} with this branch; fetch the base branch with full history")
    out, parts = {f: f for f in new.stdout.split("\0") if f}, iter(diff.stdout.split("\0"))
    for status in parts:
        if status:
            old = next(parts)
            path = next(parts) if status[0] == "R" else old
            if status != "D":
                out[path] = old
    return out


def problems(base: str) -> list[str]:
    start, out = proof_check.merge_base(base, "HEAD"), []
    for path, old in sorted(changes(base).items()):
        file = proof_check.ROOT / path
        now = finds(path, file.read_text(errors="replace") if file.is_file() else "")
        if not now:
            continue
        old = path if path.lower().endswith(".sql") else old  # a renamed database file would run again
        was = proof_check.git("show", f"{start}:{old}")
        before = Counter(what for _, what in finds(old, was.stdout)) if not was.returncode else Counter()
        for line, what in now:
            if before[what] > 0:
                before[what] -= 1
                continue
            out.append(f"{path}:{line}: {what}. {next(a for key, a in ADVICE if what.startswith(key))}")
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="origin/main")
    ap.add_argument("--all", action="store_true")
    a = ap.parse_args()
    if a.all:
        for path in sorted(p for p in proof_check.git("ls-files", "-z").stdout.split("\0") if p):
            file = proof_check.ROOT / path
            for line, what in finds(path, file.read_text(errors="replace")) if file.is_file() else []:
                print(f"{path}:{line}: {what}")
        return 0
    found = problems(a.base)
    for p in found:
        print(p)
    print(f"build laws: {len(found)} problem(s)" + (". If one is only a note, start it with //" if found else ""))
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
