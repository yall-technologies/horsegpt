// A tap on Confirm saves once: the real propose(), confirmAction() and cancelAction(), a stand-in database.
//   node --test tests/unit/agent-confirm.test.mjs
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { barn, CLASS, TODAY } from "./fixtures/agent-world.mjs";

const HOME = "../../src/features/chat-ai/";
const { AGENT_ACTIONS } = await import(`${HOME}config/agent-actions/index.ts`);
const { propose } = await import(`${HOME}services/propose.ts`);
const { confirmAction } = await import(`${HOME}services/confirm-action.ts`);
const { cancelAction } = await import(`${HOME}services/cancel-action.ts`);
const { UNSURE } = await import(`${HOME}domain/agent-engine-shared.ts`);
console.error = () => {};

// Every action that waits for a tap: [what it was asked to do, what the tap saves].
const WAITS = {
  enter_show: [{ event_slug: "bluebonnet-winter", class_id: CLASS, horse: "Dusty" }, ["entries:insert"]],
  post_listing: [{ kind: "tack", title: "Roping saddle", price: 400, state: "TX" }, ["listings:insert"]],
  set_ad_status: [{ ad: "Used roping saddle", status: "sold" }, ["listings:update"]],
  share_horse_card: [{ horse: "Dusty", for: "Ann" }, ["horse_card_make"]],
  report_horse_missing: [{ horse: "Dusty", last_seen_at: "Smith Arena" }, ["horse_alert_post"]],
};
const SHOW = "enter_show", MINUTE = 60_000, DAY = 86_400_000;
beforeEach(() => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) }); });

async function waiting(key, home) {
  const at = barn(home);
  const made = await propose(key, WAITS[key][0], null);
  assert.equal(made.state, "waiting", JSON.stringify(made));
  assert.deepEqual(at.writes, [], "saved before the tap");
  return { ...at, id: made.id };
}

test("the list here is every action that waits for a tap", () => {
  assert.deepEqual(Object.keys(WAITS).sort(), Object.values(AGENT_ACTIONS).filter((a) => a.risk === "confirm").map((a) => a.key).sort());
});

for (const [key, [, saves]] of Object.entries(WAITS)) {
  test(`${key}: two taps at the same moment save once`, async () => {
    const { writes, cards, id } = await waiting(key);
    const taps = await Promise.all([confirmAction(id), confirmAction(id)]);
    assert.equal(taps.filter((t) => t.ok).length, 1);
    assert.deepEqual([writes, cards[0].status], [saves, "done"]);
    assert.equal((await confirmAction(id)).ok, false);
    assert.deepEqual(writes, saves);
  });

  test(`${key}: Confirm and Cancel at the same moment never both count`, async () => {
    for (const order of [[cancelAction, confirmAction], [confirmAction, cancelAction]]) {
      const { writes, cards, id } = await waiting(key);
      const taps = await Promise.all(order.map((tap) => tap(id)));
      assert.equal(taps.filter((t) => t.ok).length, 1);
      const yes = taps[order.indexOf(confirmAction)].ok;
      assert.deepEqual([writes, cards[0].status], yes ? [saves, "done"] : [[], "cancelled"]);
    }
  });
}

test("a save that is refused closes the card with the reason, and asking again makes a new one", async () => {
  const { cards, id } = await waiting(SHOW, { onWrite: () => ({ message: "connection failure" }) });
  const tap = await confirmAction(id);
  assert.equal(tap.ok, false);
  assert.deepEqual([cards[0].status, cards[0].error], ["failed", tap.message]);
  assert.equal((await propose(SHOW, WAITS[SHOW][0], null)).state, "waiting");
});

test("a save that breaks partway tells the member to look first, and closes the card", async () => {
  const { cards, id } = await waiting(SHOW, { onWrite: () => { throw new Error("socket closed"); } });
  assert.deepEqual(await confirmAction(id), { ok: false, message: UNSURE });
  assert.deepEqual([cards[0].status, cards[0].error], ["failed", UNSURE]);
});

test("the server stopped after the tap: nothing runs twice, and later the member is told to look first", async () => {
  for (const tap of [confirmAction, cancelAction]) {
    const { cards, writes, id } = await waiting(SHOW);
    cards[0].decided_at = new Date().toISOString();
    mock.timers.tick(MINUTE);
    assert.match((await tap(id)).message, /still being worked on/);
    assert.equal(cards[0].status, "pending");
    mock.timers.tick(DAY + MINUTE);
    assert.deepEqual(await tap(id), { ok: false, message: UNSURE });
    assert.deepEqual([cards[0].status, cards[0].error, writes], ["failed", UNSURE, []]);
  }
});
