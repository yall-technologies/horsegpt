"""Does the claims guard catch a false claim and a card box, and leave ordinary words alone?"""

import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import proof_check
import saas_claims as sl

FALSE = ("We are SOC 2 certified.", "SOC2 Type II compliant", "Certified to ISO/IEC 27001:2022",
         "<b>HIPAA</b> compliant", "fully compliant with the GDPR",
         "our ISO 42001 certification", "PCI-DSS Level 1 certified",
         "Audited every year for SOC 2", "Certificado ISO 27001", "Cumplimos con el GDPR", "SOC 2\n   attested",
         "This app complies with CCPA.", "SOC 2 Type II", "Our SOC 2 report is available on request",
         "We hold a SOC 2 Type II report", "ISO 27001 registered", "Meets PCI DSS Level 1", "GDPR-ready",
         "HIPAA secure", "We follow GDPR", "We passed our SOC 2 audit", "PCI compliant", "HITRUST certified",
         "SOC 1 certified", "We have SOC 2", "holds ISO 27001", "PCI DSS Level One provider",
         "Type 2 SOC certified", "SOC2_certified", "isSoc2Certified: true", "SOC&nbsp;2 certified",
         "SOC 2&reg; certified", "SOC <b>2</b> certified", '{ badge: "SOC 2", certified: true }',
         # The way page code writes it: what counts is what a person ends up seeing.
         'We are SOC 2{" "}<strong>certified</strong>', 'HorseGPT is{" "}<b>HIPAA</b>{" "}compliant',
         "SOC 2{' '}certified", 'SOC 2 {"certified"}', '{t("SOC 2")} certified', "SOC 2 {/* note */} certified",
         "<h3>SOC 2</h3>\n\n<p>Certified</p>", '<b className="' + "wide " * 60 + '">SOC 2</b> certified',
         "SOC <!-- note -->2 certified", '<a onClick={() => go("x")}>SOC 2</a> certified', "SOC 2 ✓", "✅ HIPAA",
         "soc2: true",
         "HIPAA: yes",
         '<img alt="SOC 2 certified" />', '<Badge name="SOC 2" status="certified" />', "SOC\\u00a02 certified",
         "SOC&#160;2 certified", "SOC\u20112 certified", "SOC\u00a02 certified", "SOC 2 (Type II)")
# A "not" about something else doesn't take the claim back, and another company's papers aren't ours.
STILL_FALSE = ("Don't worry, we're SOC 2 certified.", "Don’t worry, we’re SOC 2 certified.",
               "No surprises: HIPAA compliant.", "There's no safer app - we are SOC 2 certified.",
               "Without a doubt HIPAA compliant", "SOC 2 no longer pending, certified", "Not only SOC 2 certified",
               "No, we are SOC 2 certified", "No contract, SOC 2 certified",
               "HorseGPT with Stripe is PCI DSS certified", "Stripe is PCI DSS certified and so are we",
               "Stripe is PCI DSS certified, and we are too",
               "Stripe is PCI DSS certified and HorseGPT is as well",
               "HorseGPT with <b>Stripe</b> is PCI DSS certified",
               "Like Stripe, we are PCI DSS certified", "Our app is PCI DSS certified")
FINE = ("We are not SOC 2 certified.", "We don't claim to be HIPAA compliant.",
        "SOC 2 is not something we are certified for.",
        "Ask for your data under GDPR.", "certified farrier. HIPAA is a law.", "A certified vet signs the Coggins.",
        "None of our pages say SOC 2 certified", "We never say we are SOC 2 certified.", "We have no SOC 2 report.",
        "We aren’t HIPAA compliant", "not SOC 2 or ISO 27001 certified", "without a SOC 2 certificate",
        "soc2Certified: false", "Stripe is PCI DSS certified, and we never see your card.",
        "Stripe holds a SOC 2 Type II report.",
        "GDPR: verified accounts only", "GDPR export report", "CPRA registered member",
        "// SOC-22 report, SOC-23 certified",
        "Research doc: SOC 2, ISO 9001, SLSA', 'APPROVED_FOR_BUILD'", "CPRA approved barrel race",
        '<p>We are <b>not</b>{" "}\n  SOC 2 certified</p>', "<!-- SOC 2 -->certified farrier",
        "associations and socks 2 for 1, verified", "pcie approved", 'keywords: "gdpr ccpa export delete"')
CARDS = ('<input autoComplete="cc-number" />', '<input name="cardNumber" />', "body: { cardNumber: value }",
         'form.set("card[number]", n)', '<input placeholder="1234 1234 1234 1234" />', '<Field id="cvc" />',
         "const card_cvc = 1", "<label>Card number<input value={n} /></label>", '<TextField label="Card number" />',
         '<input aria-label="Card number" />', '"pay.card": "Card number *"', '"Número de tarjeta"',
         'const [cardNumber, setCardNumber] = useState("")', "onChange={(e) => setCardNumber(e.target.value)}",
         '<input name="ccnum" />', '<input name="cc_number" />', "save({ ccNumber, zip })", '<input name="pan" />',
         "card: { number, exp_month, exp_year, cvc }", '"card": {\n  "number": n,\n  "exp": e }',
         "<label>CVV</label>", 'q["payment_method_data[card][number]"]', "<label>Card number (16 digits)</label>",
         '<Field label="Card number (no spaces)" name="a" />',
         "<label>Type the 16 digits of your card number here</label>",
         '<label>Card{" "}<b>number</b></label>', "<div>Card number without spaces</div>",
         '{ hint: "Your card number" }',
         "<label>Card number (do not use spaces)</label>", '<Field label="CVC code" />',
         "<label>Number on card</label>",
         "<Input value={card.number} />", "<input onChange={(e) => setCard({ ...card, number: e.target.value })} />",
         "z.object({ digits, cvc: z.string() })", 'placeholder="•••• •••• •••• ••••"', '<input name="creditCard" />',
         "card.cvc = v")
NO_CARDS = ("Show the horse card. Number of runs: 3", "const cards = 4", 'name="card_title"',
            "HorseGPT never sees your card number.</p>", '"We don\'t keep your full card number."',
            "function isCardNumber(raw: string)", "card: { brand, last4, exp_month }", "card: { title, number }",
            "raceCard.number", "deck.map((card) => card.number)", "<label>Punch card number</label>",
            '<Note title="We never see your card number" />', "<p>Your card number isn't kept by us</p>",

            "(card|bank|routing|iban|acct|cvv|ssn)", "stripe.checkout.sessions", "4242 results",
            "businessCardNumberOfPages(3)")


class Claims(unittest.TestCase):
    def test_false_claims(self) -> None:
        for text in FALSE:
            self.assertEqual(len(sl.claims(text, set())), 1, text)

    def test_a_no_about_something_else_hides_nothing(self) -> None:
        for text in STILL_FALSE:
            self.assertEqual(len(sl.claims(text, set())), 1, text)

    def test_ordinary_words(self) -> None:
        for text in FINE:
            self.assertEqual(sl.claims(text, set()), [], text)

    def test_only_the_one_that_is_held_may_be_said(self) -> None:
        self.assertEqual(sl.claims(FALSE[0], {"SOC 2"}), [])
        self.assertEqual(len(sl.claims(FALSE[0], {"ISO 27001"})), 1)

    def test_card_boxes(self) -> None:
        for text in CARDS:
            self.assertTrue(sl.file_problems("web/a.tsx", text, set()), text)
        for text in NO_CARDS:
            self.assertEqual(sl.file_problems("web/a.tsx", text, set()), [], text)

    def test_only_files_nobody_is_shown_are_passed_over(self) -> None:
        for path in ("web/app/test/page.tsx", "web/app/(site)/tests/page.tsx", "web/src/features/e2e/page.tsx",
                     "app/tests/page.tsx", "web/public/test/a.html", "web/content/tests/a.json", "web/app/x.spec.json",
                     "web/src/app/__tests__/page.tsx"):
            self.assertIsNone(sl.TESTS.search(path), path)
        for path in ("web/tests/unit/a.mjs", "tests/a.py", "web/supabase/test/a.mjs", "web/src/a.test.ts",
                     "web/__tests__/a.tsx"):
            self.assertIsNotNone(sl.TESTS.search(path), path)

    def test_the_line_it_names(self) -> None:
        text = 'a\n<p\n  id="x">\n  We are SOC 2{" "}\n  <b>certified</b></p>\n\n'
        text += '<label>\n  Card number (16 digits)</label>'
        said = [p.split(":")[1] for p in sl.file_problems("web/a.tsx", text, set())]
        self.assertEqual(said, ["4", "7"])

    def test_badges(self) -> None:
        self.assertIn("SOC 2 badge", sl.badge_problem("web/public/soc2-badge.svg", set()))
        self.assertIsNone(sl.badge_problem("web/public/soc2-badge.svg", {"SOC 2"}))
        self.assertIsNone(sl.badge_problem("web/public/horse.svg", set()))

    def test_a_whole_app(self) -> None:
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(sl, "ROOT", Path(tmp)), \
                mock.patch.object(proof_check, "ROOT", Path(tmp)):
            for path, text in (("web/a.tsx", FALSE[0]), ("web/tests/a.tsx", FALSE[0]),
                               ("web/app/test/page.tsx", CARDS[1]), ("docs/a.txt", FALSE[0])):
                (Path(tmp) / path).parent.mkdir(parents=True, exist_ok=True)
                (Path(tmp) / path).write_text(text)
            proof_check.git("init", "-q")
            proof_check.git("add", "-A")
            self.assertEqual([p.split(":")[0] for p in sl.problems({"app_folders": ["web/"]})[0]],
                             ["web/a.tsx", "web/app/test/page.tsx"])
            self.assertIn("is not one of", sl.problems({"certificates_held": ["Best App"]})[0][0])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
