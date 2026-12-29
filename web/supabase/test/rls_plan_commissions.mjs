// What people earn when somebody they invited pays for a plan (migration 20261226212200): the settled split to the penny, held, private, and taken
// back exactly on refunds and chargebacks.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_plan_commissions.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await rows(sql, p))[0];
const must = (ok, why) => { if (!ok) throw new Error(why); };
const same = (got, want, why) => must(JSON.stringify(got) === JSON.stringify(want), `${why}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
const ref = (kind) => `${kind}_${randomUUID().replaceAll("-", "").slice(0, 20)}`;

// A buyer with four inviters above them, each invited by the next.
async function upline() {
  const people = [];
  for (let i = 0; i < 6; i++) people.push(await member());
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_inviter_change', 'on', true)`);
  for (let i = 0; i < 5; i++) await db.query(`update horsegpt.accounts set invited_by = $2 where user_id = $1`, [people[i], people[i + 1]]);
  return people;
}
const invoice = async (buyer, gross, net) => (await one(
  `insert into horsegpt.invoices (account_id, stripe_invoice_id, status, gross_cents, net_cents, paid_at) values ($1, $2, 'paid', $3, $4, now()) returning id`, [buyer, ref("in"), gross, net])).id;
const event = async (kind, buyer, inv, cents) => (await one(
  `insert into horsegpt.sale_events (kind, account_id, amount_cents, currency, plan_slug, invoice_id, stripe_ref, occurred_at) values ($1, $2, $3, 'usd', 'plus', $4, $5, clock_timestamp()) returning row_uuid id`,
  [kind, buyer, cents, inv, ref(kind)])).id;
const lines = async (ev) => (await rows(`select amount_cents c from horsegpt.plan_affiliate_earnings where sale_event_id = $1 order by tier`, [ev])).map((r) => r.c);

await check("a plan sale pays a third of net, split 40/30/20/10 over four levels and no further", async () => {
  const p = await upline();
  const ev = await event("sale", p[0], await invoice(p[0], 2000, 1912), 2000);
  const got = await lines(ev); // a third of 1912 is 637
  same(got, [255, 191, 127, 64], "shares");
  same((await rows(`select affiliate_id a from horsegpt.plan_affiliate_earnings where sale_event_id = $1 order by tier`, [ev])).map((r) => r.a), p.slice(1, 5), "who");
  const l = await one(`select available_on - current_date d, test_mode t from horsegpt.plan_affiliate_earnings where sale_event_id = $1 limit 1`, [ev]);
  must(l.d >= 13 && l.d <= 14 && l.t === true, JSON.stringify(l));
});
await check("nobody above the buyer means no lines, and nothing breaks", async () => {
  const a = await member();
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_inviter_change', 'on', true)`);
  await db.query(`update horsegpt.accounts set invited_by = null where user_id = $1`, [a]);
  same(await lines(await event("sale", a, await invoice(a, 800, 747), 800)), [], "lines");
});
await check("the lines wait until net is known, and are made once", async () => {
  const p = await upline();
  const inv = await invoice(p[0], 2000, null);
  const ev = await event("sale", p[0], inv, 2000);
  same(await lines(ev), [], "before");
  await db.query(`update horsegpt.invoices set net_cents = 1912, fee_cents = 88 where id = $1`, [inv]);
  same(await lines(ev), [255, 191, 127, 64], "after");
  await db.query(`update horsegpt.invoices set net_cents = 1900 where id = $1`, [inv]);
  same(await lines(ev), [255, 191, 127, 64], "still");
});
await check("two part refunds that add up to the whole take back exactly what was paid", async () => {
  const p = await upline();
  const inv = await invoice(p[0], 2000, 1912);
  await event("sale", p[0], inv, 2000);
  const first = await lines(await event("refund", p[0], inv, 700));
  must(first.every((c) => c < 0), `first ${first}`);
  await event("refund", p[0], inv, 1300);
  const left = await rows(`select tier, sum(amount_cents)::int s from horsegpt.plan_affiliate_earnings where invoice_id = $1 group by tier order by tier`, [inv]);
  same(left.map((r) => r.s), [0, 0, 0, 0], "left");
  same((await lines(await event("chargeback", p[0], inv, 2000))).map((c) => c + 0), [0, 0, 0, 0], "a chargeback after a full refund");
});
await check("the event for the affiliate ledger still says who is owed on each level and what was kept", async () => {
  const p = await upline();
  const inv = await invoice(p[0], 2000, 1912);
  await event("sale", p[0], inv, 2000);
  const e = await one(`select payload from horsegpt.outbound_events where kind = 'sale_paid' and payload ->> 'invoice_id' = $1`, [inv]);
  same(e.payload.paid_upline.map((t) => t.tier), [1, 2, 3, 4], "tiers");
  must(e.payload.net_cents === 1912, `kept ${e.payload.net_cents}`);
});
await check("a person sees only their own lines, never who paid, and can't write any", async () => {
  const p = await upline();
  await event("sale", p[0], await invoice(p[0], 2000, 1912), 2000);
  await as("authenticated", p[1]);
  const mine = await rows(`select * from horsegpt.my_invite_earnings()`);
  must(mine.length === 1 && mine[0].amount_cents === 255 && mine[0].state === "waiting" && !("buyer_id" in mine[0]), JSON.stringify(mine));
  must((await rows(`select id from horsegpt.plan_affiliate_earnings`)).length === 1, "others' lines show");
  await mustFail(`select buyer_id from horsegpt.plan_affiliate_earnings`, [], /permission denied/);
  await mustFail(`insert into horsegpt.plan_affiliate_earnings (sale_event_id) values (gen_random_uuid())`, [], /permission denied/);
  await mustFail(`select horsegpt._plan_commission(gen_random_uuid())`, [], /permission denied/);
  await as("authenticated", p[5]);
  must((await rows(`select * from horsegpt.my_invite_earnings()`)).length === 0, "level five sees something");
});
await check("the invite page's numbers: people on each level, the shares, and test money never shown as real", async () => {
  const p = await upline();
  await event("sale", p[0], await invoice(p[0], 2000, 1912), 2000);
  await as("authenticated", p[4]);
  const { j } = await one(`select horsegpt.my_invite_program() j`);
  same(j.levels.map((l) => l.people), [1, 1, 1, 1], "people");
  same(j.levels.map((l) => l.share_pct), [13.3, 10, 6.7, 3.3], "share of net");
  must(j.waiting_cents === 0 && j.ready_cents === 0 && j.test_cents === 64, JSON.stringify(j));
  must(/may earn/.test(j.disclosure) && j.posts.length >= 1, "wording");
});
await check("the wallet counts real plan earnings, takes refunds off, and leaves practice sales out", async () => {
  const p = await upline();
  const inv = await invoice(p[0], 2000, 1912);
  const sum = async () => (await one(`select coalesce(sum(cents), 0)::int s from horsegpt.cash_earnings($1)`, [p[1]])).s;
  await event("sale", p[0], inv, 2000);
  same(await sum(), 0, "practice");
  await db.query(`insert into horsegpt.system_settings (key, value, description) values ('stripe_live_mode', 'true', 'test') on conflict (key) do update set value = 'true'`);
  const real = await invoice(p[0], 2000, 1912);
  await event("sale", p[0], real, 2000);
  same(await sum(), 255, "real");
  await event("refund", p[0], real, 2000);
  same(await sum(), 0, "after a refund");
});
await check("a note on an invite can be changed by the person who made it, only", async () => {
  const [a, b] = [await member(), await member()];
  await asOwner();
  const { id } = await one(`insert into horsegpt.invite_links (created_by, invitee_email_hash) values ($1, horsegpt.email_hash('x@example.test')) returning id`, [a]);
  await as("authenticated", b);
  await mustFail(`select horsegpt.invite_set_label($1, 'Mine')`, [id], /HG_NOT_FOUND/);
  await as("authenticated", a);
  await db.query(`select horsegpt.invite_set_label($1, '  Met at the arena ')`, [id]);
  await asOwner();
  must((await one(`select label from horsegpt.invite_links where id = $1`, [id])).label === "Met at the arena", "label");
});
await finish();
