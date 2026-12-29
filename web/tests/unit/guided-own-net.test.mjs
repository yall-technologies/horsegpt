// The safety net: the AI names the subject when the word lists miss. Tested with an AI that answers from a small key, and with bad ones.
import test from "node:test";
import assert from "node:assert/strict";
import { answerOwn } from "../../src/features/chat-ai/domain/guided/question.ts";
import { cardsFor, noMentionCard, partlyRead } from "../../src/features/chat-ai/domain/guided/cards/index.ts";
import { toDo } from "../../src/features/chat-ai/domain/guided/cards/net.ts";
import { askBack, noPlace, readAs } from "../../src/features/chat-ai/domain/guided/cards/hints.ts";
import { guidedFlow } from "../../src/features/chat-ai/domain/guided/flow.ts";
import { partsFor, THEMES } from "../../src/features/chat-ai/domain/guided/cards/subjects.ts";
import { questionWords } from "../../scripts/guided-ai-test/words.mjs";
import { ALL } from "./guided-act-fixtures.mjs";
import { periodsIn } from "../../src/features/chat-ai/domain/guided/pieces/index.ts";

const TODAY = "2027-03-10", TZ = "America/Chicago";
const part = (rows, extra = {}) => ({ rows, failed: false, cut: false, ...extra });
const horse = (id, barnName, sex, color) => ({ id, name: `Cedar ${barnName}`, barnName, sex, color, breed: "Morgan", foalYear: 2015, registryRef: null });
const HORSES = [horse("s", "Sage", "mare", "bay"), horse("c", "Copper", "gelding", "sorrel"), horse("r", "Ruby", "mare", "black")];
const rec = (id, animalId, kind, date, title, details = {}) => ({ id, animalId, kind, date, title, details, area: "health", cost: null, createdAt: date });
const spent = (id, date, kind, cents, vendor, notes = null) => ({ id, date, kind, cents, vendor, notes, animalId: null, splits: [], fromRecord: false, receiptPath: null });
const ride = (id, animal_id, on_date, kind, what, minutes) => ({ id, animal_id, on_date, kind, what, minutes, notes: null });
const barn = () => ({
  horses: part(HORSES),
  parents: Object.fromEntries(HORSES.map((h) => [h.id, { sire: null, dam: null, failed: false }])),
  care: part([
    rec("1", "s", "trim", "2027-02-10", "Half set", { givenBy: "Lee" }), rec("2", "c", "trim", "2027-02-10", "Trim"),
    rec("3", "c", "medication", "2027-03-01", "", { product: "Gastro paste, one tube a day" }),
    rec("4", "s", "vaccine", "2026-04-02", "", { product: "Flu booster" }), rec("5", "s", "deworm", "2026-10-20", "Fall worming", { product: "Ivermectin" }),
    rec("6", "r", "vet_visit", "2027-01-08", "Fence cut", { findings: "closed with 5 stitches" }),
  ]),
  calendar: part([
    { id: "e1", title: "Order shavings", on: "2027-03-12", horseIds: [], recordKind: null, kind: "item", area: "health", status: "open" },
    { id: "e2", title: "Fix the gate", on: "2027-03-01", horseIds: [], recordKind: null, kind: "item", area: "health", status: "open" },
  ], { start: "2026-03-10", end: "2028-03-10" }),
  vitals: { s: part([{ id: "v1", date: "2027-01-05", weight: 1000 }, { id: "v2", date: "2027-03-02", weight: 1040 }]), c: part([]), r: part([]) },
  expenses: part([
    spent("x1", "2027-03-02", "vet", 20000, "Marlow Equine Clinic"), spent("x2", "2027-02-02", "medication", 5000, "Marlow Equine Clinic"),
    spent("x3", "2027-02-20", "feed", 9000, "Ridge Feed", "hay"),
  ], { start: "1900-01-01", end: "9999-12-31" }),
  rides: part([ride("a", "s", "2027-03-02", "workout", "cutting", 40), ride("b", "s", "2027-03-05", "workout", "cutting", 35), ride("d", "s", "2027-03-06", "trail", "trail", 60)], { start: "1900-01-01", end: "9999-12-31" }),
  goals: part([{ id: "g", title: "Lope both leads", done_at: "2027-02-01T18:00:00Z", ends_on: null, animal_id: null }, { id: "h", title: "Ten cutting rides", done_at: null, ends_on: "2027-06-01", animal_id: null }]),
  stock: part([{ id: "k1", tag: "8", kind: "cattle", sex: null, status: "active", color: "red" }, { id: "k2", tag: "9", kind: "cattle", sex: null, status: "active", color: "black" }]),
  stockUse: part([{ id: "u1", stock_id: "k1", used_on: "2027-03-07", runs: 5 }, { id: "u2", stock_id: "k1", used_on: "2027-02-28", runs: 3 }], { start: "2026-03-10", end: "9999-12-31" }),
});
const context = { today: TODAY, tz: TZ, words: { pick: "{{question}} {{none}}" }, most: 8, reply: 20 };
const lines = ({ prompt }) => [...prompt.matchAll(/^(\d+)\. (.*)$/gm)].map((m) => ({ n: m[1], text: m[2] }));
/** Picks the first line one of these fits, else "none of these". */
const keyed = (...keys) => async (ask) => { const all = lines(ask); return (all.find((l) => keys.some((k) => k.test(l.text))) ?? all.find((l) => l.text.startsWith("None of"))).n; };
const ask = async (message, keys, before = "") => { const got = await answerOwn(keyed(...keys), message, before, barn(), context); return got.text ?? got; };
const text = (message, id, before = "", net) => {
  const found = cardsFor(message, barn(), TODAY, TZ, before, [], net), card = found?.find((c) => c.id === id);
  assert.ok(card, `${message}: no ${id}, got ${found?.map((c) => c.id)}`);
  return card.text;
};
const CARE = /^A horse's care/;

test("the AI names the subject when no word list does, and then picks a card", async () => {
  assert.match(await ask("what pills does Copper take", [CARE, /^Medicine/, /last medication/]), /Gastro paste, one tube a day/);
  assert.match(await ask("what is Copper on these days", [CARE, /^Medicine/, /last medication/]), /Gastro paste/);
  assert.match(await ask("how heavy is Sage", [/^A horse's weight/, /latest vitals/]), /1,040/);
  assert.match(await ask("what chores do we have friday", [/^The calendar/, /on the calendar/]), /Order shavings/);
});

test("the records are read again once the subject is known", async () => {
  const all = barn(), asked = [];
  const more = async (subjects) => { asked.push(...subjects); return all; };
  const got = await answerOwn(keyed(/^A horse's weight/, /latest vitals/), "how heavy is Sage", "", { horses: all.horses }, context, more);
  assert.match(got.text, /1,040/);
  assert.deepEqual(asked, ["vitals"]);
  assert.deepEqual(partsFor(["care"]), ["horses", "care", "calendar"]);
  assert.ok(THEMES.length <= context.most && THEMES.every((t) => (t.parts ?? []).length <= context.most));
});

test("a farrier record is never covered by a bare none", () => {
  assert.match(text("when did Sage last get shod", "shoes-last"), /last shoeing on record: Feb 10, 2027/);
  assert.match(text("when did Sage last get new shoes put on", "shoes-last", "", {}), /Feb 10, 2027/);
  assert.match(text("when was Copper last shod", "shoes-last"), /newest farrier visit on record is Feb 10, 2027/);
  assert.match(text("when was Ruby last shod", "shoes-last"), /No shoeing is on record for Ruby/);
});

test("a word that also stands on another kind of record does not answer for a vaccine", () => {
  for (const m of ["did Sage get her fall flu shot", "has Ruby had a fall flu vaccine"]) {
    const ids = cardsFor(m, barn(), TODAY, TZ).map((c) => c.id);
    assert.ok(ids.includes("vaccine-last") && !ids.includes("search"), `${m}: ${ids}`);
  }
  assert.match(text("has Ruby had a fall flu vaccine", "vaccine-last"), /No .*vaccine is on record for Ruby/);
});

test("the next week is the days from today", () => {
  for (const m of ["what's up the next week", "anything this next week", "due in the coming week", "the week ahead"]) {
    assert.deepEqual(periodsIn(m, TODAY).map((p) => [p.start, p.end]), [["2027-03-10", "2027-03-17"]], m);
  }
  assert.deepEqual(periodsIn("what is due next week", TODAY).map((p) => [p.start, p.end]), [["2027-03-14", "2027-03-20"]]);
  assert.deepEqual(periodsIn("since the first of february", TODAY).map((p) => [p.start, p.end]), [["2027-02-01", TODAY]]);
  assert.deepEqual(periodsIn("since the beginning of january", TODAY).map((p) => [p.start, p.end]), [["2027-01-01", TODAY]]);
});

test("something to be done is not a question, and asking about it is", async () => {
  const never = async () => { throw new Error("the AI must not be asked"); };
  for (const m of ["need a reminder to worm Sage", "remind me to call the vet for Ruby", "can you put a trim on the calendar", "need to get Copper's teeth done", "set a reminder for shots"]) {
    assert.ok(toDo(m), m);
    assert.equal(await answerOwn(never, m, "", barn(), context), "not mine", m);
  }
  for (const m of ["when do i need to worm Sage", "what reminders do i have", "need to know when Sage was wormed", "set of shoes on Sage, when was it", "do i have to trim Copper this week"]) assert.ok(!toDo(m), m);
});

test("chat and thanks are not mine, and no AI is asked", async () => {
  const never = async () => { throw new Error("the AI must not be asked"); };
  for (const m of ["thank you so much", "thanks i appreciate it", "i love my horses", "how long is a mare in foal", "what's a fair price for a good rope horse",
    "my neighbor wormed all theirs", "difference between a snaffle and a curb, if you don't mind my asking", "we sold the trailer"]) {
    assert.equal(await answerOwn(never, m, "", barn(), context), "not mine", m);
  }
});

test("why it is asked is not part of the question", () => {
  assert.match(text("is Sage behind on worming i wanna haul her saturday", "worm-current"), /Oct 20, 2026/);
  assert.match(text("what's overdue cause we been lazy", "calendar-overdue"), /Fix the gate/);
  assert.match(text("what shots did Sage get? thank you kindly", "vaccine-what"), /Flu booster/);
  // "I want to" inside the question stays in it.
  assert.equal(cardsFor("which horse do i want to sell", barn(), TODAY, TZ).length, 0);
});

test("totals per vendor, and none that hides what was asked", () => {
  assert.match(text("total we handed marlow this year, meds and shots and all", "money-total-period"), /\$250\.00 spent with Marlow Equine Clinic/);
  assert.match(text("how much have we paid Marlow since february", "money-total-period"), /\$250\.00/);
  assert.match(text("did we spend more this month than last month", "money-compare"), /\$200\.00 .*\$140\.00 .*\$60\.00 more/);
  for (const m of ["how much did we spend on snacks", "how much did we give Rusty this year"]) assert.equal((cardsFor(m, barn(), TODAY, TZ, "", [], {}) ?? []).length, 0, m);
  assert.match(text("what about the month before", "money-total-period", "how much did we spend this month"), /\$140\.00/);
});

test("cattle runs by day, against the day before, and the most used", () => {
  assert.match(text("total head we ran sunday", "stock-days"), /5 runs on 1 head on Mar 7, 2027/);
  assert.match(text("is that more or less than last time", "stock-compare", "how many runs did we make sunday"), /5 runs .* 3 the time before.* 2 more/);
  assert.match(text("which tag got used the most", "stock-most"), /number 8, 8 runs; number 9, 0 runs/);
  assert.match(text("which cattle havent been used", "stock-unused"), /number 9/);
});

test("counts across the barn, a narrower ride, notes and goals", () => {
  assert.match(text("how many trims did we do in february", "trim-count"), /In all: 2 entries across 2 horses/);
  assert.match(text("Sage cutting minutes this month", "rides-count"), /2 entries .* 75 minutes/);
  assert.match(text("how many stitches did Ruby get", "search"), /5 stitches/);
  assert.match(text("which goals have we knocked out", "goals-met"), /Lope both leads/);
  assert.match(text("how's the cutting goal coming", "goals-open", "", { subjects: ["goals"] }), /Ten cutting rides.*2 entries/);
  assert.match(text("how's the cutting goal coming", "goals-met", "", { subjects: ["goals"] }), /No goal is marked met with the word "cutting"/);
});

test("nothing on record is only said when every part was read in full", () => {
  assert.match(noMentionCard("is Copper insured", barn(), TODAY, TZ, noPlace).text, /looked for "insured" .* did not find it/);
  for (const flag of ["failed", "cut"]) for (const name of ["care", "expenses", "calendar", "rides"]) {
    const records = barn(); records[name][flag] = true;
    assert.equal(noMentionCard("is Copper insured", records, TODAY, TZ, noPlace), null, `${name} ${flag}`);
  }
  assert.equal(noMentionCard("how many stitches did Ruby get", barn(), TODAY, TZ, noPlace), null);
  // A word nobody here understands may only be another way to ask, so "I did not find it" would be a claim about the wrong thing.
  for (const m of ["what is attributable to Copper", "for the avoidance of doubt what does Copper owe", "has Copper had acupuncture"]) assert.equal(noMentionCard(m, barn(), TODAY, TZ, noPlace), null, m);
});

test("a name that is not theirs, or a word that changes the question, stops the net", async () => {
  for (const m of ["when was rocket last wormed", "when were Sage and rocket wormed", "when was Sage first wormed", "how much is Sage worth"]) {
    assert.equal((cardsFor(m, barn(), TODAY, TZ, "", [], { subjects: ["care"], topics: ["worm"] }) ?? []).length, 0, m);
  }
  assert.match(text("how fast did Sage run at the show", "rides-not-stored"), /no place for run times/);
  assert.match(text("has Sage lost weight", "vitals-change"), /up 40/);
});

test("bad AIs only ever get one of the code's own cards out", async () => {
  const dice = (seed) => { let s = seed; return async (a) => { s = (s * 48271) % 2147483647; const all = lines(a); return all[s % all.length].n; }; };
  const bad = [async () => "1", async (a) => lines(a).at(-1).n, async () => "", async () => "I think it is the second or third one, 2 or 3", ...[1, 7, 99, 12345, 777].map(dice)];
  const messages = ["what pills does Copper take", "how heavy is Sage", "is Copper insured", "what chores do we have friday", "how many stitches did Ruby get", "when was rocket last wormed", "is Sage a good girl"];
  const nets = [undefined, {}, ...THEMES.flatMap((t) => (t.parts ?? [t]).map((p) => p.net))];
  for (const message of messages) {
    const own = nets.flatMap((net) => cardsFor(message, barn(), TODAY, TZ, "", [], net) ?? []).concat(noMentionCard(message, barn(), TODAY, TZ, noPlace) ?? []).flatMap((c) => [c.text, readAs(c.asks, c.text)]).concat(THEMES.flatMap((t) => t.parts ?? [t]).map(askBack));
    for (const say of bad) {
      const got = await answerOwn(say, message, "", barn(), context);
      if (typeof got !== "string") assert.ok(own.includes(got.text), `${message}: ${got.text}`);
    }
  }
});

/** Always the code's first line, whatever the order: the pretend AI of the practice runs. */
const top = () => { const kept = new Map(); return async (ask) => { const all = lines(ask), head = ask.prompt.split("\n\n")[0], again = all.find((l) => l.text === kept.get(head)); if (!again) kept.set(head, all[0].text); return (again ?? all[0]).n; }; };

test("what a horse is on means medicine or feed, never the first subject on the list", async () => {
  for (const m of ["what's copper on right now and how much", "what is Copper on", "is Copper taking anything", "what tablets does Copper get"]) {
    assert.match((await answerOwn(top(), m, "", barn(), context)).text, /^I read that as "When was the last medication record for Copper\?" .*Gastro paste/, m);
  }
  // The one line offered holds every side with something on it, so there is no wrong side to pick.
  assert.match(await ask("what is Copper on right now", [/last medication/]), /Gastro paste/);
});

test("insurance has no place in the records, so only its own word can answer", async () => {
  for (const m of ["is Copper insured and for how much", "does Copper have a policy"]) assert.match((await answerOwn(top(), m, "", barn(), context)).text, /did not find it/, m);
  const paid = barn();
  paid.expenses.rows.push(spent("x4", "2027-01-15", "insurance", 30000, "Holt Agency"));
  assert.match((await answerOwn(top(), "is Copper insured", "", paid, context)).text, /\$300\.00 for insurance to Holt Agency/);
  assert.equal(await answerOwn(top(), "are my horses insured", "", barn(), context), "don't have it");
});

test("a subject only the AI named is asked back, and a yes answers it", async () => {
  const message = "what gizmo does Copper need";
  const asked = await answerOwn(keyed(CARE, /^Feet/, /next farrier/), message, "", barn(), context);
  assert.equal(asked.text, askBack(THEMES[0].parts.find((t) => t.id === "feet")));
  const flow = { act: { today: TODAY, allowed: new Set(), horses: HORSES, load: {}, words: context.words, questionWords: { questionStarts: "what", orderStarts: "log", orderWords: "log", hellos: "hi" }, limits: { most: 8, reply: 20 } }, question: context };
  const read = [], deps = { ...flow, records: async (m, b, extra) => { read.push([m, b, extra]); return barn(); } };
  const before = [{ role: "user", content: message }, { role: "assistant", content: asked.text }];
  const yes = await guidedFlow(keyed(/next farrier/), "yes", before, deps);
  assert.match(yes.answer.text, /^I read that as .*Copper.*Feb 10, 2027/);
  assert.equal(read[0][0], message);
  const no = await guidedFlow(keyed(/next farrier/), "no", before, deps);
  assert.equal(no, "not mine");
  // The same yes after any other line is no agreement to a subject.
  assert.equal(await guidedFlow(keyed(/next farrier/), "yes", [before[0], { role: "assistant", content: "Okay." }], deps), "not mine");
  // Half a hint is not enough: the other word stays unexplained.
  assert.match((await answerOwn(top(), "what gizmo pills does Copper take", "", barn(), context)).text, /^I'm not sure I follow/);
});

test("records are quoted when only part was understood, and the rest is said out loud", async () => {
  const [card] = partlyRead("when did Ruby cut herself so badly, was it the fence", barn(), TODAY, TZ);
  assert.match(card.text, /^Records that mention "fence" for Ruby/);
  assert.match(card.text, /Fence cut/);
  assert.match(card.text, /I did not follow .*"badly"/);
  // Nothing on record with any of the words, or a horse that is not theirs: no quote.
  for (const m of ["did Ruby get acupuncture", "when did rocket cut himself on the fence", "tell me about fences"]) assert.deepEqual(partlyRead(m, barn(), TODAY, TZ), [], m);
  // An order in the message is not a question about what is on record.
  assert.doesNotMatch(String((await answerOwn(top(), "that fence Ruby cut herself on?? write that down badly", "", barn(), context)).text), /Records that mention/);
});

test("a yes to a subject says which words were left out, and never says none", async () => {
  const care = THEMES[0].parts.find((t) => t.id === "medicine");
  const got = await answerOwn(top(), "what about the zorbing for Copper", "", barn(), context, undefined, care);
  assert.match(got.text, /Gastro paste.*I did not follow "zorbing", so that is not in this/);
  assert.equal(await answerOwn(top(), "what about the zorbing for Sage", "", barn(), context, undefined, care), "don't have it");
});

test("a kind of cost inside the vendor's own name is no kind", () => {
  const total = (m) => (cardsFor(m, barn(), TODAY, TZ) ?? []).find((c) => c.id.startsWith("money-total"))?.text ?? "";
  assert.match(total("how much did I pay to Marlow Equine Clinic this year"), /\$250\.00/);
  assert.match(total("how much did I spend on vet at Marlow Equine Clinic this year"), /\$200\.00 spent on Vet/);
  assert.match(total("how much did I pay Ridge Feed over the course of the current year, irrespective of category"), /\$90\.00 spent with Ridge Feed/);
});

test("the year before is set beside the year asked about, and an uneven twelve months is not read", () => {
  const texts = (m, b) => (cardsFor(m, barn(), TODAY, TZ, b) ?? []).map((c) => c.text).join(" ");
  assert.match(texts("and how does that compare with the preceding twelve-month period?", "how much did I spend in 2027"), /\$340\.00 spent.*and \$0\.00/);
  assert.equal(texts("and how does that compare with the preceding twelve-month period?", "how much did I spend since January 5"), "");
  assert.equal(texts("how much did I spend the preceding twelve-month period?", ""), "");
});

test("a word for something with a place in the records is never said to be missing", async () => {
  // "Pills" stands nowhere, yet Copper is on a paste: an AI that turns that card down must not get "I did not find it".
  const none = async (ask) => lines(ask).find((l) => /^(?:None of|Something else)/.test(l.text)).n;
  assert.equal(await answerOwn(none, "what pills does Copper take", "", barn(), context), "don't have it");
  assert.match((await answerOwn(none, "is Copper insured", "", barn(), context)).text, /looked for "insured"/);
  const paid = barn(); paid.expenses.rows.push(spent("x9", "2027-01-05", "insurance", 40000, "Prairie Mutual"));
  assert.equal(await answerOwn(none, "what is the premium for Copper", "", paid, context), "don't have it");
});

test("a few words with no verb that the records answer are asked, so no action is offered for them", async () => {
  const last = async (ask) => lines(ask).filter((l) => !/^(?:None of|Something else)/.test(l.text)).at(-1).n;
  const deps = { act: { today: TODAY, allowed: ALL, horses: HORSES, load: {}, words: { pick: "{{question}} {{none}}" }, questionWords, limits: { most: 8, reply: 20 } }, question: context, records: async () => barn() };
  for (const m of ["vet $ this yr", "runs on 8"]) assert.ok(!("did" in Object(await guidedFlow(last, m, [], deps))), m);
});
