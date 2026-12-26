// The Yalls Cash wallet (migrations 20261225100000 to 102000): asking, splitting, sending with a stand-in partner, history,
// what a parent sees and what staff see. Every payment here is a stand-in: no payment partner is connected.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_cash_wallet.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
// Times stay as the text the database gives, as they do in the app: a JavaScript date would drop the last digits.
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (t) => t);
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const same = (a, b, m) => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await rows(sql, p))[0];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function as(who, role = "authenticated") {
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: who?.id, role })]);
  await db.query(`set local role ${role}`);
}
async function refused(sql, params, re) {
  await db.query("savepoint s");
  let said = null;
  try { await db.query(sql, params); } catch (e) { said = e.message; }
  await db.query("rollback to savepoint s");
  assert(said !== null, `went through, should say ${re}`);
  assert(re.test(said), `said "${said}", should say ${re}`);
}
// Ages and inviters can't be changed the usual way, so the test sets them past the guards.
async function force(sql, p) {
  await db.query(`set local session_replication_role = replica`); await db.query(sql, p); await db.query(`set local session_replication_role = origin`);
}
async function member(first = "Test", more = {}) {
  await asOwner();
  const id = randomUUID(), email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: first, last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  if (more.years) await force(`update horsegpt.accounts set adult_on = current_date + make_interval(years => 18 - $2), is_18_plus = $2 >= 18, age_group = null where user_id = $1`, [id, more.years]);
  const { h } = await one(`select public_handle h from horsegpt.accounts where user_id = $1`, [id]);
  return { id, h };
}
const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2 where key = $1`, [key, JSON.stringify(value)]); };
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const ASK = `select horsegpt.cash_ask($1::jsonb, $2, $3, $4) n`;
const ask = async (from, people, { total = null, note = null, key = randomUUID() } = {}) => {
  await as(from);
  return (await one(ASK, [JSON.stringify(people.map(([p, cents]) => ({ handle: p.h, cents }))), total, note, key])).n;
};
const waiting = async (who) => { await as(who); return rows(`select * from horsegpt.cash_waiting()`); };
const history = async (who, limit = 30, before = null, id = null) => { await as(who); return rows(`select * from horsegpt.cash_history($1, $2, $3)`, [before, id, limit]); };
const ANSWER = `select horsegpt.cash_request_answer($1, $2) a`;
const answer = async (who, id, what) => { await as(who); return (await one(ANSWER, [id, what])).a; };
const notes = async (who) => { await asOwner(); return (await rows(`select title from horsegpt.notifications where user_id = $1 order by created_at, title`, [who.id])).map((r) => r.title); };
const SEND = `select horsegpt.cash_send($1, $2, $3, $4, $5) id`;
const send = async (from, to, cents, { note = null, request = null, key = randomUUID() } = {}) => { await as(from); return (await one(SEND, [to?.h ?? null, cents, note, request, key])).id; };
const finish = async (id, paid, ref = "stand-in-1", why = null) => { await as(null, "service_role"); return (await one(`select horsegpt.cash_send_finish($1, $2, $3, $4) s`, [id, paid, ref, why])).s; };
const open = async (who) => { await as(who); return (await one(`select horsegpt.cash_open() j`)).j; };
const funded = async (who, cents) => { await open(who); await as(null, "service_role"); await db.query(`select horsegpt.cash_balance_save($1, $2, $3)`, [who.id, `acct-${who.id}`, cents]); };
async function parentOf(parent, child) {
  await asOwner();
  for (const u of [parent, child]) await db.query(`insert into horsegpt_lockbox.links (user_id) values ($1) on conflict do nothing`, [u.id]);
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent.id, child.id]);
}
const follow = async (a, b) => { await asOwner(); await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [a.id, b.id]); };

await check("a request reaches the other person, with a notice, and shows on both sides", async () => {
  const [dana, lee] = [await member("Dana"), await member("Lee")];
  same(await ask(dana, [[lee, 2050]], { note: "Hay" }), 1, "asked");
  const [mine] = await waiting(dana), [theirs] = await waiting(lee);
  same([mine.mine, mine.cents, mine.note, mine.state], [true, 2050, "Hay", "open"], "asker's side");
  same([theirs.mine, theirs.cents, theirs.handle], [false, 2050, dana.h], "payer's side");
  assert((await notes(lee)).some((t) => /^Dana R\. asked you for \$20\.50$/.test(t)), `notice: ${await notes(lee)}`);
});

await check("the same tap twice asks once", async () => {
  const [a, b] = [await member(), await member()];
  const key = randomUUID();
  await ask(a, [[b, 500]], { key }); await ask(a, [[b, 500]], { key });
  same((await waiting(b)).length, 1, "requests");
});

await check("someone else reusing a key gets their own request, not the first one's", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const key = randomUUID();
  await ask(a, [[c, 500]], { key }); await ask(b, [[c, 700]], { key });
  same((await waiting(c)).map((r) => r.cents).sort(), [500, 700], "requests");
});

await check("a split asks each person, keeps the asker's own part, and shows who has finished", async () => {
  const [a, b, c] = [await member("Ana"), await member("Bo"), await member("Cy")];
  same(await ask(a, [[b, 3000], [c, 3000]], { total: 9000, note: "Stalls" }), 2, "asked");
  const mine = await waiting(a);
  same(mine.map((r) => r.split_total), [9000, 9000], "total");
  assert(mine[0].split_id && mine[0].split_id === mine[1].split_id, "not one split");
  same((await waiting(b))[0].split_id, null, "a payer sees the others' split");
  await answer(b, mine.find((r) => r.handle === b.h).id, "declined");
  same((await waiting(a)).map((r) => r.state).sort(), ["declined", "open"], "states while one is left");
  await answer(a, mine.find((r) => r.handle === c.h).id, "paid_other_way");
  same((await waiting(a)).length, 0, "split still waiting after the last answer");
});

await check("a split can't ask for more than the bill, the same person twice, or yourself", async () => {
  const [a, b] = [await member(), await member()];
  await as(a);
  const j = (...p) => JSON.stringify(p.map(([x, cents]) => ({ handle: x.h, cents })));
  await refused(ASK, [j([b, 5000]), 4000, null, randomUUID()], /HG_SPLIT_OVER/);
  await refused(ASK, [j([b, 100], [b, 100]), 400, null, randomUUID()], /HG_SAME_PERSON/);
  await refused(ASK, [j([a, 100]), null, null, randomUUID()], /HG_SELF/);
  await refused(ASK, [j(), null, null, randomUUID()], /HG_NO_PEOPLE/);
  for (const cents of [0, -5, 1.5, "x", null]) await refused(ASK, [j([b, cents]), null, null, randomUUID()], /HG_BAD_AMOUNT/);
  same((await waiting(b)).length, 0, "something was saved");
});

await check("every limit is the Admin setting, not a number in the code", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await setting("cash_request_max_cents", 200); await setting("cash_requests_a_day", 2); await setting("cash_split_people", 1); await setting("cash_note_letters", 20);
  await as(a);
  const j = (...p) => JSON.stringify(p.map(([x, cents]) => ({ handle: x.h, cents })));
  await refused(ASK, [j([b, 201]), null, null, randomUUID()], /HG_TOO_MUCH: \$2\.00/);
  await refused(ASK, [j([b, 100], [c, 100]), 200, null, randomUUID()], /HG_TOO_MANY_PEOPLE: 1/);
  await refused(ASK, [j([b, 100]), null, "x".repeat(21), randomUUID()], /HG_NOTE_LONG: 20/);
  await ask(a, [[b, 200]]); await ask(a, [[c, 200]]);
  await refused(ASK, [j([b, 100]), null, null, randomUUID()], /HG_RATE_LIMIT: 2/);
});

await check("each answer belongs to one side, and only the first counts", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await ask(a, [[b, 500]]);
  const [{ id }] = await waiting(a);
  await as(c); await refused(ANSWER, [id, "declined"], /HG_NOT_FOUND/);
  await as(b); for (const w of ["cancelled", "paid_other_way", "remind"]) await refused(ANSWER, [id, w], /HG_NOT_ALLOWED/);
  await as(a); await refused(ANSWER, [id, "declined"], /HG_NOT_ALLOWED/); await refused(ANSWER, [id, "paid"], /HG_NOT_ALLOWED/);
  same(await answer(b, id, "declined"), "declined", "declined");
  same(await answer(b, id, "declined"), "declined", "second tap");
  await as(a); await refused(ANSWER, [id, "cancelled"], /HG_ALREADY_ANSWERED/);
  same((await history(a)).map((h) => [h.kind, h.state]), [["asked", "declined"]], "asker's history");
  same((await history(b)).map((h) => [h.kind, h.state]), [["was_asked", "declined"]], "payer's history");
});

await check("a reminder waits as long as Admin says, and a request runs out on its day", async () => {
  const [a, b] = [await member(), await member()];
  await ask(a, [[b, 500]]);
  const [{ id }] = await waiting(a);
  await as(a); await refused(ANSWER, [id, "remind"], /HG_REMIND_WAIT: 24/);
  await asOwner(); await db.query(`update horsegpt.cash_requests set created_at = now() - interval '25 hours' where id = $1`, [id]);
  same(await answer(a, id, "remind"), "open", "remind");
  await as(a); await refused(ANSWER, [id, "remind"], /HG_REMIND_WAIT/);
  assert((await notes(b)).some((t) => /still waiting for \$5\.00/.test(t)), "no reminder notice");
  await asOwner(); await db.query(`update horsegpt.cash_requests set expires_at = now() - interval '1 minute' where id = $1`, [id]);
  same((await waiting(b)).length, 0, "still waiting");
  same((await history(b)).map((h) => h.state), ["ran_out"], "history");
});

await check("a blocked member can't ask, and can't be asked", async () => {
  const [a, b] = [await member(), await member()];
  await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [b.id, a.id]);
  for (const [x, y] of [[a, b], [b, a]]) { await as(x); await refused(ASK, [JSON.stringify([{ handle: y.h, cents: 100 }]), null, null, randomUUID()], /HG_NO_MEMBER/); }
});

await check("a rider under 18 follows the parent rule, and the linked parent sees it", async () => {
  const [coach, teen, parent] = [await member("Coach"), await member("Teen", { years: 15 }), await member("Parent")];
  await as(coach); await refused(ASK, [JSON.stringify([{ handle: teen.h, cents: 100 }]), null, "lesson", randomUUID()], /HG_YOUTH_RULE|HG_NO_MEMBER/);
  await follow(teen, coach);
  await as(teen); await refused(ASK, [JSON.stringify([{ handle: coach.h, cents: 100 }]), null, null, randomUUID()], /HG_YOUTH_RULE/);
  await parentOf(parent, teen);
  await ask(teen, [[coach, 1500]], { note: "Entry fee" });
  await as(parent);
  const seen = await rows(`select kind, detail from horsegpt.guardian_teen_activity($1, 50)`, [teen.id]);
  assert(seen.some((r) => r.kind === "money_request" && /\$15\.00, Entry fee/.test(r.detail)), `parent sees ${JSON.stringify(seen)}`);
  await as(coach); await refused(`select * from horsegpt.guardian_teen_activity($1, 50)`, [teen.id], /.+/);
});

await check("a parent gets the newest of each kind, so money never pushes who the teen follows off the page", async () => {
  const [friend, teen, parent] = [await member("Friend"), await member("Teen", { years: 15 }), await member("Parent")];
  await follow(teen, friend); await parentOf(parent, teen);
  for (const cents of [100, 200, 300]) await ask(teen, [[friend, cents]]);
  await as(parent);
  const kinds = (await rows(`select kind from horsegpt.guardian_teen_activity($1, 1)`, [teen.id])).map((r) => r.kind);
  same(kinds.filter((k) => k === "money_request").length, 1, "money lines");
  assert(kinds.includes("follows"), `the follow is gone: ${kinds}`);
});

await check("sending is off to start with, and nothing is saved", async () => {
  const [a, b] = [await member(), await member()];
  await funded(a, 10000); await funded(b, 0);
  await as(a); await refused(SEND, [b.h, 500, null, null, randomUUID()], /HG_MONEY_OFF/);
  same((await open(a)).money_on, false, "switch");
  await asOwner(); same((await one(`select count(*)::int n from horsegpt.cash_transfers`)).n, 0, "transfers");
});

await check("with the switch on: money is set aside, the partner's yes finishes it, both see it and the books match", async () => {
  const [a, b] = [await member("Ana"), await member("Bo")];
  await flag("cash_money_on", true); await funded(a, 10000); await funded(b, 0);
  const id = await send(a, b, 2500, { note: "Shoes" });
  same(Number((await open(a)).balance_cents), 7500, "set aside");
  same((await history(b)).length, 0, "receiver sees it before the partner said yes");
  same(await finish(id, true), "released", "finish"); same(await finish(id, false), "released", "a second answer changed it");
  same(Number((await open(a)).balance_cents), 7500, "after");
  same((await history(a)).map((h) => [h.kind, h.cents, h.state, h.note]), [["sent", 2500, "released", "Shoes"]], "sender");
  same((await history(b)).map((h) => [h.kind, h.cents]), [["got", 2500]], "receiver");
  await asOwner();
  same(await one(`select sum(debit_cents)::int d, sum(credit_cents)::int c, count(*)::int n from horsegpt.ledger_entries where tx_id = $1`, [id]), { d: 2500, c: 2500, n: 2 }, "books");
});

await check("the partner's no gives the money and the request back, and paying it again works", async () => {
  const [a, b] = [await member(), await member()];
  await flag("cash_money_on", true); await funded(a, 10000); await funded(b, 0);
  await ask(b, [[a, 4000]], { note: "Trailer" });
  const [{ id: request }] = await waiting(a);
  const first = await send(a, null, null, { request });
  same((await waiting(a))[0].state, "paying", "state");
  await as(a); await refused(SEND, [null, null, null, request, randomUUID()], /HG_ALREADY_ANSWERED/); await refused(ANSWER, [request, "declined"], /HG_ALREADY_ANSWERED/);
  same(await finish(first, false, null, "Card refused"), "failed", "finish");
  same(Number((await open(a)).balance_cents), 10000, "money back");
  same((await waiting(a))[0].state, "open", "request back");
  await finish(await send(a, null, null, { request }), true);
  same((await waiting(a)).length, 0, "still waiting");
  same((await history(b)).map((h) => [h.kind, h.state]).sort(), [["asked", "paid"], ["got", "released"]], "asker's history");
});

await check("you can't send more than you have, past the limits, to yourself, or to someone with no wallet", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await flag("cash_money_on", true); await funded(a, 1000); await funded(b, 0);
  const no = async (to, cents, re) => { await as(a); await refused(SEND, [to.h, cents, null, null, randomUUID()], re); };
  await no(b, 1001, /HG_SHORT: \$10\.00/); await no(a, 100, /HG_SELF/); await no(c, 100, /HG_THEY_ARE_NOT_SET_UP/); await no(b, 0, /HG_BAD_AMOUNT/); await no(b, -100, /HG_BAD_AMOUNT/);
  await as(c); await refused(SEND, [b.h, 100, null, null, randomUUID()], /HG_NOT_SET_UP/);
  await send(a, b, 600); await no(b, 600, /HG_SHORT: \$4\.00/);
  await setting("cash_send_max_cents", 300); await no(b, 301, /HG_TOO_MUCH: \$3\.00/);
  await setting("cash_send_day_max_cents", 700); await no(b, 200, /HG_DAY_LIMIT/);
});

await check("the same tap twice sends once, and nobody gets another member's payment by reusing its key", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await flag("cash_money_on", true); for (const m of [a, b, c]) await funded(m, 5000);
  const key = randomUUID();
  const id = await send(a, b, 100, { key });
  same(await send(a, b, 100, { key }), id, "second tap");
  assert(await send(c, b, 100, { key }) !== id, "got another member's payment");
});

await check("nobody under the age in Admin sends or gets money", async () => {
  const [teen, parent] = [await member("Teen", { years: 16 }), await member("Parent")];
  await parentOf(parent, teen);
  await flag("cash_money_on", true); await funded(teen, 5000); await funded(parent, 5000);
  await as(teen); await refused(SEND, [parent.h, 100, null, null, randomUUID()], /HG_TOO_YOUNG: 18/);
  await as(parent); await refused(SEND, [teen.h, 100, null, null, randomUUID()], /HG_TOO_YOUNG: 18/);
  await setting("cash_send_age", 16);
  await finish(await send(parent, teen, 100), true);
  await as(parent);
  assert((await rows(`select kind from horsegpt.guardian_teen_activity($1, 50)`, [teen.id])).some((r) => r.kind === "money_received"), "parent doesn't see it");
});

await check("earnings show as waiting or ready, test sales are left out, and only the person paid sees them", async () => {
  const [a, b] = [await member(), await member()];
  await asOwner();
  for (const [cents, days, status] of [[700, 5, "held"], [300, -1, "held"], [100, -1, "reversed"]])
    await db.query(`insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, amount_cents, hold_until, status) values ($1, $2, 1, 4000, $3, now() + make_interval(days => $4), $5)`, [randomUUID(), a.id, cents, days, status]);
  const home = await open(a);
  same([home.waiting_cents, home.ready_cents, home.balance_cents, home.set_up], [700, 300, 0, false], "wallet");
  same((await history(a)).map((h) => [h.kind, h.cents]).sort(), [["earned", 300], ["earned", 700]], "history");
  same((await history(b)).length, 0, "someone else's earnings");
});

await check("history pages without missing or repeating a line, even at the same moment", async () => {
  const [a, b] = [await member(), await member()];
  for (let i = 1; i <= 7; i++) await ask(a, [[b, i * 100]]);
  await asOwner(); await db.query(`update horsegpt.cash_requests set status = 'cancelled', answered_at = now() where asker_id = $1`, [a.id]);
  const seen = []; let last = null;
  for (let i = 0; i < 4; i++) { const page = await history(a, 3, last?.at ?? null, last?.id ?? null); seen.push(...page.map((r) => r.id)); last = page.at(-1) ?? last; }
  same([seen.length, new Set(seen).size], [7, 7], "lines");
});

await check("opening the wallet files a member under their real inviter, also when the old screen filed them under nobody", async () => {
  const [boss, fresh, old, alone] = [await member(), await member(), await member(), await member()];
  await force(`update horsegpt.accounts set invited_by = $1 where user_id in ($2, $3)`, [boss.id, fresh.id, old.id]);
  await force(`update horsegpt.accounts set invited_by = null where user_id = $1`, [alone.id]);
  await db.query(`insert into horsegpt.affiliate_downline (member_identity_id, inviter_identity_id, node_kind) values ($1, null, 'person')`, [old.id]);
  for (const m of [fresh, old, alone]) await open(m);
  await asOwner();
  same((await one(`select count(*)::int n from horsegpt.affiliate_downline where inviter_identity_id = $1`, [boss.id])).n, 2, "under the inviter");
  same((await one(`select count(*)::int n from horsegpt.affiliate_downline where member_identity_id = $1`, [alone.id])).n, 0, "filed under nobody");
});

await check("the switch stops the whole wallet, and signed-out visitors and members can't reach the server's parts", async () => {
  const [a, b] = [await member(), await member()];
  for (const [sql, p] of [[`select horsegpt.cash_balance_save($1, 'mine', 999999)`, [a.id]], [`select horsegpt.cash_send_finish($1, true, 'abc', null)`, [randomUUID()]], [`select horsegpt.cash_account($1)`, [a.id]], [`select * from horsegpt.cash_send_facts($1)`, [randomUUID()]],
    [`select * from horsegpt.cash_earnings($1)`, [b.id]], [`select horsegpt.cash_spendable($1)`, [b.id]],
    [`update horsegpt.cash_requests set status = 'paid'`, []], [`insert into horsegpt.cash_splits (owner_id, total_cents) values ($1, 5)`, [a.id]]]) { await as(a); await refused(sql, p, /permission denied/); }
  await as(null, "anon"); for (const f of ["cash_open()", "cash_waiting()", "cash_history(null, null, 5)", "cash_person('x')", "admin_cash()"]) await refused(`select * from horsegpt.${f}`, [], /permission denied/);
  await as(a); await refused(`select horsegpt.admin_cash()`, [], /Staff only/);
  // Only a payment cash_send accepted is paid or shown.
  await asOwner(); const old = (await one(`insert into horsegpt.cash_transfers (from_owner_id, to_owner_id, kind, amount_cents, idempotency_key, status) values ($1, $2, 'send', 100, 'abcdefgh', 'pending') returning id`, [a.id, b.id])).id;
  await as(a);
  same((await one(`select count(*)::int n from horsegpt.cash_history(null, null, 5)`)).n, 0, "a payment nobody accepted is in the history");
  await asOwner(); await refused(`select horsegpt.cash_send_finish($1, true, 'abc', null)`, [old], /HG_NOT_FOUND/);
  await flag("app_yalls_cash_wallet", false);
  await as(a); await refused(`select horsegpt.cash_open()`, [], /HG_CASH_OFF/); await refused(ASK, [JSON.stringify([{ handle: b.h, cents: 100 }]), null, null, randomUUID()], /HG_CASH_OFF/);
});

await check("members can't read each other's requests, and staff see the stuck payments", async () => {
  const [a, b, c, boss] = [await member(), await member(), await member(), await member()];
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [boss.id]);
  await flag("cash_money_on", true); await funded(a, 1000); await funded(b, 0);
  await ask(a, [[b, 500]], { total: 900 }); await send(a, b, 200);
  await as(c); for (const t of ["cash_requests", "cash_splits", "cash_transfers"]) same((await rows(`select id from horsegpt.${t}`)).length, 0, t);
  await as(boss); const j = (await one(`select horsegpt.admin_cash() j`)).j;
  same([j.set_up, j.open_requests, j.open_cents, j.uneven_books, j.stuck.length, j.stuck[0].cents], [2, 1, 500, 0, 1, 200], "staff view");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
