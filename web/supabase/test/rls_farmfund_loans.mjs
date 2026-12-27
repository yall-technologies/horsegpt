// FarmFund, loans: every payment worked out from what is owed, the interest in Money when one is paid, and who may touch it.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, rows, world } from "./harness/barn_care-helpers.mjs";

const loan = async (o, id = null) => (await one(`select horsegpt.fund_loan_save($1, $2) id`, [id, JSON.stringify({ owed_was: id && (await owed(id)), name: "Tractor loan", lender: "Sample Farm Credit", owed_cents: 1200000, rate_pct: 6, every: "month", payments: 12, next_on: await day(10), ...o })])).id;
const day = async (n) => (await one(`select (current_date + $1::int)::text d`, [n])).d;
const plan = (id) => rows(`select n, interest_cents::int i, principal_cents::int p, left_cents::int l, paid_on is not null paid from horsegpt.fund_loan_payments where loan_id = $1 order by n`, [id]);
const pay = (id, n, on = null) => db.query(`select horsegpt.fund_loan_pay((select id from horsegpt.fund_loan_payments where loan_id = $1 and n = $2), coalesce($3::date, current_date), 'check')`, [id, n, on]);
const unpay = (id, n) => db.query(`select horsegpt.fund_loan_unpay((select id from horsegpt.fund_loan_payments where loan_id = $1 and n = $2))`, [id, n]);
const owed = async (id) => Number((await one(`select owed_cents o from horsegpt.fund_loans where id = $1`, [id])).o);

await check("the payments add up to what is owed, and the last one ends at nothing", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = await loan({}), p = await plan(id);
  eq([p.length, p[0], p[11].l], [12, { n: 1, i: 6000, p: 97280, l: 1102720, paid: false }, 0], "12,000 at 6% over 12 months");
  eq(p.reduce((s, x) => s + x.p, 0), 1200000, "principal adds up");
  const flat = await plan(await loan({ rate_pct: 0, payments: 3, owed_cents: 1000 }));
  eq(flat.map((x) => [x.i, x.p]), [[0, 334], [0, 334], [0, 332]], "no interest");
  const early = await plan(await loan({ rate_pct: 0, payments: 12, owed_cents: 1000, payment_cents: 500 }));
  eq(early.length, 2, "a bigger payment ends it sooner");
  const year = await rows(`select (due_on - lag(due_on) over (order by n)) gap from horsegpt.fund_loan_payments where loan_id = $1 order by n`, [await loan({ every: "year", payments: 3 })]);
  eq(year.slice(1).every((x) => x.gap >= 365), true, "once a year");
  await mustFail(`select horsegpt.fund_loan_save(null, $1)`, [JSON.stringify({ name: "x", owed_cents: 1200000, rate_pct: 12, payments: 12, payment_cents: 100, next_on: await day(1) })], /HG_SMALL_PAYMENT/);
  await mustFail(`select horsegpt.fund_loan_save(null, $1)`, [JSON.stringify({ name: "x", owed_cents: 0, payments: 12, next_on: await day(1) })], /HG_BAD_AMOUNT/);
  await mustFail(`select horsegpt.fund_loan_save(null, $1)`, [JSON.stringify({ name: "x", owed_cents: 5, payments: 9999, next_on: await day(1) })], /HG_BAD_COUNT/);
  await mustFail(`select horsegpt.fund_loan_save(null, $1)`, [JSON.stringify({ name: "x", owed_cents: 5, payments: 2, next_on: "0207-01-01" })], /HG_BAD_DATES/);
});

await check("paying writes only the interest in Money, lowers the debt, and can be taken back", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = await loan({ asset: "new" });
  const debt = async () => Number((await one(`select a.value_cents v from horsegpt.money_assets a join horsegpt.fund_loans l on l.asset_id = a.id where l.id = $1`, [id])).v);
  eq(await debt(), 1200000, "a debt in Money");
  await mustFail(`select horsegpt.fund_loan_pay((select id from horsegpt.fund_loan_payments where loan_id = $1 and n = 2))`, [id], /HG_EARLIER_FIRST/);
  await mustFail(`select horsegpt.fund_loan_pay((select id from horsegpt.fund_loan_payments where loan_id = $1 and n = 1), current_date + 9)`, [id], /HG_BAD_DATES/);
  await pay(id, 1); await pay(id, 1);
  eq(await rows(`select e.amount_cents::int c, k.category_key k, e.paid_how from horsegpt.expenses e left join horsegpt.barnledger_categories k on k.id = e.category_id where e.source_table = 'fund_loan_payments'`), [{ c: 6000, k: "loan_interest", paid_how: "check" }], "one cost, the interest");
  eq([await owed(id), await debt()], [1102720, 1102720], "less owed");
  eq(await rows(`select title, (starts_at at time zone 'UTC')::date = (select due_on from horsegpt.fund_loan_payments where loan_id = $1 and n = 2) nxt from horsegpt.calendar_events where source_table = 'fund_loans' and status = 'open'`, [id]), [{ title: "Loan payment: Tractor loan", nxt: true }], "the next one is on the calendar");
  await pay(id, 2);
  await mustFail(`select horsegpt.fund_loan_unpay((select id from horsegpt.fund_loan_payments where loan_id = $1 and n = 1))`, [id], /HG_LATER_DONE/);
  await unpay(id, 2);
  eq([await owed(id), await debt(), await cnt(`select count(*) n from horsegpt.expenses where source_table = 'fund_loan_payments'`)], [1102720, 1102720, 1], "taken back");
  await loan({ name: "Tractor", owed_cents: 1102720, payments: 5, asset: undefined }, id);
  eq([(await plan(id)).map((x) => x.n), await debt()], [[1, 2, 3, 4, 5, 6], 1102720], "a change keeps what was paid and its debt");
  await loan({ owed_cents: 900000, payments: 5, asset: undefined }, id);
  await mustFail(`select horsegpt.fund_loan_unpay((select id from horsegpt.fund_loan_payments where loan_id = $1 and n = 1))`, [id], /HG_CHANGED/);
  await db.query(`select horsegpt.fund_loan_drop($1)`, [id]);
  eq([await cnt(`select count(*) n from horsegpt.fund_loan_payments`), await cnt(`select count(*) n from horsegpt.expenses where source_table = 'fund_loan_payments'`), await cnt(`select count(*) n from horsegpt.calendar_events where source_table = 'fund_loans' and status = 'open'`)], [0, 1, 0], "removed; the cost already paid stays in Money");
});

await check("a loan form opened before a payment can't put the paid amount back", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = await loan({ asset: "new" }), old = { name: "New name", owed_was: 1200000, asset: undefined };
  const all = async () => [await owed(id), await plan(id), await rows(`select name, value_cents::int v from horsegpt.money_assets`), await cnt(`select coalesce(sum(amount_cents), 0) n from horsegpt.expenses`)];
  const refused = async (o) => mustFail(`select horsegpt.fund_loan_save($1, $2)`, [id, JSON.stringify({ name: "New name", owed_cents: 1200000, rate_pct: 6, payments: 12, next_on: await day(10), ...o })], /HG_STALE/);
  await pay(id, 1);
  const paid = await all();
  eq([paid[0], paid[3]], [1102720, 6000], "paid");
  await refused({ owed_was: 1200000 });
  await refused({});
  eq(await all(), paid, "nothing moved");
  await loan({ name: "New name", owed_cents: 1102720, payments: 11, asset: undefined }, id);
  eq([await owed(id), (await plan(id)).filter((x) => x.paid).length], [1102720, 1], "a fresh form saves");
  await refused({ owed_was: 1200000, owed_cents: 900000 });
  await unpay(id, 1);
  await refused({ owed_was: 1102720, owed_cents: 1102720 });
  await loan(old, id);
  eq(await owed(id), 1200000, "taken back, so the first form is right again");
  for (let n = 1; n <= 12; n++) await pay(id, n);
  await refused({ owed_was: 1200000 });
  eq(await owed(id), 0, "a loan paid off stays paid off");
});

await check("a loan paid off keeps its payments and can still be renamed", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = await loan({ owed_cents: 1000, rate_pct: 0, payments: 1 });
  await pay(id, 1);
  eq([await owed(id), await cnt(`select count(*) n from horsegpt.expenses`), await cnt(`select count(*) n from horsegpt.calendar_events where source_table = 'fund_loans' and status = 'open'`)], [0, 0, 0], "paid off, no interest, no date left");
  await db.query(`select horsegpt.fund_loan_save($1, '{"name":"Old tractor","owed_cents":0}')`, [id]);
  eq([(await one(`select name from horsegpt.fund_loans where id = $1`, [id])).name, (await plan(id)).length], ["Old tractor", 1], "renamed");
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.fund_loan_save($1, '{"name":"Mine","owed_cents":0}')`, [id], /HG_/);
});

await check("a closed month takes no payment and gives none back", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = await loan({});
  await pay(id, 1, await day(-40));
  await db.query(`select horsegpt.money_close(null, (current_date - 35))`);
  await mustFail(`select horsegpt.fund_loan_pay((select id from horsegpt.fund_loan_payments where loan_id = $1 and n = 2), current_date - 40)`, [id], /HG_BOOKS_CLOSED/);
  await mustFail(`select horsegpt.fund_loan_unpay((select id from horsegpt.fund_loan_payments where loan_id = $1 and n = 1))`, [id], /HG_BOOKS_CLOSED/);
});

await check("a stranger reads and changes nothing, and nobody links another person's debt or application", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = await loan({ asset: "new" }), asset = (await one(`select asset_id a from horsegpt.fund_loans where id = $1`, [id])).a;
  const app = (await one(`select horsegpt.fund_application_save(null, '{"name":"Loan"}') id`)).id;
  await mustFail(`update horsegpt.fund_loans set owed_cents = 0`, [], /permission denied/);
  await mustFail(`insert into horsegpt.fund_loan_payments (loan_id, n, due_on, interest_cents, principal_cents, left_cents) values ($1, 99, current_date, 0, 0, 0)`, [id], /permission denied/);
  await mustFail(`select horsegpt.fund_loan_save(null, $1)`, [JSON.stringify({ name: "x", owed_cents: 5, payments: 2, next_on: await day(1), asset })], /HG_TAKEN/);
  for (const who of [w.X, w.S]) {
    await as("authenticated", who.id);
    eq(await cnt(`select (select count(*) from horsegpt.fund_loans) + (select count(*) from horsegpt.fund_loan_payments) n`), 0, "reads nothing");
    await mustFail(`select horsegpt.fund_loan_save($1, $2)`, [id, JSON.stringify({ name: "x", owed_cents: 5, payments: 2, next_on: await day(1) })], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_loan_drop($1)`, [id], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_loan_save(null, $1)`, [JSON.stringify({ name: "x", owed_cents: 5, payments: 2, next_on: await day(1), asset })], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_loan_save(null, $1)`, [JSON.stringify({ name: "x", owed_cents: 5, payments: 2, next_on: await day(1), application_id: app })], /HG_NOT_FOUND/);
  }
  await asOwner();
  const first = (await one(`select id from horsegpt.fund_loan_payments where loan_id = $1 and n = 1`, [id])).id;
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.fund_loan_pay($1)`, [first], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.fund_loan_unpay($1)`, [first], /HG_NOT_FOUND/);
  await as("anon");
  await mustFail(`select horsegpt.fund_loan_pay($1)`, [first], /permission denied/);
});

await check("a barn's loan stays with the barn when the person who typed it closes their account", async () => {
  const w = await world();
  await asOwner();
  await db.query(`update horsegpt.barn_members set can_see_money = true where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  await as("authenticated", w.M.id);
  const id = await loan({ barn_id: w.barn, asset: "new" });
  await pay(id, 1);
  await as("authenticated", w.O.id);
  await pay(id, 2);
  await asOwner();
  await db.query(`delete from auth.users where id = $1`, [w.M.id]);
  eq(await one(`select l.created_by, l.asset_id is not null debt, (select count(*)::int from horsegpt.fund_loan_payments x where x.loan_id = l.id and x.created_by = l.created_by) n, (select count(*)::int from horsegpt.expenses e where e.source_table = 'fund_loan_payments' and e.barn_id = $2) costs from horsegpt.fund_loans l where l.id = $1`, [id, w.barn]), { created_by: w.O.id, debt: true, n: 12, costs: 2 }, "handed to the owner");
  eq(await cnt(`select count(*) n from horsegpt.calendar_events e join horsegpt.event_reminders r on r.event_id = e.id where e.source_table = 'fund_loans' and e.status = 'open' and r.user_id = $1`, [w.O.id]), 1, "with its next date");
});

await finish();
