// The same money is never paid out twice, however many taps land at once (migration 20261224221000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_payout_once.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";
import { ownCopy } from "./harness/own-copy.mjs";

// The crowd saves for real, so it works in its own copy of the database, dropped at the end.
const copy = await ownCopy("payout_once");
const { check, db, as, asOwner, mustFail, finish } = await import("./harness/rls-harness.mjs");
const { assert, member, one, rows } = await import("./harness/wave4-helpers.mjs");
const TAPS = 10;

/** A member whose papers are all in, with money that is off its hold. */
async function ready(...cents) {
  const id = await member();
  await asOwner();
  await db.query(`insert into horsegpt.affiliate_gate2 (owner_id, agreement_version, agreement_signed_at, lockbox_tax, kyc_kyb, ofac_clear, admin_qualified, hold_until, stage)
    values ($1, 'v1', now(), true, true, true, true, now() - interval '1 day', 'held')`, [id]);
  for (const c of cents) await earn(id, c);
  return id;
}
async function earn(id, cents) {
  await asOwner();
  await db.query(`insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, amount_cents, hold_until) values ($1, $2, 1, 4000, $3, now() - interval '1 hour')`, [randomUUID(), id, cents]);
}
/** A screened payout with two signatures. */
async function signed(owner) {
  const payout = randomUUID(), [a, b] = [await member(), await member()];
  await asOwner();
  await db.query(`insert into horsegpt.payout_screens (payout_id, owner_id, ofac_status) values ($1, $2, 'clear')`, [payout, owner]);
  await db.query(`insert into horsegpt.payout_signatures (payout_id, signer_id) values ($1, $2), ($1, $3)`, [payout, a, b]);
  return payout;
}
const RELEASE = `select horsegpt.lane4_release_payout($1, $2) r`;
const release = async (owner, payout) => { await as("authenticated", owner); const { r } = await one(RELEASE, [owner, payout]); await asOwner(); return r; };
const owed = async (id) => Object.fromEntries((await rows(`select status, sum(amount_cents)::int c from horsegpt.affiliate_ledger where recipient_id = $1 group by status`, [id])).map((r) => [r.status, r.c]));
const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]); };

await check("two signatures cover one payout, not the next one", async () => {
  const me = await ready(4000), payout = await signed(me);
  assert((await release(me, payout)) === "released", "the first release");
  await earn(me, 7000);
  assert((await release(me, payout)) === "used", "the same payout again");
  const left = await owed(me);
  assert(left.payable === 4000 && left.held === 7000, JSON.stringify(left));
  assert((await release(me, await signed(me))) === "released", "a new payout with its own signatures");
  const kept = await rows(`select amount_cents::int c from horsegpt.payout_releases where owner_id = $1 order by c`, [me]);
  assert(kept.map((k) => k.c).join() === "4000,7000", JSON.stringify(kept));
});

await check("a payout with nothing due isn't used up", async () => {
  const me = await ready(), payout = await signed(me);
  assert((await release(me, payout)) === "released", "nothing due");
  await earn(me, 500);
  assert((await release(me, payout)) === "released" && (await owed(me)).payable === 500, "its first real release");
});

await check("frozen payouts stay put", async () => {
  const me = await ready(900), payout = await signed(me);
  await db.query(`update horsegpt.feature_flags set enabled = true where key = 'payout_freeze'`);
  assert((await release(me, payout)) === "frozen" && (await owed(me)).held === 900, "went out while frozen");
});

await check("over the day's money or count it waits, nothing moves, and each admin is told once", async () => {
  const boss = await member();
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [boss]);
  await setting("payout_day_cents", 10000);
  const me = await ready(10000);
  assert((await release(me, await signed(me))) === "released", "exactly at the limit");
  await earn(me, 1);
  const extra = await signed(me);
  assert((await release(me, extra)) === "over_limit" && (await release(me, extra)) === "over_limit", "a cent over");
  assert((await owed(me)).held === 1, "the cent moved");
  const told = await rows(`select body from horsegpt.notifications where user_id = $1 and kind = 'payout_over_limit'`, [boss]);
  assert(told.length === 1 && /\$0\.01/.test(told[0].body), JSON.stringify(told));
  await setting("payout_day_cents", 1000000);
  await setting("payout_day_count", 1);
  assert((await release(me, extra)) === "over_limit", "a second payout today");
  await db.query(`update horsegpt.payout_releases set released_at = now() - interval '25 hours' where owner_id = $1`, [me]);
  assert((await release(me, extra)) === "released", "the day after");
});

await check("members see their own releases, and can't write one or skip the new step", async () => {
  const me = await ready(300);
  await release(me, await signed(me));
  await as("authenticated", me);
  assert((await rows(`select 1 from horsegpt.payout_releases`)).length === 1, "their own");
  await mustFail(`insert into horsegpt.payout_releases (payout_id, owner_id, amount_cents) values (gen_random_uuid(), $1, 1)`, [me]);
  await mustFail(`select horsegpt.payout_release_checks($1, gen_random_uuid())`, [me]);
  await as("authenticated", await member());
  assert((await rows(`select 1 from horsegpt.payout_releases`)).length === 0, "someone else's");
});

/** The same statement from TAPS connections at once, each as this member and each kept. */
async function crowd(uid, sql, paramsFor) {
  const work = async (i) => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      await c.query("begin");
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
      await c.query("set local role authenticated");
      const r = (await c.query(sql, paramsFor(i))).rows[0].r;
      await c.query("commit");
      return r;
    } catch (e) { return `error: ${e.message}`; } finally { await c.end(); }
  };
  return Promise.all(Array.from({ length: TAPS }, (_, i) => work(i)));
}
const tally = (list) => list.reduce((t, x) => ({ ...t, [x]: (t[x] ?? 0) + 1 }), {});

const setup = await ready(2500, 1500);
const [pay, ...others] = [await signed(setup), await signed(setup), await signed(setup)];

await check(`${TAPS} taps on one payout at once: one release, one amount`, async () => {
  const got = tally(await crowd(setup, RELEASE, () => [setup, pay]));
  assert(got.released === 1 && got.used === TAPS - 1, JSON.stringify(got));
  const kept = await rows(`select amount_cents::int c from horsegpt.payout_releases where owner_id = $1`, [setup]);
  assert(kept.length === 1 && kept[0].c === 4000 && (await owed(setup)).payable === 4000, JSON.stringify(kept));
});

await check("different signed payouts at once can't pay the same shares twice", async () => {
  await crowd(setup, RELEASE, (i) => [setup, others[i % others.length]]);
  const { c } = await one(`select coalesce(sum(amount_cents), 0)::int c from horsegpt.payout_releases where owner_id = $1`, [setup]);
  assert(c === 4000, `released ${c}`);
});

await check(`${TAPS} sends of one wallet transfer at once: one transfer, booked once`, async () => {
  const key = randomUUID();
  const got = await crowd(setup, `select horsegpt.lane4_cash_transfer('send', 700, null, $1) r`, () => [key]);
  assert(new Set(got).size === 1 && !String(got[0]).startsWith("error"), JSON.stringify(tally(got)));
  const { n, c } = await one(`select count(*)::int n, sum(e.debit_cents)::int c from horsegpt.cash_transfers t join horsegpt.ledger_entries e on e.tx_id = t.id and e.debit_cents > 0 where t.idempotency_key = $1`, [key]);
  assert(n === 1 && c === 700, `${n} booked, ${c}`);
});

copy.dropOnExit();
await finish();
