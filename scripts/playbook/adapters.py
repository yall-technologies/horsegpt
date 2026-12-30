"""Finds a payment, storage or message adapter: the code that stands between the app and an outside company. Law BL-2 in
AGENTS.yaml keeps them in web/src/core/. build_laws.py runs this on every file outside it. Two things give one away:
  1. It is named and built as one: a type, class, object or function called PaymentProvider, fileAdapter, EmailGateway
     and so on, or an object, class or function that says it is one (": PaymentProvider = {", "implements FileAdapter").
     Using one is fine: importing the type, taking it as an input, keeping it in a variable.
  2. It reads the company's secret key, like STRIPE_SECRET_KEY. Whoever holds the key makes the calls. The secret that
     proves an incoming payment notice is real is not that key.
An adapter with a plain name, whose key comes in from somewhere else, is not caught. A reviewer has to see that one."""

import re
from collections.abc import Iterator

from readings import in_note, twice

KINDS = {
    "payment": "payment payments pay card cards checkout billing refund refunds payout payouts stripe paypal",
    "storage": "storage file files upload uploads blob blobs bucket buckets",
    "message": "message messages messaging notification notifications notify email emails mail sms text texts push "
               "alert alerts",
}
ENDS = {"provider", "adapter", "gateway", "driver", "transport"}
ALONE = {"notifier": "message", "mailer": "message", "texter": "message"}
WORDS = re.compile(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+")
NAME = r"(?P<name>[A-Za-z_$][\w$]*)"
TYPE = r"(?:[\w$]+\.)*" + NAME + r"(?:<[^=;{}()]*>)?"
INPUTS = r"\((?:[^()]|\([^()]*\))*\)"
BUILDS = tuple(re.compile(p) for p in (
    rf"\b(?:type|interface|class|enum)\s+{NAME}(?=\s*(?:[<={{(:]|extends\b|implements\b))",
    rf"\bfunction\s*\*?\s*{NAME}(?=\s*[<(])",
    rf"\b(?:const|let|var)\s+{NAME}\s*(?::[^=;]+)?=\s*(?:\{{|(?:async\s*)?(?:function\b|class\b|{INPUTS}\s*(?::[^=;]+)?=>|\w+\s*=>))",
    rf"\b(?:const|let|var)\s+[\w$]+\s*:\s*{TYPE}\s*=\s*\{{",
    rf"\)\s*:\s*{TYPE}\s*(?:=>|\{{)",
    rf"\bimplements\s+(?:[\w$.<>]+\s*,\s*)*{TYPE}",
    rf"\}}\s*(?:as|satisfies)\s+{TYPE}",
))
PY_BUILDS = (re.compile(rf"^[ \t]*(?:class|(?:async[ \t]+)?def)[ \t]+{NAME}", re.M),
             re.compile(rf"^[ \t]*class[ \t]+\w+\((?:[\w. ]+,)*[ \t]*(?:\w+\.)*{NAME}", re.M))
COMPANIES = {
    "payment": "STRIPE BRAINTREE PAYPAL SQUARE ADYEN RAZORPAY PLAID MOLLIE LEMONSQUEEZY LEMON_SQUEEZY PADDLE DWOLLA "
               "COINBASE",
    "storage": "AWS S3 R2 BLOB GCS CLOUDINARY UPLOADTHING MINIO IMAGEKIT DROPBOX BACKBLAZE B2",
    "message": "RESEND SENDGRID MAILGUN POSTMARK BREVO MAILJET TWILIO TELNYX VONAGE NEXMO MESSAGEBIRD PLIVO VAPID "
               "ONESIGNAL",
}
KEY = "|".join(rf"(?P<{k}>(?:{'|'.join(v.split())})_(?!\w*(?:WEBHOOK|PUBLI))(?:[A-Z0-9]+_)*"
               r"(?:KEY|TOKEN|SECRET|PASSWORD|SID))"
               for k, v in COMPANIES.items())
# env.NAME, "NAME" on its own in quotes, or { NAME } taken out of the settings; not the name inside a sentence
READS = re.compile(rf"""(?:(?<=env\.)|(?<=['"`])(?=\w+['"`])|(?<=[{{,])\s*(?=\w+\s*[,}}:=]))(?P<key>{KEY})\b""")


def kind_of(name: str) -> str | None:
    words = [w.lower() for w in WORDS.findall(name)]
    if words and words[-1] in ALONE:
        return ALONE[words[-1]]
    if words and words[-1] in ENDS:
        return next((k for k, v in KINDS.items() if set(words) & set(v.split())), None)
    return None


def hits(pattern: re.Pattern, path: str, text: str, group: str) -> Iterator[tuple[int, re.Match]]:
    if not path.lower().endswith(".py"):
        return twice(pattern, text, group)
    return ((m.start(group), m) for m in pattern.finditer(text) if not in_note(text, m.start(group), "#"))


def finds(path: str, text: str) -> Iterator[tuple[int, str]]:
    seen, page = set(), path.lower().endswith((".tsx", ".jsx"))
    for pattern in PY_BUILDS if path.lower().endswith(".py") else BUILDS:
        for place, m in hits(pattern, path, text, "name"):
            if place in seen or not (kind := kind_of(m["name"])):
                continue
            # In a page file <NotificationProvider> is React's word for a part of the page
            if page and m["name"].endswith("Provider") and re.match(r"(?:function|const|let|var)\b", m[0]):
                continue
            seen.add(place)
            yield place, f"builds the {kind} adapter {m['name']}"
    for place, m in hits(READS, path, text, "key"):
        yield place, f"reads the {next(k for k in COMPANIES if m[k])} key {m['key']}"
