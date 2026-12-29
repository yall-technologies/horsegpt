#!/usr/bin/env python3
"""Changed code, buttons, numbers, looks and touchy words never pass for plain wording.
Usage: python3 scripts/harness/plain_test.py"""

import unittest

from plain import only_words

SAME = (("<p>Pick a day, then go.</p>", "<p>Choose a day, then go.</p>"),
        ("<h1>Hello {name}</h1>", "<h1>Welcome {name}</h1>"), ("<Card/><p>Good</p>", "<Card/><p>Great</p>"),
        ("<Link>x</Link><p>It&apos;s here</p>", "<Link>x</Link><p>It’s ready</p>"))
BUTTONS = (("<button>I need a hand now</button>", "<button>All is fine</button>"),
           ("<button onClick={() => { go() }}><p>Go</p></button>",
            "<button onClick={() => { go() }}><p>Wait</p></button>"),
           ("<Link href={x}><div><p>Go</p></div></Link>", "<Link href={x}><div><p>Wait</p></div></Link>"),
           ("<Card><p>Go</p></Card>", "<Card><p>Wait</p></Card>"), ("<b>Go</b>", "<b>Wait</b>"),
           ("<div onClick={go}><p>Go</p></div>", "<div onClick={go}><p>Wait</p></div>"),
           ("<p role={x}>Go</p>", "<p role={x}>Wait</p>"), ('<img alt="Barn"/>', '<img alt="Horse"/>'))
CODE = (("{a ? <A/> : isOwner ? <B/> : <C/>}", "{a ? <A/> : isGuest ? <B/> : <C/>}"),
        ("if (x) return <A/>\n else return <B/>", "if (x) return <A/>\n return <B/>"),
        ("a ? b as T<A> : mine as T<A>", "a ? b as T<A> : all as T<A>"),
        ("a ? b as T <A> : mine as T <A>", "a ? b as T <A> : all as T <A>"),
        ("// note\nstop()", "// note stop()"), ("mine && <b>x</b>", "true && <b>x</b>"),
        ("n > 18 ? <A/> : null", "n > 13 ? <A/> : null"), ("useState<boolean>(true)", "useState<boolean>(false)"),
        ('["<p>", isTeam, "<b>"]', '["<p>", isAll, "<b>"]'), ("['<p>', isTeam, '<b>']", "['<p>', isAll, '<b>']"),
        ('const x = {a}; let alt="one"', 'const x = {a}; let alt="two"'), ("[<A/>, mine]", "[<A/>, all]"),
        ("<option>Mine</option>", "<option>Ours</option>"), ("<textarea>a</textarea>", "<textarea>b</textarea>"),
        ("<style>.a {x}</style>", "<style>.report {x}</style>"))
LOOKS = tuple(('<p className="p-2">x</p>', f'<p className="{look}">x</p>') for look in
              ("scale-0", "fixed -left-full", "absolute -left-[9999px]", "p-3"))
TOUCHY = (("<p>Give 10 mg.</p>", "<p>Give 100 mg.</p>"), ("<p>Costs little</p>", "<p>Is cheap</p>"),
          ("<p>Rides are yours</p>", "<p>Rides are public</p>"), ("<p>Open to teens</p>", "<p>Open to riders</p>"),
          ("<p>You can&apos;t undo this</p>", "<p>You can undo this</p>"), ("<p>Not ready</p>", "<p>Ready</p>"),
          ("<p>Call for help</p>", "<p>Call a friend</p>"))


class Plain(unittest.TestCase):
    def test_new_wording_is_plain(self) -> None:
        for a, b in SAME:
            with self.subTest(b):
                self.assertTrue(only_words(a, b))

    def test_anything_else_is_a_persons(self) -> None:
        for a, b in (*CODE, *BUTTONS, *LOOKS, *TOUCHY):
            with self.subTest(b):
                self.assertFalse(only_words(a, b))
                self.assertFalse(only_words(b, a))


if __name__ == "__main__":
    unittest.main()
