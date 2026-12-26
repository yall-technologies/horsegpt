// Horse cards, reaching people with no account, followed-horse news, and the downloaded record.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardRefused, isOpenCard, readCard } from "../../src/features/my-horses/domain/card.ts";
import { readContact } from "../../src/features/my-horses/domain/person-contact.ts";
import { newsOrder } from "../../src/features/my-horses/domain/news.ts";
import { recordFile } from "../../src/features/my-horses/domain/record-file.ts";

const form = (fields) => { const f = new FormData(); for (const [k, v] of fields) f.append(k, v); return f; };

test("a card needs a name and a last day inside Admin's limit, and only known parts", () => {
  const read = (label, ends, ...parts) => readCard(form([["label", label], ["ends", ends], ...parts.map((p) => ["part", p])]), "2026-05-01", 30);
  assert.deepEqual(read(" The  hauler ", "2026-05-08", "results", "bank"), { ok: true, values: { label: "The hauler", ends_on: "2026-05-08", parts: ["results"], note: null } });
  assert.match(read("", "2026-05-08").message, /who/);
  assert.match(read("Hauler", "").message, /last day/);
  assert.match(read("Hauler", "2026-04-30").message, /hasn't passed/);
  assert.match(read("Hauler", "2026-06-15").message, /up to 30 days/);
  assert.equal(isOpenCard({ ends_on: "2026-05-01", stopped_at: null }, "2026-05-01"), true);
  assert.equal(isOpenCard({ ends_on: "2026-04-30", stopped_at: null }, "2026-05-01"), false);
  assert.match(cardRefused("HG_LIMIT: 20"), /20 open cards/);
});

test("a phone and an email are checked, and either can be left empty", () => {
  assert.deepEqual(readContact(form([["phone", " (801) 555-0100 "]])), { ok: true, phone: "(801) 555-0100", email: "" });
  assert.equal(readContact(form([["phone", "123"]])).ok, false);
  assert.equal(readContact(form([["email", "nope"]])).ok, false);
});

test("a missing horse comes before newer news", () => {
  const n = (id, at, urgent) => ({ id, at, urgent, horse: "", words: "", href: "" });
  assert.deepEqual(newsOrder([n("old", "2026-01-01"), n("new", "2026-03-01"), n("missing", "2026-02-01", true)]).map((x) => x.id), ["missing", "new", "old"]);
});

test("the download keeps commas and quotes, and a cell can't run as a formula", () => {
  const file = recordFile([["Name", "Echo, Jr"], ["Dam", null]], [{ id: "1", day: "2026-01-01", kind: "care", label: "Health", title: "=HYPERLINK(1)", note: 'He said "fine"' }]);
  assert.ok(file.includes('Name,"Echo, Jr"') && !file.includes("Dam"));
  assert.ok(file.includes(`2026-01-01,Health,'=HYPERLINK(1),"He said ""fine"""`));
});
