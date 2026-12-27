// A seller is stopped while buyers have card pages open: every page is closed, so nobody can pay them any more. Made-up people
// and made-up Stripe answers. Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_stopped.mjs
import assert from "node:assert/strict";
import { admin } from "./harness/billing_admin-helpers.mjs";
import { cardPages, paidPage, pay } from "./harness/card-pages.mjs";
import { flag, member, q } from "./harness/market-helpers.mjs";
import { check, finish } from "./harness/rls-harness.mjs";
import { changed, CLEARED, cleared, clearedSeller, on, says, teenCleared, turns18, unlink } from "./harness/seller-helpers.mjs";
import { sells } from "./harness/seller-sells.mjs";
import { pressCloseMyAccount, pressStatus, timer } from "./harness/stop-doors.mjs";
import { stripeHas, StripeError } from "./harness/stripe-doors.mjs";
import { pressBuy } from "./harness/ticket-doors.mjs";

const STOPPED = { ...CLEARED, charges_enabled: false }, MANY = 60; // the database names 50 pages at a time
const are = (pages) => pages.map((p) => p.status);
const states = async (uid) => (await q("select state from horsegpt.seller_charges where seller_id = $1", [uid])).map((c) => c.state);
/** A cleared seller with this many buyers on an open card page. */
async function stand(buyers = 1, seller = null) {
  await on();
  if (!seller) seller = clearedSeller;
  const who = await seller(), uid = who.uid ?? who.teen, { ticket } = await sells(uid), pages = cardPages();
  for (let i = 0; i < buyers; i += 1) await pressBuy(await member(), ticket);
  assert.deepEqual(are(pages), Array(buyers).fill("open"));
  return { ...who, uid, ticket, pages };
}
async function teen() { await flag("market_minors", true); return teenCleared(); }

await check(`Stripe stops a seller with ${MANY} open pages: every one is closed`, async () => {
  const { uid, id, pages } = await stand(MANY);
  says(id, STOPPED);
  assert.equal((await changed(id)).status, 200);
  assert.deepEqual(are(pages), Array(MANY).fill("expired"));
  assert.deepEqual(await states(uid), Array(MANY).fill("closed"));
});

await check("pages that won't close are tried once each and don't keep the others open; the notice fails, and the next one closes them", async () => {
  const { id, pages } = await stand(MANY), stuck = pages.slice(0, 55), tries = [];
  for (const p of stuck) stripeHas(`/checkout/sessions/${p.id}/expire`, () => { tries.push(p.id); throw new StripeError("down", 500); });
  says(id, STOPPED);
  assert.notEqual((await changed(id)).status, 200);
  assert.deepEqual(are(pages), [...Array(55).fill("open"), ...Array(5).fill("expired")]);
  assert.deepEqual(tries.sort(), stuck.map((p) => p.id).sort());
  for (const p of stuck) stripeHas(`/checkout/sessions/${p.id}/expire`, () => { p.status = "expired"; return p; });
  assert.equal((await changed(id)).status, 200);
  assert.deepEqual(are(pages), Array(MANY).fill("expired"));
});

for (const status of ["frozen", "banned"]) {
  await check(`staff change a seller to ${status}: the open page is closed, another seller's stays`, async () => {
    const other = await stand(), mine = other.pages, { uid, pages } = await stand();
    assert.deepEqual(await pressStatus(await admin("owner"), uid, status), { ok: true });
    assert.equal(await cleared(uid), false);
    assert.equal(await pay(pages[0]), "closed");
    assert.deepEqual([await states(uid), are(mine), await states(other.uid)], [["closed"], ["open"], ["open"]]);
  });
}

await check("a hold that didn't save, and one that is taken off, close nothing", async () => {
  const { uid, pages } = await stand();
  assert.equal((await pressStatus(await member(), uid, "frozen")).ok, false);
  assert.deepEqual(await pressStatus(await admin("owner"), uid, "active"), { ok: true });
  assert.deepEqual(are(pages), ["open"]);
});

await check("a seller closes their own account: the open page is closed", async () => {
  const { uid, pages } = await stand();
  assert.equal((await pressCloseMyAccount(uid)).ok, true);
  assert.deepEqual([are(pages), await states(uid)], [["expired"], ["closed"]]);
});

await check("the parent a teen is paid through is put on hold: the teen's open page is closed", async () => {
  const { uid, parent, pages } = await stand(1, teen);
  assert.deepEqual(await pressStatus(await admin("owner"), parent, "frozen"), { ok: true });
  assert.equal(await cleared(uid), false);
  assert.deepEqual(are(pages), ["expired"]);
});

await check("the parent's link ends, and nobody says so: the timer closes the teen's open page, however many there are", async () => {
  const other = await stand(), { uid, parent, pages } = await stand(MANY, teen);
  assert.deepEqual(await timer(), { status: 200, closed: 0 });
  await unlink(uid, parent);
  assert.deepEqual(await timer(), { status: 200, closed: MANY });
  assert.deepEqual(are(pages), Array(MANY).fill("expired"));
  assert.deepEqual(are(other.pages), ["open"]);
  assert.deepEqual(await timer(), { status: 200, closed: 0 });
});

await check("a teen turns 18, and an event changes hands: the timer closes both pages", async () => {
  const grown = await stand(1, teen), sold = await stand(), next = await clearedSeller();
  await turns18(grown.uid);
  await q("set local session_replication_role = replica"); // only staff can hand an event over
  await q("update horsegpt.events set owner_id = $2 where id = (select event_id from horsegpt.event_ticket_types where id = $1)", [sold.ticket, next.uid]);
  await q("set local session_replication_role = origin");
  assert.deepEqual(await timer(), { status: 200, closed: 2 });
  assert.deepEqual([are(grown.pages), are(sold.pages)], [["expired"], ["expired"]]);
});

await check("the timer: refused without its secret; says so when Stripe doesn't answer; leaves a page that was paid first", async () => {
  const { uid, parent, pages } = await stand(2, teen);
  await unlink(uid, parent);
  assert.equal((await timer("wrong")).status, 401);
  assert.deepEqual(are(pages), ["open", "open"]);
  paidPage(pages[0]);
  stripeHas(`/checkout/sessions/${pages[1].id}/expire`, new StripeError("down", 500));
  assert.equal((await timer()).status, 502);
  stripeHas(`/checkout/sessions/${pages[1].id}/expire`, () => { pages[1].status = "expired"; return pages[1]; });
  assert.deepEqual(await timer(), { status: 200, closed: 1 });
  assert.deepEqual([are(pages), (await states(uid)).sort()], [["complete", "expired"], ["closed", "open"]]);
});
await finish();
