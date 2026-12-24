// The 1099-NEC file adds up commissions really paid in the year, and only admins can see or download it.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const YEAR = new Date().getUTCFullYear();
const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
// Only the payout row matters here, so the sale behind it is left out.
const paid = async (who, cents, { at = `${YEAR}-06-01T12:00:00Z`, test = false } = {}) => {
  await asOwner();
  await db.query(`set session_replication_role = replica`);
  await db.query(`insert into horsegpt.learn_affiliate_earnings (earning_id, tier, affiliate_id, entry_kind, source_kind, platform_fee_cents, pool_bps, pool_cents, tier_bps, amount_cents,
    affiliate_age_group, payout_route, available_on, test_mode, stripe_ref, paid_out_at) values (gen_random_uuid(), 1, $1, $2, 'course', 0, 3333, 0, 4000, $3, '18_plus', 'member', current_date, $4, gen_random_uuid()::text, $5)`,
    [who, cents < 0 ? "refund" : "sale", cents, test, at]);
  await db.query(`set session_replication_role = origin`);
};
const w9 = async (who, status = "on_file") => { await asOwner(); await db.query(`insert into horsegpt_lockbox.tax_w9 (user_id, legal_name, tin_last4, status) values ($1, 'Sample Legal Name', '0042', $2)`, [who, status]); };
const file = async (boss, year = YEAR) => { await as("authenticated", boss); return rows(`select * from horsegpt.admin_1099_file($1)`, [year]); };

await check("exactly the limit is on the file, one cent under is not", async () => {
  const [boss, at, under] = [await admin(), await member(), await member()];
  await paid(at, 150000); await paid(at, 50000); await w9(at);
  await paid(under, 199999);
  const r = await file(boss);
  assert(r.length === 1 && Number(r[0].paid_cents) === 200000 && r[0].form_state === "ready" && r[0].tin_last4 === "0042", JSON.stringify(r));
});

await check("refunds come off; unpaid, test and other years' money never counts", async () => {
  const [boss, a] = [await admin(), await member()];
  await paid(a, 210000); await paid(a, -20000);
  await paid(a, 900000, { at: null }); await paid(a, 900000, { test: true }); await paid(a, 900000, { at: `${YEAR - 1}-06-01T12:00:00Z` });
  assert((await file(boss)).length === 0, "190000 is under the limit");
  await paid(a, 10000);
  assert(Number((await file(boss))[0].paid_cents) === 200000, "back at the limit");
});

await check("New Year's Eve counts in the app's own time zone", async () => {
  const [boss, a] = [await admin(), await member()];
  await paid(a, 300000, { at: `${YEAR}-01-01T03:00:00Z` });
  assert((await file(boss)).length === 0, "still last year there");
});

await check("no W-9, a rejected one and a W-8 are each marked, not ready", async () => {
  const [boss, none, bad, abroad] = [await admin(), await member(), await member(), await member()];
  for (const who of [none, bad, abroad]) await paid(who, 250000);
  await w9(bad, "rejected");
  await db.query(`insert into horsegpt_lockbox.tax_w8 (user_id, tin_last4) values ($1, '0000')`, [abroad]);
  assert((await file(boss)).map((r) => r.form_state).sort().join() === "foreign,missing,rejected", "states");
  const s = (await one(`select horsegpt.admin_1099_summary($1) s`, [YEAR])).s;
  assert(s.people === 3 && s.ready === 0 && s.waiting === 2 && s.foreign === 1 && Number(s.paid_cents) === 750000, JSON.stringify(s));
});

await check("the limit is the Admin rule", async () => {
  const [boss, a] = [await admin(), await member()];
  await paid(a, 70000);
  await db.query(`update horsegpt.commerce_rules set value_int = 60000 where rule_key = 'nec_1099_threshold_cents'`);
  assert((await file(boss)).length === 1, "lower limit");
  await asOwner();
  await db.query(`update horsegpt.commerce_rules set value_int = 200000 where rule_key = 'nec_1099_threshold_cents'`);
});

await check("a download is logged without names or tax digits", async () => {
  const [boss, a] = [await admin(), await member()];
  await paid(a, 250000); await w9(a);
  await file(boss);
  await asOwner();
  const log = await one(`select * from horsegpt.audit_log where actor = $1 and action = 'tax_form_download'`, [boss]);
  assert(log && log.after.people >= 1 && !JSON.stringify(log).includes("0042") && !JSON.stringify(log).includes("Sample Legal"), JSON.stringify(log));
});

await check("members and visitors get nothing, and a wrong year is refused", async () => {
  const [boss, a] = [await admin(), await member()];
  await as("authenticated", a);
  for (const q of [`select * from horsegpt.admin_1099_file(${YEAR})`, `select horsegpt.admin_1099_summary(${YEAR})`, `select * from horsegpt.tax_1099_lines(${YEAR})`]) await mustFail(q);
  await as("anon", null);
  await mustFail(`select * from horsegpt.admin_1099_file(${YEAR})`);
  await as("authenticated", boss);
  await mustFail(`select * from horsegpt.tax_1099_lines(${YEAR})`);
  await mustFail(`select * from horsegpt.admin_1099_file(2025)`);
});

await finish();
