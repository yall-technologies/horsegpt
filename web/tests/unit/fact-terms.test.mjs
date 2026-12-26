// Unit tests for the horse wiki helpers (lib/fact-terms.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { searchTerms, scoreFact, trustFor, cleanFacts } from "../../src/features/chat-ai/domain/fact-terms.ts";

test("search terms keep names and years, drop filler words", () => {
  assert.deepEqual(searchTerms("Who won the 2026 Kentucky Derby?"), ["2026", "kentucky", "derby"]);
  assert.deepEqual(searchTerms("How has Kassie Mowry done lately?"), ["kassie", "mowry"]);
});
test("a fact that names the event scores higher than one that doesn't", () => {
  const t = searchTerms("Who won the 2026 Kentucky Derby?");
  const derby = scoreFact(t, { subject_ref: "2026 Kentucky Derby", field: "winner", value: "Sovereignty" });
  const other = scoreFact(t, { subject_ref: "2026 Preakness Stakes", field: "winner", value: "Journalism" });
  assert.equal(derby, 1);
  assert.ok(other < 0.5);
});
test("official association pages get trust 3", () => {
  assert.equal(trustFor("https://www.prorodeo.com/news/x"), 3);
  assert.equal(trustFor("https://www.wpra.com/standings"), 3);
  assert.equal(trustFor("https://somefan.blog/nfr"), 2);
});
test("facts from pages we did not read, or with missing parts, are dropped", () => {
  const read = ["https://a.com/1"];
  const out = cleanFacts([
    { subject_kind: "event", subject: " 2026 NFR  barrel racing ", field: "World Champion", value: "Kassie Mowry", url: "https://a.com/1", kind: "final_result", as_of: "2026-12-13" },
    { subject_kind: "event", subject: "2026 NFR", field: "winner", value: "X", url: "https://made-up.com" },
    { subject_kind: "event", subject: "", field: "winner", value: "X", url: "https://a.com/1" },
    { subject_kind: "nonsense", subject: "Y", field: "w", value: "Z", url: "https://a.com/1", as_of: "last week" },
  ], read);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], { subject_kind: "event", subject: "2026 NFR barrel racing", field: "world_champion", value: "Kassie Mowry", unit: null, as_of: "2026-12-13", url: "https://a.com/1", quote: null, kind: "final_result" });
  assert.equal(out[1].subject_kind, "other");
  assert.equal(out[1].as_of, null);
});
test("JSON is found in a model reply with fences or words around it", async () => {
  const { parseJsonObject } = await import("../../src/core/ai/parse-json.ts");
  assert.deepEqual(parseJsonObject('Here you go:\n```json\n{"facts": [{"value": "a } b"}]}\n```'), { facts: [{ value: "a } b" }] });
  assert.equal(parseJsonObject("no json here"), null);
  assert.deepEqual(parseJsonObject('{bad} then {"facts": []}'), { facts: [] });
});

test("a word inside another word is no match", () => {
  const fact = (value) => scoreFact(["gait", "score"], { subject_ref: "Sample Echo", field: "note", value });
  assert.equal(fact("litigaited and underscored"), 0);
  assert.equal(fact("Gaits and scores"), 1);
});
