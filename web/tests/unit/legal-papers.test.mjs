// DealPapers' rules: reading the boxes of a contract, where a paper stands for each side, how a horse is named, and what a refusal says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { isUuid, say } from "../../src/features/legal-papers/domain/form.ts";
import { horseWords } from "../../src/features/legal-papers/domain/horse-words.ts";
import { groupOf, pageHref, pageOf, stateOf } from "../../src/features/legal-papers/domain/paper.ts";
import { planState } from "../../src/features/legal-papers/domain/care-plan.ts";
import { paperProblem } from "../../src/features/legal-papers/domain/problems.ts";
import { readFacts } from "../../src/features/legal-papers/domain/read-facts.ts";
import { inBox } from "../../src/features/legal-papers/domain/template.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const ES = JSON.parse(read("src/core/i18n/es-ui.json"));
const box = (key, type, required = true) => ({ key, label: `Box ${key}`, type, required });

test("money goes in as cents and back to its box, and an empty box is left out", () => {
  const f = [box("price", "money"), box("days", "number"), box("on", "date"), box("note", "long", false)];
  const got = readFacts(f, (k) => ({ price: "$1,250.50", days: " 30 ", on: "2027-01-20", note: "  " })[k]);
  assert.deepEqual(got, { facts: { price: "125050", days: "30", on: "2027-01-20" } });
  assert.deepEqual([inBox(f[0], got.facts), inBox(f[0], { price: "450000" }), inBox(f[1], got.facts), inBox(f[3], got.facts)], ["1250.50", "4500", "30", ""]);
});
test("a box that can't be read is named, and the sentence before the name is in the Spanish list", () => {
  for (const [type, typed] of [["money", "a lot"], ["money", "-5"], ["money", "1.234"], ["number", "3.5"], ["date", "January 20"]]) {
    const r = readFacts([box("x", type)], () => typed);
    assert.ok("problem" in r, `${type} took "${typed}"`);
    const said = say(false, r.problem);
    assert.equal(said.about, "Box x");
    assert.ok(ES[said.message], said.message);
  }
});
test("where a paper stands, for its maker and for the other side", () => {
  const p = (x) => ({ owner_id: "me", counterparty_id: "you", status: "draft", made_here: true, sent_at: "2027-01-01", off_at: null, owner_signed: null, other_signed: null, hand_signed_on: null, ...x });
  assert.equal(groupOf(p({ sent_at: null }), "me"), "draft");
  assert.deepEqual([groupOf(p({}), "me"), groupOf(p({}), "you")], ["you", "you"]);
  assert.deepEqual([groupOf(p({ owner_signed: "A" }), "me"), groupOf(p({ owner_signed: "A" }), "you")], ["them", "you"]);
  assert.deepEqual([groupOf(p({ off_at: "2027-01-02" }), "you"), groupOf(p({ status: "signed", off_at: null }), "me")], ["off", "signed"]);
  // A deal's paper was never "sent": it waits for a name from the start.
  assert.equal(groupOf(p({ made_here: false, sent_at: null }), "me"), "you");
  assert.equal(stateOf(p({ status: "signed", hand_signed_on: "2027-01-01" }), "me"), "Signed on paper");
});
test("a care plan says where it stands, and first of all when the horse is gone", () => {
  const p = (x) => ({ still_owner: true, shared_at: "2027-01-01", answer: null, ...x });
  assert.deepEqual([planState(p({ still_owner: false, answer: "yes" })), planState(p({ shared_at: null })), planState(p({})), planState(p({ answer: "yes" })), planState(p({ answer: "no" }))],
    ["You no longer own this horse", "Not shared", "Waiting for an answer", "They said yes", "They said no"]);
});
test("a horse is named from its own page only, with nothing made up", () => {
  const h = { id: "1", name: "Sample Rose", barn_name: null, foal_year: null, color: null, breed: null, sex: null, registry_ref: null, markings: null };
  assert.equal(horseWords(h), "Sample Rose");
  assert.equal(horseWords({ ...h, barn_name: "Rose", foal_year: 2018, color: "Bay", sex: "mare", registry_ref: "X1" }), "Sample Rose, called Rose (foaled 2018, Bay mare, registration X1)");
});
test("every refusal the database can give has words a member can act on, and they are in the Spanish list", () => {
  const sql = readdirSync(new URL("../../supabase/migrations", import.meta.url)).filter((f) => f.startsWith("2026122705")).map((f) => read(`supabase/migrations/${f}`)).join("\n");
  const codes = new Set([...sql.matchAll(/raise exception '(HG_[A-Z_]+)/g)].map((m) => m[1]));
  assert.ok(codes.size > 10);
  for (const code of codes) {
    const words = paperProblem(`${code}: Sample box`);
    assert.ok(words, `${code} has no words`);
    assert.ok(ES[say(false, words).message], `${code} has no Spanish: ${words}`);
  }
  assert.equal(paperProblem("connection reset"), null);
});
test("only a whole id opens a paper", () => {
  assert.deepEqual([isUuid("6f9619ff-8b86-4d01-b42d-00cf4fc964ff"), isUuid("6f9619ff"), isUuid(undefined)], [true, false, false]);
});

test("the page of papers in the address: counted from 1 there, and anything odd is the first page", () => {
  assert.deepEqual(["2", "1", "0", "-1", "x", "1e3", undefined, ["2"]].map(pageOf), [1, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual([pageHref(0), pageHref(1), pageOf(new URL(pageHref(4), "https://x.test").searchParams.get("page"))], ["/deal-papers", "/deal-papers?page=2", 4]);
});
