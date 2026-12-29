// "How much did it cost?" after a question that was not about money: that care's own cost, or no answer. Never another expense.
//   node --test tests/unit/guided-cost-of-care.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { cardsFor } from "../../src/features/chat-ai/domain/guided/cards/index.ts";
import { answerOwn } from "../../src/features/chat-ai/domain/guided/question.ts";

const TODAY = "2026-12-29", part = (rows, more = {}) => ({ rows, failed: false, cut: false, ...more }), ALL = { start: "1900-01-01", end: "9999-12-31" };
const horse = (id, name) => ({ id, name, barnName: null, breed: null, sex: null, color: null, foalYear: null, registryRef: null });
const did = (id, animalId, kind, title, date, cost = null) => ({ id, animalId, area: "health", kind, title, date, details: {}, cost, createdAt: date });
const spent = (id, date, kind, cents, vendor, more = {}) => ({ id, date, kind, cents, vendor, notes: null, animalId: null, splits: [], fromRecord: false, receiptPath: null, ...more });
const records = {
  horses: part([horse("j", "Juno"), horse("b", "Boone"), horse("k", "Kit"), horse("t", "Tuck")]),
  care: part([
    did("1", "j", "trim", "Barefoot trim", "2026-11-02", 55), did("2", "j", "trim", "Trim", "2026-09-01", 50), did("3", "b", "trim", "Trim", "2026-11-03", 45),
    did("4", "b", "vet_visit", "Lameness exam", "2026-10-05"), did("5", "k", "vaccine", "Rabies", "2026-04-01", 25), did("6", "k", "vaccine", "Flu", "2026-04-01"),
    did("7", "k", "farrier", "Farrier out", "2026-08-08", 70), did("8", "t", "medication", "Bute", "2026-12-01", 12), did("9", "t", "vet_visit", "Checkup", "2026-06-06"),
  ]),
  calendar: part([], ALL),
  expenses: part([spent("a", "2026-12-20", "entries", 6500, "Red Arena", { animalId: "j" }), spent("b", "2026-10-05", "vet", 18500, "Alder Clinic", { animalId: "b" }),
    spent("c", "2026-10-05", "vet", 9900, "Alder Clinic", { animalId: "j" }), spent("d", "2026-11-14", "feed", 81000, "Juniper Hay"), spent("e", "2026-11-20", "fuel", 7000, "Quik Stop")], ALL),
};
const cards = (message, before) => cardsFor(message, records, TODAY, "America/Chicago", before);
const text = (message, before) => cards(message, before)?.map((c) => c.text).join(" ") ?? "";
const TRIM = "When was Juno last trimmed?";

test("the cost asked is the cost of the care just asked about", () => {
  for (const ask of ["How much did it cost?", "And how much was that?", "What did that one cost me?", "And what did I pay for it?", "What was the bill?", "How much?", "How much did that trim cost?"]) {
    assert.deepEqual(cards(ask, TRIM).map((c) => c.text), ["The cost written on Juno's last trim record, \"Barefoot trim\" on Nov 2, 2026, is $55.00."], ask);
  }
  assert.match(text("And how much was Boone's?", TRIM), /Boone's last trim record, "Trim" on Nov 3, 2026, is \$45\.00/);
  assert.match(text("How much did it cost?", "When was Kit last trimmed?"), /Kit's last farrier visit record, "Farrier out" on Aug 8, 2026, is \$70\.00/);
});
test("no cost on the record is said, and an expense of that day is told apart from it", () => {
  assert.equal(text("How much did it cost?", "When was Tuck's last vet visit?"), "No cost is written on Tuck's last vet visit record, \"Checkup\" on Jun 6, 2026.");
  const boone = text("How much did it cost?", "When was Boone's last vet visit?");
  assert.match(boone, /^No cost is written on Boone's last vet visit record, "Lameness exam" on Oct 5, 2026\. Your money records have this for the same day: \$185\.00 marked Vet to Alder Clinic for Boone\.$/);
  assert.doesNotMatch(boone, /99\.00/, "another horse's bill");
  assert.match(text("How much did it cost?", "When did Kit last get shots?"), /2 vaccine records on Apr 1, 2026: "Rabies", \$25\.00; "Flu", no cost is written on it\./);
});
test("when it could be anything else, there is no answer and no other expense", () => {
  for (const [before, ask] of [[TRIM, "How much was the one before that?"], [TRIM, "What was the total for those?"], [TRIM, "How much did it cost last year?"], [TRIM, "What did the vet charge for that?"],
    [TRIM, "What did Alder charge for it?"], ["When were Juno and Boone last trimmed?", "How much did it cost?"], ["When was Juno last trimmed and wormed?", "How much did it cost?"], ["How many times was Juno trimmed?", "How much did it cost?"],
    ["When is Juno's trim due?", "How much did it cost?"], ["How many rides on Juno this month?", "How much did it cost?"], ["How many horses do I have?", "How much did it cost?"], ["And Boone?", "How much did it cost?"],
    [TRIM, "did I pay for it?"], [TRIM, "did she get wormed too and how much was it?"],
    ["When did Tuck last get medicine?", "And how much was that?"], ["How much did it cost?", "and Boone's?"]]) {
    assert.deepEqual(cards(ask, before), [], `${before} ${ask}`);
  }
});
test("a horse's own total and a question that stands by itself stay as they were", () => {
  assert.match(text("How much have I spent on her?", TRIM), /\$164\.00 spent for Juno in all/);
  assert.match(text("How much did I spend on fuel this year?", TRIM), /\$70\.00 spent on Fuel/);
});
test("after money, a new thing takes the old one's place; a kind after a vendor could be two totals", () => {
  assert.match(text("and fuel?", "How much did I spend on hay this year?"), /^Your money records show \$70\.00 spent on Fuel from Jan 1, 2026/);
  assert.match(text("How much did it cost?", "How much did I spend on hay this year?"), /\$810\.00 spent on Feed mentioning "hay"/);
  assert.deepEqual(cards("and fuel?", "What did I pay Juniper Hay this year?"), []);
});
test("the whole question gives it, when the AI picks the line that asks for the cost", async () => {
  const context = { today: TODAY, tz: "America/Chicago", words: { pick: "Pick one number. {{question}} {{none}}", copy: "", none: "NONE" }, most: 8, reply: 20 };
  const reads = async ({ prompt }) => [...prompt.matchAll(/^(\d+)\. (.*)$/gm)].find((l) => l[2] === "How much did Juno's last trim cost?")?.[1] ?? "0";
  const got = await answerOwn(reads, "How much did it cost?", TRIM, records, context);
  assert.match(got.text, /is \$55\.00\.$/);
  assert.equal(await answerOwn(reads, "How much did it cost?", "How many rides on Juno this month?", records, context), "don't have it");
});
