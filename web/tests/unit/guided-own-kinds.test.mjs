// The kinds of question members ask in their own way, over another made-up barn.
import test from "node:test";
import assert from "node:assert/strict";
import { describedHorses, near, periodsIn } from "../../src/features/chat-ai/domain/guided/pieces/index.ts";
import { cardsFor } from "../../src/features/chat-ai/domain/guided/cards/index.ts";
import { tidy } from "../../src/features/chat-ai/domain/guided/cards/tidy.ts";
import { answerOwn } from "../../src/features/chat-ai/domain/guided/question.ts";

const TODAY = "2027-03-10", TZ = "America/Chicago";
const part = (rows, extra = {}) => ({ rows, failed: false, cut: false, ...extra });
const horse = (id, barnName, name, sex, color, breed, foalYear) => ({ id, name, barnName, sex, color, breed, foalYear, registryRef: null });
const PEPPER = horse("p", "Pepper", "Iron Creek Pepper", "mare", "grey", "Arabian", 2010);
const MOOSE = horse("m", "Moose", "Tall Timber Moose", "gelding", "chestnut", "Morgan", 2014);
const WREN = horse("w", "Wren", "Cedar Wren", "mare", "bay roan", "Morgan", 2021);
const OTTO = horse("o", "Otto", "Stone Otto", "gelding", "dun", "Mustang", 2018);
const HORSES = [PEPPER, MOOSE, WREN, OTTO];
const rec = (id, animalId, kind, date, details = {}, title = "") => ({ id, animalId, kind, date, details, title, area: "health", cost: null, createdAt: date });
const due = (id, title, on, horseIds, recordKind = null) => ({ id, title, on, horseIds, recordKind, kind: "due", area: "health", status: "open" });
const spent = (id, date, kind, cents, vendor, notes) => ({ id, date, kind, cents, vendor, notes, animalId: null, splits: [], fromRecord: false, receiptPath: null });
const ride = (id, animal_id, on_date, minutes, notes = null) => ({ id, animal_id, on_date, minutes, kind: "ride", what: null, notes });

const barn = () => ({
  horses: part(HORSES),
  parents: { w: { sire: "Northern Flint", dam: "Iron Creek Pepper", failed: false } },
  care: part([
    ...HORSES.map((h) => rec(`f${h.id}`, h.id, "vaccine", "2026-10-02", { product: "Flu booster" })),
    rec("r", "m", "vaccine", "2026-05-20", { product: "Rabies" }), rec("s", "w", "vaccine", "2026-06-02", { product: "Strangles" }),
    rec("c", "p", "coggins", "2026-02-01", { result: "negative" }), rec("t", "m", "float", "2026-03-01"),
  ]),
  calendar: part([
    due("e1", "Coggins due", "2027-02-01", ["p"], "coggins"), due("e2", "Barn worming", "2027-03-15", [], "deworm"),
    due("e3", "Wren worming", "2027-03-29", ["w"], "deworm"), due("e4", "Hoof trim", "2027-03-24", ["o"], "trim"),
  ], { start: "2026-03-10", end: "2028-03-10" }),
  expenses: part([
    spent("x1", "2027-01-05", "feed", 30000, "Ridge Feed", "hay, square bales"), spent("x2", "2027-02-07", "feed", 8000, "Ridge Feed", "grain"),
    spent("x3", "2027-02-20", "other", 4500, "Hollis Welding", "gate hinges"),
  ], { start: "1900-01-01", end: "9999-12-31" }),
  vitals: { p: part([{ id: "v1", date: "2026-11-01", weight: 880 }, { id: "v2", date: "2027-01-15", weight: 905 }, { id: "v3", date: "2027-03-01", weight: 930 }]), m: part([]), w: part([]), o: part([]) },
  rides: part([ride("a", "m", "2027-03-02", 70, "creek crossing went well"), ride("b", "w", "2027-03-06", 50)], { start: "1900-01-01", end: "9999-12-31" }),
  goals: part([{ id: "g", title: "Cross water calmly", done_at: null, ends_on: "2027-06-01", animal_id: "w" }]),
  stock: part([{ id: "k1", tag: "8", kind: "cattle", sex: "steer", status: "active", color: "red" }, { id: "k2", tag: "9", kind: "cattle", sex: "steer", status: "active", color: "black" }]),
  stockUse: part([{ id: "u", stock_id: "k1", used_on: "2027-02-01", runs: 2 }], { start: "2026-03-10", end: "9999-12-31" }),
});

const cards = (message, before = "") => cardsFor(message, barn(), TODAY, TZ, before);
const text = (message, id, before) => {
  const found = cards(message, before), card = found?.find((c) => c.id === id);
  assert.ok(card, `${message}: no card ${id}, got ${found?.map((c) => c.id).join(" ")}`);
  return card.text;
};
const has = (got, ...wants) => wants.forEach((w) => assert.ok(got.includes(w), `"${w}" is not in: ${got}`));
const names = (list) => list.map((h) => h.barnName);

test("a horse said by its looks: one fits, several or none are unclear", () => {
  const found = (m) => names(describedHorses(m, HORSES).found.map((f) => f.horse));
  assert.deepEqual(found("when was the grey mare floated"), ["Pepper"]);
  assert.deepEqual(found("did the chestnut get shod"), ["Moose"]);
  assert.deepEqual(found("how old is my oldest mare"), ["Pepper"]);
  assert.deepEqual(found("the dun... i mean the bay roan's shots"), ["Wren"]);
  assert.deepEqual(names(describedHorses("feed my mare", HORSES).unclear[0].horses), ["Pepper", "Wren"]);
  assert.deepEqual(describedHorses("the black gelding", HORSES).unclear[0].horses, []);
  for (const m of ["a bay mare", "my friend's grey mare", "paint the white fence", "my gelding Moose"]) {
    const got = describedHorses(m, HORSES, m.includes("Moose") ? [{ from: 11, to: 16 }] : []);
    assert.equal(got.found.length + got.unclear.length, 0, m);
  }
  // A blank color might be the one meant, so it is asked, not guessed.
  const blank = [...HORSES, horse("x", "Juno", "Juno", "mare", null, null, null)];
  assert.deepEqual(names(describedHorses("the grey mare", blank).unclear[0].horses), ["Pepper", "Juno"]);
});

test("several that fit is one question naming them, with no AI asked", async () => {
  const say = async () => { throw new Error("not asked"); };
  const context = { today: TODAY, tz: TZ, words: {}, most: 6, reply: 40 };
  const got = await answerOwn(say, "when was my gelding last floated", "", barn(), context);
  assert.equal(got.text, "Which horse do you mean: Moose or Otto?");
});

test("one slip in a long word is read, and names and numbers are left alone", () => {
  assert.equal(near("flaoted", ["floated"]), "floated");
  assert.equal(near("farier", ["farrier"]), "farrier");
  assert.equal(near("wrmd", ["wormed"]), null);
  assert.equal(near("warm", ["worm"]), null);
  assert.equal(near("caring", ["carting", "carding"]), null);
  assert.equal(tidy("whos the farier for Wren", HORSES), "who's the farrier for Wren");
  assert.equal(tidy("Peppr and 1,250", HORSES), "Peppr and 1,250");
  has(text("when did Moose get his teeth flaoted", "float-last"), "Mar 1, 2026");
});

test("a named vaccine stays named, also in a follow-up", () => {
  has(text("when did Moose get rabies", "vaccine-last"), "Rabies vaccine", "May 20, 2026");
  has(text("and Wren?", "vaccine-last", "when did Moose get rabies"), "No Rabies vaccine is on record for Wren.");
});

test("behind or still good: the last date, the due date and the days past", () => {
  has(text("is Pepper's coggins expired", "coggins-current"), "Feb 1, 2026", "due Feb 1, 2027, 37 days past");
  has(text("is the grey mare behind on coggins", "coggins-current"), "37 days past");
});

test("stretches of time", () => {
  const ends = (m) => periodsIn(m, TODAY).map((p) => `${p.start} ${p.end}`)[0];
  assert.equal(ends("the next two weeks"), "2027-03-10 2027-03-24");
  assert.equal(ends("this winter"), "2026-12-01 2027-02-28");
  assert.equal(ends("last summer"), "2026-06-01 2026-08-31");
  assert.equal(ends("this fall"), "2027-09-01 2027-11-30");
  assert.equal(periodsIn("when are the spring shots", TODAY).length, 0);
  has(text("whats comin up the next two weeks", "calendar-period"), "Barn worming", "Hoof trim");
});

test("every horse with the same answer is one sentence", () => {
  has(text("when was everybody last wormed", "worm-last"), "No worming is on record for Pepper, Moose, Wren and Otto.");
  const got = text("when is everybody due for worming", "worm-due");
  has(got, "Pepper, Moose and Otto's worming: Mar 15, 2027", "Wren's own next worming date: Mar 29, 2027", 'also has "Barn worming"');
});

test("weight since a month", () => {
  has(text("has Pepper put on weight since january", "vitals-change"), "930 lb on Mar 1, 2027", "880 lb on Nov 1, 2026", "up 50");
});

test("hay is not all the feed, and hay with grain is", () => {
  has(text("how much on hay this year", "money-total-period"), 'mentioning "hay"', "$300.00", "1 other Feed expense does not mention that ($80.00)");
  has(text("how much for hay n grain since jan 1", "money-total-period"), "$380.00", "on Feed");
});

test("words in their own records are quoted, never a wider total", () => {
  const found = cards("who did i pay for the gate hinges");
  assert.equal(found[0].id, "search");
  has(found[0].text, 'Records that mention "gate" and "hinges"', "$45.00 to Hollis Welding");
  has(text("how much did i pay for hinges", "money-total-all"), 'mentioning "hinges"', "$45.00");
  has(text("what did I write about the crossing", "search"), "creek crossing went well");
  // Words no record holds give nothing.
  assert.deepEqual(cards("who did i pay for the windmill"), []);
});

test("parents, names, lists, goals, stock and ride time", () => {
  has(text("whos Wren's momma and daddy", "details-asked"), "Northern Flint", "Iron Creek Pepper");
  has(text("what's Wren's registered name and breeding", "details-asked"), "Cedar Wren", "Morgan", "Northern Flint");
  has(text("list my horses", "horses-all"), "Wren (Cedar Wren, bay roan Morgan mare, foaled 2021)");
  has(text("which goals are still open", "goals-open"), '"Cross water calmly" (by Jun 1, 2027)');
  has(text("which steer has never been run", "stock-unused"), "number 9", "since Mar 10, 2026");
  has(text("total ride time this month", "rides-count"), "120 minutes (2 hours)");
});

test("a follow-up gives only the horse, the period or the kind", () => {
  has(text("ok and february?", "money-total-period", "how much did i spend in january"), "$125.00");
  has(text("how about the chestnut", "rides-count", "how many times did i ride Wren this month"), "1 entry", "with Moose");
  has(text("and when is he due", "trim-due", "did Otto get trimmed in february"), "Mar 24, 2027");
});

test("about horses in general is not about theirs", () => {
  for (const m of ["can horses see color", "do horses sleep standing up", "what color can a horse be"]) assert.equal(cards(m), null, m);
});

test("wording reads like a person wrote it", () => {
  const got = text("when was Otto last on medication", "medication-last");
  assert.ok(!got.includes("record is on record") && !got.includes("record on record"), got);
  has(text("how much do i pay for insurance", "money-total-all"), "No insurance expenses are in your money records.");
});

test("a group is only that group, and which horses are behind is about dates", () => {
  const got = text("how old are my mares", "details-age");
  has(got, "Pepper", "Wren");
  assert.ok(!got.includes("Moose"), got);
  assert.deepEqual(cards("which horses are behind").map((c) => c.id), ["calendar-next", "calendar-overdue"]);
});

test("a narrower thing is never answered with a wider one, and someone else's horse is not theirs", () => {
  const records = barn();
  records.care = part([rec("m1", "m", "therapy", "2027-02-20", {}, "Massage"), rec("m2", "m", "therapy", "2027-01-04", {}, "Chiro adjustment")]);
  const ask = (m) => cardsFor(m, records, TODAY, TZ).find((c) => c.id === "therapy-last").text;
  has(ask("when did the chiropractor last see Moose"), "chiropractic therapy session", "Jan 4, 2027");
  has(ask("when was Moose last massaged"), "Feb 20, 2027");
  assert.equal(cards("my neighbor's mare got her shots"), null);
});
