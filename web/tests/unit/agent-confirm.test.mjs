// A tap on Confirm saves once: the real propose(), confirmAction() and cancelAction(), a stand-in database.
//   node --test tests/unit/agent-confirm.test.mjs
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { barn, CLASS, LOST, TODAY } from "./fixtures/agent-world.mjs";

const HOME = "../../src/features/chat-ai/";
const { AGENT_ACTIONS } = await import(`${HOME}config/agent-actions/index.ts`);
const { propose } = await import(`${HOME}services/propose.ts`);
const { confirmAction } = await import(`${HOME}services/confirm-action.ts`);
const { cancelAction } = await import(`${HOME}services/cancel-action.ts`);
const { claim } = await import(`${HOME}services/claim.ts`);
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
const SHOW = "enter_show", MINUTE = 60_000, STILL_WORKING = 15 * MINUTE;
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

for (const key of Object.keys(WAITS)) {
  test(`${key}: a Cancel while the save is running doesn't count`, async () => {
    let cancel;
    const { writes, cards, id } = await waiting(key, { onWrite: async () => { cancel = await cancelAction(id); return null; } });
    assert.equal((await confirmAction(id)).ok, true);
    assert.equal(cancel.ok, false);
    assert.deepEqual([writes, cards[0].status], [WAITS[key][1], "done"]);
  });

  test(`${key}: the connection drops during the save, so the member is told to look first`, async () => {
    const { cards, id } = await waiting(key, { onWrite: () => LOST });
    assert.deepEqual(await confirmAction(id), { ok: false, message: UNSURE });
    assert.deepEqual([cards[0].status, cards[0].error], ["failed", UNSURE]);
  });
}

test("a save that is refused closes the card with the reason, and asking again makes a new one", async () => {
  const { cards, id } = await waiting(SHOW, { onWrite: () => ({ message: "HG_ENTRIES_CLOSED" }) });
  const tap = await confirmAction(id);
  assert.deepEqual(tap, { ok: false, message: "Entries aren't open for that class right now." });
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
    mock.timers.tick(STILL_WORKING - MINUTE);
    assert.match((await tap(id)).message, /still being worked on/);
    assert.equal(cards[0].status, "pending");
    mock.timers.tick(MINUTE);
    assert.deepEqual(await tap(id), { ok: false, message: UNSURE });
    assert.deepEqual([cards[0].status, cards[0].error, writes], ["failed", UNSURE, []]);
  }
});

test("the save works but closing the card fails once: it is tried again", async () => {
  let tries = 0;
  const { cards, writes, id } = await waiting(SHOW, { onCard: (c) => (c.status === "done" && ++tries === 1 ? "before" : null) });
  assert.equal((await confirmAction(id)).ok, true);
  assert.deepEqual([cards[0].status, tries, writes], ["done", 2, WAITS[SHOW][1]]);
});

test("the tap lands but its answer is lost: the card is read again and the tap goes on", async () => {
  for (const [tap, end, saved] of [[confirmAction, "done", WAITS[SHOW][1]], [cancelAction, "cancelled", []]]) {
    let lost = 0;
    const { cards, writes, id } = await waiting(SHOW, { onCard: () => (lost++ ? null : "after") });
    assert.equal((await tap(id)).ok, true);
    assert.deepEqual([cards[0].status, writes], [end, saved]);
  }
});

test("the tap never lands: nothing is saved and the next tap works", async () => {
  let lost = 0;
  const { writes, id } = await waiting(SHOW, { onCard: () => (lost++ ? null : "before") });
  assert.match((await confirmAction(id)).message, /Nothing was saved/);
  assert.deepEqual(writes, []);
  assert.equal((await confirmAction(id)).ok, true);
});

test("a tap can't take a card that is closed, and one that loses to Cancel is told so", async () => {
  const { cards, id } = await waiting(SHOW);
  Object.assign(cards[0], { status: "cancelled" });
  assert.match((await claim(id)).message, /was cancelled/);
  assert.equal(cards[0].decided_at, null);
});

test("an expired card is cancelled, and one another tap already holds is left alone", async () => {
  const open = await waiting(SHOW);
  open.cards[0].created_at = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  assert.match((await confirmAction(open.id)).message, /expired after 24 hours/);
  assert.deepEqual([open.cards[0].status, open.cards[0].error, open.writes], ["cancelled", "Expired", []]);

  let seen = 0;
  const held = await waiting(SHOW, { onLook: () => { if (++seen === 1) held.cards[0].decided_at = new Date().toISOString(); } });
  held.cards[0].created_at = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  assert.match((await confirmAction(held.id)).message, /still being worked on/);
  assert.deepEqual([held.cards[0].status, held.writes], ["pending", []]);
});

test("a card whose details are no longer valid is closed, unless another tap already holds it", async () => {
  const open = await waiting(SHOW);
  open.cards[0].args = {};
  assert.match((await confirmAction(open.id)).message, /no longer valid/);
  assert.deepEqual([open.cards[0].status, open.cards[0].error, open.writes], ["failed", "Details no longer valid", []]);

  let seen = 0;
  const held = await waiting(SHOW, { onLook: () => { if (++seen === 1) held.cards[0].decided_at = new Date().toISOString(); } });
  held.cards[0].args = {};
  assert.match((await confirmAction(held.id)).message, /still being worked on/);
  assert.deepEqual([held.cards[0].status, held.writes], ["pending", []]);
});

test("the save works but closing the card fails twice: the member is told the save happened", async () => {
  const { cards, writes, id } = await waiting(SHOW, { onCard: (c) => (c.status === "done" ? "before" : null) });
  const tap = await confirmAction(id);
  assert.equal(tap.ok, true);
  assert.match(tap.message, /save went through, but this card could not be updated/);
  assert.deepEqual([cards[0].status, writes], ["pending", WAITS[SHOW][1]]);
});
