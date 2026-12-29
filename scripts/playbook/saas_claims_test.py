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
         "This app complies with CCPA.")
FINE = ("We are not SOC 2 certified.", "We don't claim to be HIPAA compliant.",
        "SOC 2 is not something we are certified for.",
        "Ask for your data under GDPR.", "certified farrier. HIPAA is a law.", "A certified vet signs the Coggins.",
        "associations and socks 2 for 1, verified", "pcie approved", 'keywords: "gdpr ccpa export delete"')
CARDS = ('<input autoComplete="cc-number" />', '<input name="cardNumber" />', "body: { cardNumber: value }",
         'form.set("card[number]", n)', '<input placeholder="1234 1234 1234 1234" />', '<Field id="cvc" />',
         "const card_cvc = 1")
NO_CARDS = ("Show the horse card. Number of runs: 3", "const cards = 4", 'name="card_title"',
            "stripe.checkout.sessions", "4242 results", "businessCardNumberOfPages(3)")


class Claims(unittest.TestCase):
    def test_false_claims(self) -> None:
        for text in FALSE:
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

    def test_badges(self) -> None:
        self.assertIn("SOC 2 badge", sl.badge_problem("web/public/soc2-badge.svg", set()))
        self.assertIsNone(sl.badge_problem("web/public/soc2-badge.svg", {"SOC 2"}))
        self.assertIsNone(sl.badge_problem("web/public/horse.svg", set()))

    def test_a_whole_app(self) -> None:
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(sl, "ROOT", Path(tmp)), \
                mock.patch.object(proof_check, "ROOT", Path(tmp)):
            for path, text in (("web/a.tsx", FALSE[0]), ("web/tests/a.tsx", FALSE[0]), ("docs/a.txt", FALSE[0])):
                (Path(tmp) / path).parent.mkdir(parents=True, exist_ok=True)
                (Path(tmp) / path).write_text(text)
            proof_check.git("init", "-q")
            proof_check.git("add", "-A")
            self.assertEqual([p.split(":")[0] for p in sl.problems({"app_folders": ["web/"]})[0]], ["web/a.tsx"])
            self.assertIn("is not one of", sl.problems({"certificates_held": ["Best App"]})[0][0])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
