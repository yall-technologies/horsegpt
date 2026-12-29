// The answer cards over a made-up barn: each sentence must be true of what was read, or say it could not tell.
import test from "node:test";
import assert from "node:assert/strict";
import { cardsFor } from "../../src/features/chat-ai/domain/guided/cards/index.ts";

const TODAY = "2026-12-29", TZ = "America/Chicago";
const part = (rows, extra = {}) => ({ rows, failed: false, cut: false, ...extra });
const all = { start: "1900-01-01", end: "9999-12-31" }, year = { start: "2025-12-29", end: "2027-12-29" };
const horse = (id, name, barnName, extra = {}) => ({ id, name, barnName, breed: null, sex: null, color: null, foalYear: null, registryRef: null, ...extra });
const rec = (id, animalId, kind, date, details = {}, title = "") => ({ id, animalId, kind, date, details, title, area: "health", cost: null, createdAt: date });
const date = (id, title, on, horseIds, extra = {}) => ({ id, title, on, horseIds, kind: "due", area: "vaccines", status: "open", recordKind: null, ...extra });
const spent = (id, when, kind, cents, extra = {}) => ({ id, date: when, kind, cents, vendor: null, notes: null, animalId: null, splits: [], fromRecord: false, receiptPath: null, ...extra });
const ride = (id, animal_id, on_date, minutes, kind = "ride") => ({ id, animal_id, on_date, minutes, kind });

const DUSTY = horse("d", "Dusty Rose Bar", "Dusty", { breed: "Quarter Horse", sex: "gelding", color: "bay", foalYear: 2015 });
const LUCY = horse("l", "Maple Lantern", "Lucy", { sex: "mare" });
const BISCUIT = horse("b", "Zephyr Cloud", "Biscuit", { breed: "Paint", color: "black" });

const barn = () => ({
  horses: part([BISCUIT, DUSTY, LUCY]),
  parents: { d: { sire: "Copper Canyon", dam: null, failed: false }, l: { sire: null, dam: null, failed: true } },
  care: part([
    rec("1", "d", "deworm", "2026-11-03", { product: "Panacur" }),
    rec("2", "d", "deworm", "2026-05-01"),
    rec("3", "d", "trim", "2026-10-15"),
    rec("4", "l", "coggins", "2025-03-02", { result: "Negative" }),
    rec("5", "d", "vaccine", "2026-04-10", { product: "Rabies" }),
    rec("6", "d", "vaccine", "2026-04-11", {}, "Spring shots"),
    rec("7", "d", "float", "2027-02-01"),
  ]),
  calendar: part([
    date("e1", "Deworming due", "2027-05-03", ["d"], { recordKind: "deworm" }),
    date("e2", "Panacur due", "2027-05-05", ["b"], { recordKind: "deworm" }),
    date("e3", "Farrier", "2026-12-01", ["d", "l"], { area: "farrier", kind: "farrier" }),
    date("e4", "Barn vaccine day", "2027-04-01", [], { kind: "vaccine" }),
    date("e5", "Trim Lucy", "2026-12-20", ["l"], { area: "farrier", status: "done" }),
  ], year),
  expenses: part([
    spent("x1", "2026-12-05", "feed", 12050, { vendor: "Cedar Mill" }),
    spent("x2", "2026-12-20", "farrier", 9000, { animalId: "d" }),
    spent("x3", "2026-11-10", "vet", 30000, { splits: [{ animalId: "d", cents: 10000 }, { animalId: "l", cents: 20000 }] }),
    spent("x4", "2025-06-01", "board", 45000),
  ], all),
  vitals: {
    d: part([{ id: "v1", date: "2026-12-01", weight: 1050, temp: 100.1 }, { id: "v2", date: "2026-09-01", weight: 1070 }]),
    l: part([]), b: { rows: [], failed: true, cut: false },
  },
  rides: part([ride("r1", "d", "2026-12-27", 45), ride("r2", "l", "2026-12-10", null, "lesson"), ride("r3", null, "2026-12-11", 30), ride("r4", "d", "2026-12-12", 20, "rest")], all),
  goals: part([{ id: "g1", title: "Ride 3 days a week", done_at: null, animal_id: null }, { id: "g2", title: "Lope both leads", done_at: "2026-12-02T03:00:00Z", animal_id: "d" }]),
  stock: part([
    { id: "s1", tag: "42", kind: "cattle", sex: "steer", status: "active" }, { id: "s2", tag: "43", kind: "cattle", sex: "heifer", status: "sold" },
    { id: "s3", tag: "7", kind: "goat", sex: null, status: "active" },
  ]),
  stockUse: part([{ id: "u1", stock_id: "s1", used_on: "2026-12-15", runs: 3 }], { start: "2025-12-29", end: "9999-12-31" }),
});

const cards = (message, records = barn(), before = "") => cardsFor(message, records, TODAY, TZ, before);
const text = (message, id, records, before) => {
  const found = cards(message, records, before);
  const card = found?.find((c) => c.id === id);
  assert.ok(card, `${message}: no card ${id}, got ${found?.map((c) => c.id).join(" ")}`);
  return card.text;
};
const has = (got, ...wants) => wants.forEach((w) => assert.ok(got.includes(w), `"${w}" is not in: ${got}`));

test("the many ways members talk reach the right kind of care", () => {
  const rows = [
    ["when was Dusty wormed", "worm-last"], ["Dusty's last dewormer?", "worm-last"], ["when did we worm Dusty", "worm-last"],
    ["when was Dusty last shod", "shoes-last"], ["when did Dusty get his feet done", "farrier-last"], ["was Dusty trimmed", "trim-last"],
    ["when were Dusty's teeth floated", "float-last"], ["when did Dusty get shots", "vaccine-last"], ["are Dusty's vaccines up to date", "vaccine-current"],
    ["when was the vet out for Dusty", "vet-last"], ["is Lucy's coggins still good", "coggins-current"],
  ];
  for (const [message, id] of rows) text(message, id);
});

test("last, none, counts and periods", () => {
  has(text("when was Dusty last wormed", "worm-last"), "Nov 3, 2026 (56 days ago)", "Product: Panacur.");
  has(text("when was Lucy last wormed", "worm-last"), "No worming is on record for Lucy.");
  has(text("how many times was Dusty wormed this year", "worm-count"), "2 worming entries", "May 1, 2026");
  has(text("was Dusty wormed last month", "worm-last"), "Nov 3, 2026");
  has(text("was Dusty wormed in June", "worm-last"), "No worming is on record for Dusty from Jun 1, 2026 to Jun 30, 2026.");
  // A date in the future is not the last one.
  has(text("when were Dusty's teeth floated", "float-last"), "No teeth floating is on record for Dusty.");
});

test("kinds that do not say enough are mentioned, never counted", () => {
  // A farrier record of any kind is there, so it is said instead of a bare "none".
  const shod = text("when was Dusty last shod", "shoes-last");
  has(shod, "I see no record marked as shoeing for Dusty.", "Oct 15, 2026", '"Trim"');
  assert.ok(!shod.includes("is on record for"), shod);
  has(text("when did Dusty get a rabies shot", "vaccine-last"), "Apr 10, 2026", "Rabies");
  has(text("when did Dusty get a west nile shot", "vaccine-last"), "No West Nile vaccine is on record for Dusty.", "2 other vaccine records may not say every shot given.");
  has(text("who trimmed Dusty", "trim-last"), "It does not say who did it.");
  has(text("when was Lucy trimmed", "trim-last"), "No trim is on record for Lucy.", 'The calendar shows "Trim Lucy" marked done, dated Dec 20, 2026');
});

test("next due comes from open calendar dates only, with overdue and whole barn ones", () => {
  has(text("when is Dusty due for worming", "worm-due"), "May 3, 2027", "Deworming due");
  has(text("when is Lucy due for worming", "worm-due"), "no open calendar date in the year ahead marked as worming for Lucy");
  // A date a deworming made is not a vaccine, whatever its title.
  has(text("when is Biscuit due for shots", "vaccine-due"), "Barn vaccine day", "(whole barn)");
  has(text("when is Lucy due for the farrier", "farrier-due"), "Past due and still open", "Dec 1, 2026", "28 days past");
  assert.ok(!text("when is Lucy due for the farrier", "farrier-due").includes("Trim Lucy"));
  has(text("what is overdue", "calendar-overdue"), '"Farrier" (Dusty, Lucy)');
  has(text("what's on the calendar next month", "calendar-period"), "Nothing is still open");
  assert.deepEqual(cards("what was on the calendar in 2020"), []);
});

test("coggins is dates and result, never a verdict", () => {
  const got = text("is Lucy's coggins current", "coggins-current");
  has(got, "Mar 2, 2025", "Result on file: Negative.");
  assert.ok(!/\b(current|valid|expired)\b/i.test(got), got);
});

test("a part that failed or was cut never gives a none or a total", () => {
  const failed = barn();
  failed.care = { rows: [], failed: true, cut: false };
  failed.calendar = { ...failed.calendar, rows: [], failed: true };
  failed.expenses = { ...failed.expenses, rows: [], failed: true };
  for (const message of ["when was Dusty last wormed", "when is Dusty due for worming", "how much did I spend this month"]) {
    for (const c of cards(message, failed)) assert.match(c.text, /could not be read/, c.id);
  }
  const cut = barn();
  cut.care.cut = cut.expenses.cut = cut.calendar.cut = cut.rides.cut = cut.goals.cut = cut.stock.cut = true;
  for (const message of ["when was Lucy last wormed", "how many times was Dusty wormed", "how much did I spend this month", "how much did I spend on hauling",
    "when is Dusty due for worming", "what is overdue", "how many rides did I log", "which goals am I working on", "how many cattle do I have"]) {
    for (const c of cards(message, cut)) {
      assert.ok(!/^(No |Nothing )|record: No |\$\d.* from \d|has \d+ .*entries|Your stock list has \d|Your ride log has/.test(c.text), `${c.id}: ${c.text}`);
    }
  }
  has(text("when was Dusty last wormed", "worm-last", cut), "Nov 3, 2026");
});

test("horses that could not be read give one honest card", () => {
  const records = barn();
  records.horses = { rows: [], failed: true, cut: false };
  assert.match(cards("when was Dusty wormed", records)[0].text, /could not be read/);
});

test("a horse that is not theirs, a worry and advice are not answered", () => {
  for (const message of ["when was Thunder last wormed", "when did I ride Comet", "Dusty is colicking", "Dusty hasn't been eating, when was he wormed",
    "Lucy is lame", "how often should I worm Dusty", "Dusty has a fever"]) assert.equal(cards(message), null, message);
  assert.deepEqual(cards("when was thunder wormed"), []);
});

test("what no card can answer gives no card", () => {
  for (const message of ["when was Dusty first wormed", "which horses have not been wormed", "when was Dusty wormed the other day", "when was Dusty wormed a few weekends ago", "what time is the farrier",
    "how much did I spend on worming", "how much did I spend on hay and the vet", "did I pay the 250 bill", "how much did I spend in June and July",
    "when is he due for shots", "how much did I make this year"]) assert.deepEqual(cards(message), [], message);
});

test("two horses with one barn name are told apart", () => {
  const records = barn();
  records.horses = part([horse("r1", "Smoke Signal", "Red"), horse("r2", "Canyon Echo", "Red")]);
  records.care = part([rec("1", "r1", "deworm", "2026-10-01")]);
  records.calendar.rows = [];
  has(text("when was Red wormed", "worm-last", records), "Red (Smoke Signal)'s last worming", "No worming is on record for Red (Canyon Echo).");
});

test("two horses named get one card each question, joined; none named is all of them", () => {
  has(text("when were Dusty and Lucy wormed", "worm-last"), "Dusty's last worming", "No worming is on record for Lucy.");
  has(text("when was everything wormed", "worm-last") ?? "", "Biscuit", "Dusty", "Lucy");
});

test("details say plainly what is not on file", () => {
  has(text("how old is Dusty", "details-age"), "foaled in 2015", "11 this year");
  has(text("how old is Lucy", "details-age"), "No foal year is on file for Lucy, so I can't say the age.");
  has(text("what color is Lucy", "details-color"), "No color is on file for Lucy.");
  has(text("who is Dusty's sire", "details-sire"), "Copper Canyon");
  has(text("who is Dusty's dam", "details-dam"), "don't list a dam");
  has(text("who is Lucy's sire", "details-sire"), "could not be read");
  has(text("tell me about Dusty", "details-all"), "Quarter Horse", "11 this year");
});

test("my horses", () => {
  has(text("how many horses do I have", "horses-all"), "3 horses");
  has(text("how many mares do I have", "horses-some"), "1 mares: Lucy", "1 horse may be missing");
  assert.equal(cards("when was my mare wormed")[0].text, "Which horse do you mean: Lucy or Biscuit?");
});

test("money is added up by code, and costs without a horse are said apart", () => {
  has(text("how much did I spend this month", "money-total-period"), "$210.50", "2 expenses");
  has(text("how much was the hay bill this month", "money-total-period"), 'No feed expenses mentioning "hay"', "does not mention that ($120.50)");
  has(text("how much was the feed bill this month", "money-total-period"), "$120.50", "on Feed");
  has(text("how much did I spend on Dusty this year", "money-total-period"), "$190.00", "$120.50 not marked for any horse");
  has(text("how much did I spend on Lucy last month", "money-total-period"), "$200.00");
  has(text("how much did I spend at Cedar Mill", "money-total-all"), "$120.50", "with Cedar Mill");
  has(text("how much did I spend on hauling this month", "money-total-period"), "No hauling expenses");
  has(text("what was my last farrier bill", "money-last-all"), "$90.00", "Dec 20, 2026");
  const scoped = barn();
  scoped.expenses = { ...scoped.expenses, start: "2026-12-01", end: "2026-12-31" };
  assert.deepEqual(cards("how much did I spend", scoped).map((c) => c.id).filter((id) => !id.endsWith("-month")), []);
});

test("vitals, rides, goals and stock", () => {
  has(text("what does Dusty weigh", "vitals-latest"), "1,050 lb on Dec 1, 2026");
  has(text("has Dusty lost weight", "vitals-change"), "before that 1,070 lb", "down 20");
  has(text("what was Lucy's last temperature", "vitals-latest"), "No temperature numbers are on record for Lucy.");
  has(text("what was Biscuit's last temperature", "vitals-latest"), "could not be read");
  has(text("when did I last ride Dusty", "rides-last"), "Dec 27, 2026", "45 minutes");
  has(text("how many times did I ride this month", "rides-count"), "3 entries", "75 minutes", "1 of them have no time");
  has(text("how many lessons this month", "rides-count"), "1 entry", "No time was written");
  has(text("what goals am I working on", "goals-open"), "Ride 3 days a week");
  has(text("what goals have I met this month", "goals-met"), "Lope both leads", "Dec 1, 2026");
  has(text("how many cattle do I have", "stock-count"), "1 cattle", "1 more is marked sold or died");
  has(text("how many runs has number 42 had this month", "stock-use-s1"), "3 runs");
});

test("follow-ups take what they leave out from the message before", () => {
  has(text("and Lucy?", "worm-last", barn(), "when was Dusty wormed?"), "No worming is on record for Lucy.");
  has(text("when is it due?", "worm-due", barn(), "when was Dusty last wormed?"), "May 3, 2027");
  has(text("what about last month?", "money-total-period", barn(), "how much did I spend on Dusty this month"), "$100.00", "for Dusty");
  assert.equal(cards("and when is it due?", barn(), "when was Thunder wormed?"), null);
});
