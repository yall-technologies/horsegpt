// Seller sign-up can't be switched on until the owner has answered both questions and the missing parts are built; and who may
// read or change the card pages. Made-up people only. Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_switch.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { admin } from "./harness/billing_admin-helpers.mjs";
import { check, finish } from "./harness/rls-harness.mjs";
import { flag, member, nope, no, one, q, run } from "./harness/market-helpers.mjs";
import { answered, refusedForAll } from "./harness/seller-helpers.mjs";

const ON = "update horsegpt.feature_flags set enabled = true where key = 'seller_signup'", WHY = "Trying the seller switch";
const isOn = async () => (await one("select horsegpt.flag_on('seller_signup') v")).v;
const set = (key, value) => q("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, JSON.stringify(value)]);

await check("both questions start empty, and the parts that aren't built are named", async () => {
  const said = await q("select key, value from horsegpt.system_settings where key in ('seller_costs_paid_by', 'seller_creator_wait')");
  assert.deepEqual(said.map((s) => s.value), [null, null]);
  assert.deepEqual((await one("select horsegpt.seller_parts_missing() p")).p, ["refunds", "payments the bank takes back", "late payments", "stopping Learn renewals", "the timer that closes a stopped seller's card pages"]);
});

await check("the switch stays off, for the owner in Admin and for the owner of the database, until each is settled", async () => {
  const owner = await admin("owner");
  await refusedForAll(/HG_NOT_READY: first answer who pays the card costs/, ON);
  await set("seller_costs_paid_by", "seller");
  await refusedForAll(/HG_NOT_READY: first answer whether creators wait/, ON);
  await set("seller_creator_wait", "keep");
  await refusedForAll(/HG_NOT_READY: not built yet: refunds, payments the bank takes back, late payments, stopping Learn renewals, the timer that closes a stopped seller's card pages/, ON);
  await run(owner, "admin_set_flag", "seller_signup", true, WHY);
  await nope(owner, /HG_NOT_READY: not built yet/, "admin_set_flag", "seller_signup", true, WHY);
  await refusedForAll(/HG_NOT_READY/, "insert into horsegpt.feature_flags (key, enabled, description) values ('seller_signup', true, 'Sample') on conflict (key) do update set enabled = true");
  assert.equal(await isOn(), false);
  await answered({ costs: "seller", wait: "keep" });
  assert.equal(await run(owner, "admin_set_flag", "seller_signup", true, WHY), "on");
});

await check("other switches, and switching this one off, aren't touched", async () => {
  await flag("market_shops", true);
  await answered();
  await flag("seller_signup", true);
  await q("create or replace function horsegpt.seller_parts_missing() returns text[] language sql immutable set search_path = '' as $$ select array['refunds'] $$");
  await flag("seller_signup", false);
  assert.equal(await isOn(), false);
});

await check("only the listed answers fit; an answer can't be taken away, nor a wait Stripe can't keep be asked for, while sellers are paid", async () => {
  const owner = await admin("owner"), helper = await admin("helper");
  await nope(helper, /Only the Owner/, "admin_set_setting", "seller_costs_paid_by", '"seller"', WHY);
  await nope(owner, /HG_BAD_VALUE: horsegpt or seller/, "admin_set_setting", "seller_costs_paid_by", '"both"', WHY);
  await nope(owner, /HG_BAD_VALUE: keep or none/, "admin_set_setting", "seller_creator_wait", '"14"', WHY);
  await answered({ wait: "keep" });
  await set("learn_earnings_hold_days", 40);
  await refusedForAll(/HG_NOT_READY: Stripe can hold money for 31 days/, ON);
  await set("learn_earnings_hold_days", 14);
  await flag("seller_signup", true);
  for (const [key, value] of [["seller_costs_paid_by", "null"], ["seller_creator_wait", "null"], ["learn_earnings_hold_days", "32"]]) {
    await nope(owner, /HG_BAD_VALUE: switch seller sign-up off first/, "admin_set_setting", key, value, WHY);
  }
  await flag("seller_signup", false);
  await run(owner, "admin_set_setting", "seller_costs_paid_by", "null", WHY);
});

await check("members can't read, make or change a card page, nor call the server's functions; staff can read", async () => {
  await answered();
  const [buyer, seller, staff] = [await member(), await member(), await admin("helper")];
  const { id } = await one(`insert into horsegpt.seller_charges (kind, item_id, sale_id, buyer_id, seller_id, stripe_account, costs_paid_by, amount_cents, expires_at)
    values ('ticket', $1, $1, $2, $3, 'acct_madeup00000001', 'seller', 1500, now()) returning id`, [randomUUID(), buyer, seller]);
  const seen = async (who) => (await run(who, "is_member"), (await one("select count(*)::int n from horsegpt.seller_charges")).n);
  assert.equal(await seen(staff), 1);
  for (const who of [buyer, seller]) {
    await no(who, /denied|no rows|1 = 0|division/, "select 1 / (select count(*) from horsegpt.seller_charges)");
    await no(who, /permission denied/, "update horsegpt.seller_charges set stripe_account = 'acct_madeup00000002' where id = $1", [id]);
    await no(who, /permission denied/, "insert into horsegpt.seller_charges (kind, item_id, sale_id, stripe_account, costs_paid_by, amount_cents, expires_at) values ('gift', gen_random_uuid(), gen_random_uuid(), 'acct_madeup00000002', 'seller', 1, now())");
    await nope(who, /permission denied/, "svc_seller_charge_open", "ticket", id, who, 1);
    await nope(who, /permission denied/, "svc_seller_charge_paid", id, "cs_test_x", 1500, "usd", null, null);
    await nope(who, /permission denied/, "svc_seller_charge_saved", id, "cs_test_x");
    await nope(who, /permission denied/, "svc_seller_wait_set", "acct_madeup00000001", 0);
  }
});
await finish();
