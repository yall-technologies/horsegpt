// Notices about a connected seller: read from Stripe as that seller, and refused when the account isn't one of ours.
// Made-up notices only. Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_notices.mjs
import assert from "node:assert/strict";
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, asOwner, evt, member, one, rid } from "./harness/billing_admin-helpers.mjs";
import { joinSeller, runAgain, SELLER, sellerNotice } from "./harness/stripe-doors.mjs";

const sale = () => evt("checkout.session.completed", { id: rid("cs_test_"), mode: "payment", payment_status: "paid", metadata: {} });
const kept = async (e) => { await asOwner(); return one("select status, account, attempts from horsegpt.webhook_events where event_id = $1", [e.id]); };
const lined = async (e) => { await asOwner(); return (await one("select count(*)::int n from horsegpt.lane4_outbox where payload ->> 'event_id' = $1", [e.id])).n; };
/** How many alerts about this seller one admin got. */
const alerts = async (staff) => { await asOwner(); return (await one("select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'staff_alert' and body like $2", [staff, `%${SELLER}%`])).n; };

await check("a seller's payment is read from Stripe as that seller and counted once", async () => {
  const staff = await admin();
  await joinSeller();
  const e = sale();
  assert.equal((await sellerNotice(e)).status, 200);
  assert.equal((await sellerNotice(e)).result, "duplicate");
  assert.deepEqual([await kept(e), await lined(e), await alerts(staff)], [{ status: "processed", account: SELLER, attempts: 0 }, 1, 0]);
});

await check("a seller account we don't know: Stripe isn't asked, nothing is counted, staff get one alert, and it counts once the seller is on our books", async () => {
  const e = sale(), other = sale(), staff = await admin();
  const asked = [], real = globalThis.stripeDoors.stripe;
  globalThis.stripeDoors.stripe = (...a) => { asked.push(a[1]); return real(...a); };
  try {
    assert.equal((await sellerNotice(e)).status, 500);
    assert.equal((await sellerNotice(other)).status, 500);
    assert.deepEqual(asked, []);
  } finally {
    globalThis.stripeDoors.stripe = real;
  }
  assert.deepEqual([await kept(e), await lined(e), await alerts(staff)], [{ status: "failed", account: SELLER, attempts: 1 }, 0, 1]);
  await joinSeller("acct_madeup00000002");
  assert.equal((await sellerNotice(e)).status, 500, "another seller joining doesn't let this one in");
  await joinSeller();
  assert.equal((await sellerNotice(e)).status, 200);
  assert.equal(await lined(e), 1);
});

await check("a failed seller notice that staff run again is still read as that seller", async () => {
  const e = sale();
  assert.equal((await sellerNotice(e)).status, 500);
  await joinSeller();
  assert.equal((await runAgain(e.id)).status, 200);
  assert.deepEqual([(await kept(e)).status, await lined(e)], ["processed", 1]);
});

await check("an account name that isn't one is turned away and not kept", async () => {
  const e = sale();
  for (const bad of ["acct_", "cus_madeup0001", "acct_madeup0001\nX-Other: 1"]) assert.equal((await sellerNotice(e, bad)).status, 400);
  assert.equal(await kept(e), undefined);
});

await check("members can't ask which seller accounts we know", async () => {
  const uid = await member();
  for (const role of ["authenticated", "anon"]) {
    await as(role, uid);
    await mustFail("select horsegpt.svc_seller_account_known($1)", [SELLER], /permission denied/);
  }
  await asOwner();
  await db.query("set local role service_role");
  assert.equal((await one("select horsegpt.svc_seller_account_known($1) known", [SELLER])).known, false);
});
await finish();
