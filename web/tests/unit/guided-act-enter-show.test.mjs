// Entering a show by chat: a wrong entry is the worst case, so every doubt is one question.
import test from "node:test";
import assert from "node:assert/strict";
import { fill } from "../../src/features/chat-ai/domain/guided/actions/fill.ts";
import { enterShow } from "../../src/features/chat-ai/domain/guided/actions/specs/enter-show.ts";
import { bare } from "../../src/features/chat-ai/domain/guided/actions/order.ts";
import { TODAY, HORSES, RECORDS } from "./guided-act-fixtures.mjs";

const open = (id, name) => ({ id, name });
const SHOWS = [
  { slug: "cedar-hollow-classic", name: "Cedar Hollow Classic", on: "2027-01-09", place: "Hollow Arena, Stanton, TX", classes: [open("c-open", "Open 4D"), open("c-youth", "Youth 4D"), open("c-poles", "Open Poles")] },
  { slug: "cedar-hollow-finals", name: "Cedar Hollow Finals", on: "2027-02-13", place: "Hollow Arena, Stanton, TX", classes: [open("f-open", "Open 4D")] },
  { slug: "maple-creek-jackpot", name: "Maple Creek Jackpot", on: "2027-01-16", place: "Brady, TX", classes: [open("m-open", "Open 5D"), open("m-sen", "Senior Barrels")] },
  { slug: "frost-bite-rodeo", name: "Frost Bite Rodeo", on: "2027-01-23", place: "Llano, TX", classes: [] },
];
const read = (message, answers = {}, shows = SHOWS, horses = HORSES) => fill(enterShow, { message, today: TODAY, horses, records: { ...RECORDS, shows }, answers });
const gate = (m) => enterShow.gate(bare(m));
const entry = (slug, id, horse, more = {}) => ({ args: { event_slug: slug, class_id: id, horse, ...more } });
const asks = (got, field, words) => {
  assert.equal(got.ask?.field, field, JSON.stringify(got));
  if (words) assert.match(got.ask.text, words);
};

const RIGHT = [
  ["pls enter biscuit cedar hollow classic open 4d thx", entry("cedar-hollow-classic", "c-open", "Biscuit")],
  ["enter Biscuit in Cedar Hollow Classic open 4d, Kay riding", entry("cedar-hollow-classic", "c-open", "Biscuit", { rider_name: "Kay" })],
  ["enter Biscuit in the open 4D at the Cedar Hollow Classic", entry("cedar-hollow-classic", "c-open", "Biscuit")],
  ["Enter Dusty in youth 4d at cedar hollow classic please", entry("cedar-hollow-classic", "c-youth", "Dusty")],
  ["sign me up for the poles at the Cedar Hollow Classic with Biscuit", entry("cedar-hollow-classic", "c-poles", "Biscuit")],
  ["put Biscuit in the open 4D at cedar hollow finals", entry("cedar-hollow-finals", "f-open", "Biscuit")],
  ["enter biscuit in the open 4d on Jan 9", entry("cedar-hollow-classic", "c-open", "Biscuit")],
  ["can you enter Dusty in the senior barrels at Maple Creek", entry("maple-creek-jackpot", "m-sen", "Dusty")],
  ["enter Maple in the open 5D at the Maple Creek jackpot", entry("maple-creek-jackpot", "m-open", "Maple")],
  ["put Dusty in the open 5d at the Brady jackpot", entry("maple-creek-jackpot", "m-open", "Dusty")],
  ["enter Biscuit in open 4D at Cedar Hollow Classic with Kay riding", entry("cedar-hollow-classic", "c-open", "Biscuit", { rider_name: "Kay" })],
  ["enter Biscuit in open 4D at Cedar Hollow Classic, late draw", entry("cedar-hollow-classic", "c-open", "Biscuit", { start_pref: "late" })],
  ["enter Biscuit in open 4D at Cedar Hollow Classic. note: needs a stall", entry("cedar-hollow-classic", "c-open", "Biscuit", { notes: "needs a stall" })],
];
for (const [message, want] of RIGHT) test(`entry: ${message}`, () => {
  assert.ok(gate(message));
  assert.deepEqual(read(message), want);
});

test("two similar shows: asked, then the reply picks one", () => {
  const message = "enter Biscuit in the open 4D at Cedar Hollow";
  asks(read(message), "show", /Cedar Hollow Classic.*Cedar Hollow Finals/);
  assert.deepEqual(read(message, { show: "the finals" }), entry("cedar-hollow-finals", "f-open", "Biscuit"));
  assert.deepEqual(read(message, { show: "the one on Jan 9" }), entry("cedar-hollow-classic", "c-open", "Biscuit"));
});
test("no show named: up to four are named", () => {
  asks(read("enter Biscuit in the open 4D"), "show", /Which show do you mean/);
  assert.deepEqual(read("enter Biscuit in the open 4D", { show: "Cedar Hollow Classic" }), entry("cedar-hollow-classic", "c-open", "Biscuit"));
});
test("two similar classes: asked, then answered", () => {
  const message = "enter Biscuit in the 4D at Cedar Hollow Classic";
  asks(read(message), "class", /Open 4D.*Youth 4D/);
  assert.deepEqual(read(message, { class: "youth" }), entry("cedar-hollow-classic", "c-youth", "Biscuit"));
});
test("no class said", () => asks(read("enter Biscuit at the Cedar Hollow Classic"), "class", /Open 4D, Youth 4D, Open Poles/));
test("a class that is closed or not there names the open ones", () => {
  asks(read("enter Biscuit in the senior 4D at Cedar Hollow Classic"), "class", /Open 4D/);
  asks(read("enter Biscuit in the breakaway at Cedar Hollow Classic"), "class", /Open for entries/);
});
test("a show with nothing open", () => asks(read("enter Biscuit at the Frost Bite Rodeo"), "show", /No class is open/));
test("no shows at all saves nothing", () => asks(read("enter Biscuit in the open 4D at Cedar Hollow", {}, []), "show", /haven't entered anything/));
test("no horse said, then answered", () => {
  const message = "sign me up for the open 5D at Maple Creek";
  asks(read(message), "horse", /Which horse/);
  assert.deepEqual(read(message, { horse: "Dusty" }), entry("maple-creek-jackpot", "m-open", "Dusty"));
});
test("a horse that isn't theirs never gets in", () => {
  const message = "enter Rocket in the open 4D at Cedar Hollow Classic";
  asks(read(message), "horse");
  asks(read(message, { horse: "Dusty" }), "extra", /Rocket/i);
});
test("two horses: one at a time", () => asks(read("enter Biscuit and Dusty in the open 4D at Cedar Hollow Classic"), "horse", /one horse at a time/));
test("a show that only shares a word is not taken", () => {
  const got = read("enter Biscuit in the open 4D at the Cedar Ridge show");
  assert.ok(got.ask, JSON.stringify(got));
});
test("a day that doesn't fit the show is asked", () => asks(read("enter Biscuit in the open 4D at Cedar Hollow Classic on Jan 30"), "show"));
test("a vague rider is asked, then named", () => {
  const message = "enter Biscuit in open 4D at Cedar Hollow Classic with my daughter riding";
  asks(read(message), "rider", /rider's name/);
  assert.deepEqual(read(message, { rider: "Kay" }), entry("cedar-hollow-classic", "c-open", "Biscuit", { rider_name: "Kay" }));
});
test("unexplained details are never dropped", () => {
  for (const extra of ["and a stall", "with 2 go rounds", "as a time only", "not the early draw"]) {
    const got = read(`enter Biscuit in open 4D at Cedar Hollow Classic ${extra}`);
    assert.ok(got.ask, `${extra}: ${JSON.stringify(got)}`);
  }
});
test("questions and other jobs are not gated", () => {
  for (const m of [
    "when is the Cedar Hollow show?", "what classes are open at Maple Creek", "did I enter Biscuit in the Classic?",
    "how do I enter a show", "remind me to enter the Cedar Hollow show", "paid the entry fee for the show",
    "put 40 in for fuel", "enter Dusty's temp in the record", "Biscuit ran great at the jackpot",
  ]) assert.equal(gate(m), false, m);
});
test("a class word in a show's name never picks the show", () => {
  const shows = [...SHOWS, { slug: "spring-open", name: "Spring Open", on: "2027-03-06", place: "Mason, TX", classes: [open("s", "Open 4D")] }];
  asks(read("enter Biscuit in the open 4D", {}, shows), "show");
});
test("another show's name that shares one word is not entered", () => {
  const got = read("enter Biscuit in the open 5D at Willow Creek");
  assert.ok(got.ask, JSON.stringify(got));
});
test("a reply that pushes back or wanders picks nothing", () => {
  asks(read("enter Biscuit in the open 4D at Cedar Hollow", { show: "not the finals" }), "show");
  asks(read("enter Biscuit in the 4D at Cedar Hollow Classic", { class: "not youth" }), "class");
  asks(read("enter Biscuit in open 4D at Cedar Hollow Classic with my son riding", { rider: "not sure" }), "rider");
});
