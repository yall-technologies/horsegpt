"""Fingerprint a saved HTML page the same way the weekly watcher does."""

import hashlib
import unittest

import page


class PageTest(unittest.TestCase):
    def test_visible_text_drops_script_and_collapses_space(self):
        html = "<html><script>secret()</script><p>WPRA  rule   book</p></html>"
        self.assertEqual(page.visible_text(html), "WPRA rule book")

    def test_hash_is_stable_for_the_same_words(self):
        text = page.visible_text("<p>Circuit rules</p>")
        digest = hashlib.sha256(text.encode()).hexdigest()
        self.assertEqual(digest, hashlib.sha256(b"Circuit rules").hexdigest())


if __name__ == "__main__":
    unittest.main()
