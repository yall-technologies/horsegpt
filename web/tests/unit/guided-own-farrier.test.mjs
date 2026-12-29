// A farrier date is found however it was saved, and a date for some of the horses is not a date for the rest.
import test from "node:test";
import assert from "node:assert/strict";
import { cardsFor } from "../../src/features/chat-ai/domain/guided/cards/index.ts";
import { withTitleHorses } from "../../src/features/chat-ai/domain/guided/cards/title-horses.ts";

const TODAY = "2026-12-29", TZ = "America/Chicago";
const part = (rows, extra = {}) => ({ rows, failed: false, cut: false, ...extra });
const horse = (id, name) => ({ id, name: `${name} Registered ${id}`, barnName: name, breed: null, sex: null, color: null, foalYear: null, registryRef: null });
const date = (id, title, on, horseIds, extra = {}) => ({ id, title, on, horseIds, kind: "trim", area: "farrier", status: "open", recordKind: "trim", ...extra });
const visit = (id, animalId, kind, when, title) => ({ id, animalId, kind, date: when, details: {}, title, area: "farrier", cost: null, createdAt: when });
const barn = (calendar, care = []) => ({ horses: part([horse("s", "Copper"), horse("p", "Juniper"), horse("t", "Bandit")]), care: part(care), calendar: part(calendar, { start: "2025-12-29", end: "2027-12-29" }) });
const say = (message, records, before = "") => Object.fromEntries((cardsFor(message, records, TODAY, TZ, before) ?? []).map((c) => [c.id, c.text]));

test("a date saved as a trim that says full set is a shoeing", () => {
  const text = say("when are Copper's shoes due next", barn([date("1", "Full set due", "2026-12-30", ["s"])]))["shoes-due"];
  assert.match(text, /^Next on the calendar for Copper's shoeing: Dec 30, 2026 \(tomorrow\), "Full set due"/);
});
test("with no shoeing date the farrier's date is given, and said to be that", () => {
  const text = say("when are Copper's shoes due next", barn([date("1", "Farrier visit", "2027-01-05", ["s"])]))["shoes-due"];
  assert.match(text, /no open calendar date in the year ahead marked as shoeing for Copper\. Next on the calendar for Copper's farrier visit: Jan 5, 2027/);
});
test("an overdue farrier date is never left out of a shoeing answer", () => {
  const records = barn([date("1", "Farrier - Bandit", "2026-11-17", ["t"])], [visit("k", "t", "trim", "2026-10-06", "Trim")]);
  for (const id of ["shoes-due", "shoes-last", "shoes-current"])
    assert.match(say("bandit shoes due", records)[id], /Past due and still open on the calendar: "Farrier - Bandit" due Nov 17, 2026, 42 days past/, id);
  assert.match(say("and bandit", records, "when are copper's shoes due next")["shoes-due"], /Farrier - Bandit/);
});
test("a farrier date in the days asked about is given in place of a shoeing", () => {
  const text = say("is Copper due for shoes in the next 2 weeks", barn([date("1", "Farrier visit", "2027-01-05", ["s"])]))["shoes-due"];
  assert.match(text, /marked as shoeing for Copper from .*Open on the calendar for Copper's farrier visit from .*"Farrier visit" on Jan 5, 2027/);
});
test("a title that names some of the horses is not the whole barn's", () => {
  const records = barn([date("1", "Farrier - Copper and Juniper", "2026-12-30", [])]);
  assert.match(say("when is Juniper due for the farrier", records)["farrier-due"], /Dec 30, 2026 \(tomorrow\), "Farrier - Copper and Juniper"\./);
  assert.match(say("when is Bandit due for the farrier", records)["farrier-due"], /^I see no open calendar date/);
});
test("a title that means everyone, or names nobody, stays the whole barn's", () => {
  const { calendar } = withTitleHorses(barn(["Farrier - Copper and the rest", "Deworm whole barn", "Drag the arena"].map((t, i) => date(String(i), t, "2026-12-30", []))));
  assert.deepEqual(calendar.rows.map((r) => r.horseIds), [[], [], []]);
  const own = withTitleHorses(barn([date("1", "Farrier - Copper", "2026-12-30", ["t"])]));
  assert.deepEqual(own.calendar.rows[0].horseIds, ["t"], "horses saved on the date win over its title");
});
