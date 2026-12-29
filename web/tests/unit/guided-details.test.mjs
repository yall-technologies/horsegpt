// The card's lines name every detail that will be saved, and the day is the day it was said.   node --test tests/unit/guided-details.test.mjs
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { barn, TODAY } from "./fixtures/agent-world.mjs";

const HOME = "../../src/features/chat-ai/";
const { AGENT_ACTIONS } = await import(`${HOME}config/agent-actions/index.ts`);
const { assumedDay, detailsOf, pinDay } = await import(`${HOME}domain/guided/actions/details.ts`);
const { proposeAll } = await import(`${HOME}services/guided/propose-all.ts`);
const { confirmAction } = await import(`${HOME}services/confirm-action.ts`);
const HIDDEN = ["event_slug", "class_id"], DAY_MS = 86_400_000;
beforeEach(() => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) }); });

test("every field of every action gets its own plain line", () => {
  for (const act of Object.values(AGENT_ACTIONS)) {
    const fields = Object.keys(act.input.shape), shown = fields.filter((f) => !HIDDEN.includes(f));
    const lines = detailsOf(Object.fromEntries(fields.map((f) => [f, f === "items" ? [{ day: 7, exercise: "Walk", minutes: 5 }] : 3])));
    assert.equal(lines.length, shown.length, act.key);
    assert.equal(new Set(lines.map((l) => l.split(":")[0])).size, shown.length, `${act.key} has two lines with one name: ${lines}`);
    for (const line of lines) assert.match(line, /^[A-Z][^_]*: .+$/, `${act.key}: ${line}`);
  }
});

test("values read plainly: money, days, codes, lists and the week's exercises", () => {
  assert.deepEqual(detailsOf({ amount: 40.5, price: 400, date: "2027-01-08", kind: "horse_sale", stolen: false, parts: ["pedigree", "papers"], notes: "" }),
    ["Amount: $40.50", "Price: $400", "Day: Jan 8, 2027", "Kind: horse sale", "Stolen: no", "Shows: pedigree, papers"]);
  assert.deepEqual(detailsOf({ items: [{ day: 1, exercise: "Trot", minutes: 20, note: "easy" }, { day: 7, exercise: "Walk", minutes: 30 }] }),
    ["Each week: Monday: Trot, 20 minutes (easy); Sunday: Walk, 30 minutes"]);
});

test("a day already said is kept, and only actions that mean today get one", () => {
  assert.deepEqual(pinDay("log_ride", { date: "2026-12-20" }, TODAY), { date: "2026-12-20" });
  assert.deepEqual(pinDay("log_ride", {}, TODAY), { date: TODAY });
  assert.deepEqual(pinDay("follow_horse", { horse: "Comet" }, TODAY), { horse: "Comet" });
});

// Any action that saves another day when the same words are confirmed the next day has to be pinned.
const NO_DAY = {
  log_care: { horse: "Dusty", kind: "trim" }, log_vitals: { horse: "Dusty", temp_f: 100 }, log_ride: { kind: "ride", minutes: 30 }, add_expense: { amount: 40, kind: "feed" },
  log_stock_use: { tag: "14", runs: 3 }, add_milestone: { horse: "Dusty", title: "First show" }, add_training_plan: { title: "Legs", items: [{ day: 1, exercise: "Trot", minutes: 20 }] },
  report_horse_missing: { horse: "Dusty", last_seen_at: "Smith Arena" },
  add_reminder: { title: "Hay", date: "tomorrow" }, add_calendar_item: { title: "Clinic", date: "tomorrow" },
};
for (const [key, args] of Object.entries(NO_DAY)) {
  test(`${key}: confirmed the next day, it still saves the day it was asked`, async () => {
    const saved = async (wait) => {
      mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) });
      const { cards, rows } = barn();
      const { made } = await proposeAll([{ key, args }], null, TODAY);
      assert.equal(made[0].waits, true, JSON.stringify(made));
      mock.timers.tick(wait);
      const yes = await confirmAction(cards[0].id);
      assert.equal(yes.ok, true, yes.message);
      return rows.map((r) => ({ ...r, client_ref: null }));
    };
    assert.deepEqual(await saved(DAY_MS - 1), await saved(0));
  });
}

test("a day nobody said is shown as filled in, and a day that was said is not", () => {
  const lines = (key, args) => detailsOf(pinDay(key, args, "2026-12-29"), assumedDay(key, args));
  assert.deepEqual(lines("log_care", { horse: "Dusty", kind: "deworm" }), ["Horse: Dusty", "Kind: deworm", "Day: Dec 29, 2026 (today, because you didn't say a day)"]);
  assert.deepEqual(lines("log_care", { kind: "deworm", date: "today" }), ["Kind: deworm", "Day: Dec 29, 2026"]);
  assert.deepEqual(lines("add_expense", { amount: 40, date: "2026-12-20" }), ["Amount: $40", "Day: Dec 20, 2026"]);
  assert.match(lines("add_training_plan", { weeks: 4 })[1], /^Starts: Dec 29, 2026 \(today, because/);
  assert.deepEqual(lines("add_goal", { title: "Load quietly" }), ["Title: Load quietly"]);
});
