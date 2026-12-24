// A payout that didn't arrive: the member is told, sees why and can ask again, within limits (SAAS-047).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_failed_payout.mjs
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, asService, one, member, admin, rid } from "./harness/billing_admin-helpers.mjs";

const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const say = async (ref, outcome, reason = null, payout = null) => { await asService(); return (await one(`select horsegpt.svc_payout_result('stripe', $1, $2, $3, $4) r`, [ref, outcome, reason, payout])).r; };
const mine = async (who) => { await as("authenticated", who); return (await db.query(`select id, state, reason_code, tries_left from horsegpt.my_payouts()`)).rows; };
const retry = async (who, payout) => { await as("authenticated", who); return (await one(`select horsegpt.payout_retry($1) r`, [payout])).r; };
const notices = async (who) => { await asOwner(); return (await one(`select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'payout_failed'`, [who])).n; };
const status = async (payout) => { await asOwner(); return (await one(`select status from horsegpt.pay_intents where id = $1`, [payout])).status; };
async function payout({ open = true } = {}) {
  const who = await member();
  await asOwner();
  const id = (await one(`insert into horsegpt.pay_intents (owner_id, kind, amount_cents, idempotency_key) values ($1, 'payout', 123450, $2) returning id`, [who, rid("idem")])).id;
  if (open) await db.query(`insert into horsegpt.affiliate_gate2 (owner_id, agreement_version, agreement_signed_at, lockbox_tax, kyc_kyb, ofac_clear, admin_qualified) values ($1, 'v1', now(), true, true, true, true)`, [who]);
  return { who, id };
}

await check("a failed payout is told once, asked for again, and arrives", async () => {
  const boss = await admin();
  const { who, id } = await payout();
  const [first, second] = [rid("po_"), rid("po_")];
  eq([await say(first, "sent", null, id), await say(first, "failed", "account_closed"), await say(first, "failed", "account_closed")], ["sent", "failed", "already"], "first try");
  eq([await notices(who), await notices(boss)], [1, 1], "notices");
  eq(await one(`select title from horsegpt.notifications where user_id = $1 and kind = 'payout_failed'`, [who]), { title: "Your $1,234.50 payout did not go through" }, "title");
  eq(await mine(who), [{ id, state: "failed", reason_code: "account_closed", tries_left: 3 }], "what the member sees");
  eq([await retry(who, id), await retry(who, id)], ["asked", "not_failed"], "a double tap asks once");
  eq((await mine(who))[0].state, "asked", "back in line");
  eq([await say(first, "paid"), await status(id)], ["already", "started"], "a late word on the old try");
  eq([await say(second, "sent", null, id), await say(second, "paid"), await status(id)], ["sent", "paid", "paid"], "second try");
  eq(await retry(who, id), "not_failed", "nothing left to retry");
});

await check("money a bank sends back after it arrived counts as failed", async () => {
  const { who, id } = await payout();
  const ref = rid("po_");
  eq([await say(ref, "paid", null, id), await say(ref, "sent"), await say(ref, "failed", "R02"), await status(id)], ["paid", "already", "failed", "failed"], "returned");
  eq(await notices(who), 1, "told");
});

await check("a member gets three tries a day, and the Admin setting changes that at once", async () => {
  const { who, id } = await payout();
  const fail = () => say(rid("po_"), "failed", "could_not_process", id);
  await fail();
  for (let i = 0; i < 3; i++) { eq(await retry(who, id), "asked", `try ${i + 1}`); await fail(); }
  eq([await retry(who, id), (await mine(who))[0].tries_left], ["too_many", 0], "fourth");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '4' where key = 'payout_retry_per_day'`);
  eq(await retry(who, id), "asked", "setting raised");
});

await check("a retry can't slip past the payout locks", async () => {
  const shut = await payout({ open: false });
  await say(rid("po_"), "failed", null, shut.id);
  eq([await retry(shut.who, shut.id), await status(shut.id)], ["locked", "failed"], "no signed agreement");
  const { who, id } = await payout();
  await say(rid("po_"), "failed", null, id);
  await asOwner();
  await db.query(`insert into horsegpt.feature_flags (key, enabled, description) values ('payout_freeze', true, 'All payouts wait') on conflict (key) do update set enabled = true`);
  eq(await retry(who, id), "locked", "all payouts frozen");
});

await check("nobody else can see it, retry it or make up a result", async () => {
  const { who, id } = await payout();
  await say(rid("po_"), "failed", null, id);
  const other = await member();
  eq([await mine(other), await retry(other, id)], [[], "not_found"], "another member");
  await as("authenticated", who);
  await mustFail(`select horsegpt.svc_payout_result('stripe', 'po_12345', 'paid', null, '${id}')`);
  await mustFail(`select * from horsegpt_lockbox.payout_tries`);
  eq(await say(rid("po_"), "failed", null), "unknown", "a payout we never made");
});

await finish();
