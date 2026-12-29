// Every action the guided flow can ask for waits for the member's yes: the real propose(), confirmAction() and cancelAction(), a stand-in database.
//   node --test tests/unit/guided-waits-for-yes.test.mjs
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { barn, CLASS, LOST, TODAY } from "./fixtures/agent-world.mjs";

const HOME = "../../src/features/chat-ai/";
const { AGENT_ACTIONS } = await import(`${HOME}config/agent-actions/index.ts`);
const { SPECS } = await import(`${HOME}domain/guided/actions/specs/index.ts`);
const { propose } = await import(`${HOME}services/propose.ts`);
const { confirmAction } = await import(`${HOME}services/confirm-action.ts`);
const { cancelAction } = await import(`${HOME}services/cancel-action.ts`);
const { UNSURE } = await import(`${HOME}domain/agent-engine-shared.ts`);

// [what it was asked to do, what a yes saves]
const ASKED = {
  add_horse: [{ name: "Maple" }, ["animals:insert"]],
  log_care: [{ horse: "Dusty", kind: "trim", date: TODAY }, ["care_record_add"]],
  log_vitals: [{ horse: "Dusty", temp_f: 100.5 }, ["care_record_add"]],
  add_reminder: [{ title: "Order hay", date: "tomorrow" }, ["calendar_events:insert"]],
  add_expense: [{ amount: 40, kind: "feed" }, ["expenses:insert"]],
  log_ride: [{ horse: "Dusty", kind: "ride", minutes: 30 }, ["training_logs:insert"]],
  add_goal: [{ kind: "custom", title: "Ride more" }, ["rider_goals:insert"]],
  enter_show: [{ event_slug: "bluebonnet-winter", class_id: CLASS, horse: "Dusty" }, ["entries:insert"]],
  post_listing: [{ kind: "tack", title: "Roping saddle", price: 400, state: "TX" }, ["listings:insert"]],
  add_calendar_item: [{ title: "Clinic", date: "2027-01-09" }, ["calendar_events:insert"]],
  move_calendar_item: [{ item: "Farrier", to_date: "2027-01-10" }, ["calendar_complete"]],
  mark_item_done: [{ item: "Farrier" }, ["calendar_complete"]],
  update_horse: [{ horse: "Dusty", color: "bay" }, ["animals:update"]],
  mark_goal_met: [{ goal: "Run a 1D" }, ["rider_goals:update"]],
  save_market_search: [{ words: "barrel horse" }, ["listing_alerts:insert"]],
  set_ad_status: [{ ad: "Used roping saddle", status: "sold" }, ["listings:update"]],
  add_training_plan: [{ title: "Winter legs", items: [{ day: 1, exercise: "Long trot", minutes: 20 }] }, ["training_plans:insert"]],
  add_stock: [{ tag: "31" }, ["stock_animals:insert"]],
  log_stock_use: [{ tag: "14", runs: 3 }, ["stock_use_log:insert"]],
  add_milestone: [{ horse: "Dusty", title: "First show" }, ["horse_milestones:insert"]],
  write_horse_story: [{ horse: "Dusty", about: "A kind horse." }, ["horse_life:upsert"]],
  share_horse_card: [{ horse: "Dusty", for: "Ann" }, ["horse_card_make"]],
  report_horse_missing: [{ horse: "Dusty", last_seen_at: "Smith Arena" }, ["horse_alert_post"]],
  follow_horse: [{ horse: "Comet" }, ["follows:insert"]],
};
const NOW = `${TODAY}T18:00:00Z`, DAY_MS = 86_400_000;
const keys = Object.keys(ASKED);
beforeEach(() => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(NOW) }); });

async function waiting(key, home = {}) {
  const at = barn(home);
  const made = await propose(key, ASKED[key][0], null, { always: true });
  assert.equal(made.state, "waiting", `${key}: ${JSON.stringify(made)}`);
  return { ...at, id: made.id };
}

test("the list here is every action there is", () => {
  assert.equal(keys.length, 24);
  assert.deepEqual([...keys].sort(), Object.keys(AGENT_ACTIONS).sort());
  assert.deepEqual([...keys].sort(), SPECS.map((s) => s.key).sort());
});

for (const key of keys) {
  test(`${key}: nothing saved until the yes, then saved once`, async () => {
    const { cards, writes, id } = await waiting(key);
    assert.deepEqual(writes, [], "saved before the yes");
    assert.deepEqual(cards.map((c) => [c.action, c.status, c.risk]), [[key, "pending", "confirm"]]);
    const yes = await confirmAction(id);
    assert.equal(yes.ok, true, yes.message);
    assert.deepEqual(writes, ASKED[key][1]);
    assert.equal(cards[0].status, "done");
    assert.equal((await confirmAction(id)).ok, false);
    assert.equal((await cancelAction(id)).ok, false);
    assert.deepEqual(writes, ASKED[key][1], "saved again");
  });

  test(`${key}: a no, or a yes a day late, saves nothing`, async () => {
    const no = await waiting(key);
    assert.equal((await cancelAction(no.id)).ok, true);
    assert.equal((await confirmAction(no.id)).ok, false);
    assert.deepEqual([no.writes, no.cards[0].status], [[], "cancelled"]);
    const late = await waiting(key);
    mock.timers.tick(DAY_MS + 1);
    assert.equal((await confirmAction(late.id)).ok, false);
    assert.deepEqual([late.writes, late.cards[0].status], [[], "cancelled"]);
  });

  test(`${key}: the connection drops during the save, so the member is told to look first`, async () => {
    const { cards, id } = await waiting(key, { onWrite: () => LOST });
    assert.deepEqual(await confirmAction(id), { ok: false, message: UNSURE });
    assert.deepEqual([cards[0].status, cards[0].error], ["failed", UNSURE]);
  });

  test(`${key}: two taps at the same moment save once`, async () => {
    const twice = await waiting(key);
    const yeses = await Promise.all([confirmAction(twice.id), confirmAction(twice.id)]);
    assert.equal(yeses.filter((t) => t.ok).length, 1);
    assert.deepEqual(twice.writes, ASKED[key][1]);
    const mixed = await waiting(key);
    const [no, yes] = await Promise.all([cancelAction(mixed.id), confirmAction(mixed.id)]);
    assert.notEqual(no.ok, yes.ok);
    assert.deepEqual([mixed.writes, mixed.cards[0].status], no.ok ? [[], "cancelled"] : [ASKED[key][1], "done"]);
  });
}

test("a stand-in that saves early is caught: without the wait, a private action saves at once", async () => {
  const { writes } = barn();
  assert.equal((await propose("add_expense", ASKED.add_expense[0], null)).state, "done");
  assert.deepEqual(writes, ["expenses:insert"]);
});

test("a member under 13 and one out of AI uses get no card for what they can't do", async () => {
  const child = barn({ age: "under_13" });
  assert.equal((await propose("enter_show", ASKED.enter_show[0], null, { always: true })).state, "refused");
  const spent = barn({ used: 50 });
  assert.equal((await propose("add_expense", ASKED.add_expense[0], null, { always: true })).state, "refused");
  assert.deepEqual([child.cards, child.writes, spent.cards, spent.writes], [[], [], [], []]);
});
