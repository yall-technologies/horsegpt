import { test } from "node:test";
import assert from "node:assert/strict";
import { fill } from "../../src/features/chat-ai/domain/guided/actions/fill.ts";
import { writeHorseStory as spec } from "../../src/features/chat-ai/domain/guided/actions/specs/write-horse-story.ts";

const horses = [
  { id: "h1", name: "Junie" },
  { id: "h2", name: "Tuck", color: "Bay", breed: "Quarter Horse", sex: "gelding", foalYear: 2018 },
  { id: "h3", name: "Sunny Golden Girl", barnName: "Goldie", color: "Palomino", sex: "unknown" },
];
const run = (message, answers = {}) => fill(spec, { message, today: "2026-12-29", horses, records: { calendar: [], goals: [], ads: [], tags: [], shows: [] }, answers });
const args = (m, a) => { const r = run(m, a); assert.ok("args" in r, `${m} -> ${JSON.stringify(r)}`); return r.args; };
const asks = (m, field, a) => { const r = run(m, a); assert.ok("ask" in r, `${m} -> ${JSON.stringify(r)}`); assert.equal(r.ask.field, field, `${m} -> ${r.ask.text}`); };

test("the member's own words, as typed", () => {
  assert.deepEqual(args("write junie's story: she was born in a blizzard. We never looked back!"), { horse: "Junie", about: "she was born in a blizzard. We never looked back!" });
  assert.equal(args("write junie's story - she was born here").about, "she was born here");
  assert.equal(args('make tuck\'s about say: "Hi" she said "bye"').about, '"Hi" she said "bye"');
  assert.equal(args("make goldie's about say Sweetest mare in the barn").about, "Sweetest mare in the barn");
  assert.equal(args('set Tuck\'s bio to read "Tuck came to us in 2020"').about, "Tuck came to us in 2020");
  assert.equal(args("update the story for tuck: Tuck and Junie are pals, won 3 times last may").about, "Tuck and Junie are pals, won 3 times last may");
  assert.equal(args("can you change Junie's about section to say: not for sale, ever").about, "not for sale, ever");
});

test("from the record only", () => {
  assert.deepEqual(args("write a story for Tuck"), { horse: "Tuck", about: "Tuck is a bay Quarter Horse gelding. Tuck was foaled in 2018." });
  assert.equal(args("write goldie's story").about, "Sunny Golden Girl goes by Goldie. Goldie's color is palomino.");
  assert.equal(args("can you write an about page for tuck").horse, "Tuck");
  assert.equal(args("please write a short bio for Tuck").horse, "Tuck");
});

test("which mare is asked, not guessed", () => {
  asks("write tuck's story and junie's story", "horse");
  asks("write a new story for my mare", "horse");
});

test("questions and their replies", () => {
  asks("write junie's story", "about");
  assert.equal(args("write junie's story", { about: "She likes apples." }).about, "She likes apples.");
  asks("write a story", "horse");
  assert.equal(args("write a story", { horse: "Tuck" }).horse, "Tuck");
  asks("write a story for junie and tuck", "horse");
  asks("write junie's story:", "about");
  asks(`write junie's story: ${"a".repeat(2001)}`, "about");
  assert.equal(args(`write junie's story: ${"a".repeat(2001)}`, { about: "Short." }).about, "Short.");
});

test("left over words and unknown horses are never saved", () => {
  for (const m of ["write a story for tuck and make him sound fast", "write tuck's story, he won the state finals", "write a story for Rocket", "write a funny story about tuck from 2019"])
    assert.ok("ask" in run(m), `${m} -> ${JSON.stringify(run(m))}`);
});

test("gate", () => {
  for (const m of ["write a story for tuck", "write junie's story: hi", "make goldie's about say hi"]) assert.ok(spec.gate(m), m);
  for (const m of ["write down that junie got shots", "what does tuck's story say", "add to tuck's story: won a buckle", "add a milestone to tuck's story", "did you write tuck's story", "tell me about tuck", "make a note about tuck"]) assert.ok(!spec.gate(m), m);
});
