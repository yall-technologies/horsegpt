// Money app, part 4: a closed month holds however an invoice is changed, a barn keeps its books when the person who typed them goes, and that person stops seeing them.
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, member, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";

const save = async (fn, o, id = null) => (await one(`select horsegpt.${fn}($1, $2) id`, [id, JSON.stringify(o)])).id;
const LINES = [{ description: "Board", unit_cents: 10000, source_kind: "board" }, { description: "Vet call", unit_cents: 10000, source_kind: "care" }];
const CLOSED = /HG_BOOKS_CLOSED/;
const sent = async (w, o = {}) => {
  const id = await save("invoice_save", { barn_id: w.barn, client_user_id: w.C.id, lines: LINES, ...o });
  await db.query(`select horsegpt.invoice_send($1)`, [id]);
  return id;
};
const manage = async (w) => { // the barn's manager gets money access
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.barn_member_update((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2), p_can_see_money => true)`, [w.barn, w.M.id]);
};
const notices = async (user, kind) => { await asOwner(); return cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = $2`, [user, kind]); };

// ---------- A closed month ----------
const november = (w) => rows(`select * from horsegpt.money_totals($1, $2, '2026-11-01', '2026-11-30') t order by t::text`, [w.O.id, w.barn]);
const closedNovember = async () => { // one invoice part paid in November, one still open, and November closed
  const w = await world();
  await as("authenticated", w.O.id);
  const [part, open] = [await sent(w, { due_on: "2026-11-15" }), await sent(w, { due_on: "2026-11-15" })];
  await db.query(`select horsegpt.invoice_pay_add($1, 5000, '2026-11-10', 'check')`, [part]);
  await db.query(`select horsegpt.money_close($1, '2026-11-30')`, [w.barn]);
  return { w, part, open, before: await november(w) };
};

await check("nothing can put a payment into a closed month, or take one out", async () => {
  const { w, part, open, before } = await closedNovember();
  ok(before.length > 0, "November has money in it");
  await mustFail(`select horsegpt.invoice_pay_add($1, 100, '2026-11-20')`, [open], CLOSED);
  await mustFail(`select horsegpt.invoice_mark_paid($1, '2026-11-20')`, [open], CLOSED);
  await mustFail(`update horsegpt.client_invoices set status = 'paid', paid_on = '2026-11-20' where id = $1`, [open], CLOSED);
  await mustFail(`select horsegpt.invoice_pay_drop((select id from horsegpt.invoice_payments where invoice_id = $1))`, [part], CLOSED);
  eq(await november(w), before, "November reads the same");
  await db.query(`select horsegpt.invoice_mark_paid($1, '2026-12-05')`, [open]);
  eq(await cnt(`select count(*) n from horsegpt.invoice_payments where invoice_id = $1 and paid_on = '2026-12-05'`, [open]), 1, "an open month takes it");
  eq(await november(w), before, "and November still reads the same");
});

await check("a fee or a line change can't move money around inside a closed month, and open again it can", async () => {
  const { w, part, open, before } = await closedNovember();
  await mustFail(`select horsegpt.invoice_late_fee($1, 2500)`, [part], CLOSED);
  await mustFail(`insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'Extra', 100)`, [part], CLOSED);
  await mustFail(`update horsegpt.invoice_lines set unit_cents = 1 where invoice_id = $1`, [part], CLOSED);
  await mustFail(`update horsegpt.invoice_lines set source_kind = 'other' where invoice_id = $1`, [part], CLOSED);
  await mustFail(`delete from horsegpt.invoice_lines where invoice_id = $1`, [part], CLOSED);
  eq((await db.query(`delete from horsegpt.client_invoices where id = $1`, [part])).rowCount, 0, "a sent invoice can't be deleted");
  eq(await november(w), before, "November reads the same");
  eq((await db.query(`update horsegpt.invoice_lines set description = 'Board, stall 4' where invoice_id = $1 and source_kind = 'board'`, [part])).rowCount, 1, "words can still be fixed");
  await db.query(`select horsegpt.invoice_late_fee($1, 2500)`, [open]);
  await db.query(`select horsegpt.money_close($1, null)`, [w.barn]);
  await db.query(`select horsegpt.invoice_late_fee($1, 2500)`, [part]);
});

// ---------- The person who typed it goes ----------
const typed = async (w) => { // everything a manager can type into a barn's books, and one thing of their own
  await manage(w);
  await as("authenticated", w.M.id);
  const id = {};
  id.client = (await one(`insert into horsegpt.money_clients (barn_id, name) values ($1, 'Pat Outside') returning id`, [w.barn])).id;
  id.cost = (await one(`insert into horsegpt.expenses (barn_id, kind, amount_cents) values ($1, 'feed', 700) returning id`, [w.barn])).id;
  id.own = (await one(`insert into horsegpt.expenses (kind, amount_cents) values ('feed', 300) returning id`)).id;
  id.income = (await one(`insert into horsegpt.barnledger_entries (owner_id, barn_uuid, category_key, amount_cents, occurred_on) values ($1, $2, 'lesson', 4000, current_date) returning id`, [w.M.id, w.barn])).id;
  id.bill = await save("money_bill_save", { payee: "Hill Feed", amount_cents: 900, due_on: "2030-01-31", barn_id: w.barn });
  id.policy = await save("money_policy_save", { kind: "liability", company: "Hill Mutual", policy_no: "A1", ends_on: "2030-01-01", barn_id: w.barn });
  id.crew = (await one(`insert into horsegpt.money_crew (barn_id, name, pay_by, rate_cents) values ($1, 'Sam', 'day', 9000) returning id`, [w.barn])).id;
  await db.query(`insert into horsegpt.money_work (crew_id, qty, rate_cents) values ($1, 2, 9000)`, [id.crew]);
  id.run = (await one(`select horsegpt.money_crew_pay($1, current_date) r`, [id.crew])).r.run_id;
  id.mInvoice = await sent(w);
  await db.query(`select horsegpt.invoice_pay_add($1, 5000)`, [id.mInvoice]);
  await as("authenticated", w.O.id);
  id.oInvoice = await sent(w, { client_user_id: null, client_id: id.client }); // the owner's invoice to the manager's client
  return id;
};
const BARN_ROWS = [["money_clients", "client", "created_by"], ["expenses", "cost", "created_by"], ["barnledger_entries", "income", "owner_id"], ["money_bills", "bill", "created_by"],
  ["stablecover_policies", "policy", "owner_id"], ["money_crew", "crew", "created_by"], ["crewpay_runs", "run", "owner_id"], ["client_invoices", "mInvoice", "created_by"], ["client_invoices", "oInvoice", "created_by"]];

await check("a manager's account is deleted: the barn keeps every row they typed, under its owner, and their own go", async () => {
  const w = await world();
  const id = await typed(w);
  await asOwner();
  const X = await member();
  // The nightly job deletes accounts together in one step, so one bad account would stop the rest.
  eq((await db.query(`delete from auth.users where id = any($1::uuid[])`, [[w.M.id, X.id]])).rowCount, 2, "both accounts went");
  await db.query(`set constraints all immediate`);
  for (const [t, key, who] of BARN_ROWS) eq((await rows(`select ${who} who from horsegpt.${t} where id = $1`, [id[key]])).map((r) => r.who), [w.O.id], `${t} ${key} is the owner's now`);
  eq(await cnt(`select count(*) n from horsegpt.expenses where id = $1`, [id.own]), 0, "their own cost went");
  eq(await cnt(`select count(*) n from horsegpt.invoice_payments where invoice_id = $1 and amount_cents = 5000`, [id.mInvoice]), 1, "the payment stays");
  eq(await cnt(`select count(*) n from horsegpt.money_work where crew_id = $1`, [id.crew]), 1, "the work stays");
  await as("authenticated", w.O.id);
  for (const [t, key] of BARN_ROWS) eq(await cnt(`select count(*) n from horsegpt.${t} where id = $1`, [id[key]]), 1, `the owner reads ${t} ${key}`);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where source_id = any($1::uuid[]) and status = 'open'`, [[id.bill, id.policy]]), 2, "both dates are still on the calendar");
});

await check("the owner and the manager deleted in one step: the barn goes, and nothing stops it", async () => {
  for (const flip of [false, true]) {
    const w = await world();
    const id = await typed(w);
    await asOwner();
    // An older fault outside Money stops any barn owner's account from being deleted while a member they invited is on the team. Step around it here.
    await db.query(`update horsegpt.barn_members set invited_by = null where barn_id = $1`, [w.barn]);
    const [first, second] = flip ? [w.O.id, w.M.id] : [w.M.id, w.O.id];
    // One statement, in a known order, as the nightly job does it.
    eq((await db.query(`delete from auth.users u using (select unnest($1::uuid[]) id offset 0) g where u.id = g.id`, [[first, second]])).rowCount, 2, "both accounts went");
    await db.query(`set constraints all immediate`);
    eq(await cnt(`select count(*) n from horsegpt.profiles where id = $1 and owner_id is not null`, [w.barn]), 0, "no barn is left with an owner");
    eq(await cnt(`select count(*) n from horsegpt.expenses where id = $1`, [id.own]), 0, "their own cost went");
    await db.query(`set constraints all deferred`);
  }
});

await check("a manager removed from the barn reads none of its money, on any screen, also what they typed", async () => {
  const w = await world();
  const id = await typed(w);
  const dates = `select count(*) n from horsegpt.calendar_events where source_id = any($1::uuid[])`;
  await as("authenticated", w.M.id);
  for (const [t, key] of BARN_ROWS) eq(await cnt(`select count(*) n from horsegpt.${t} where id = $1`, [id[key]]), 1, `while there they read ${t} ${key}`);
  eq(await cnt(dates, [[id.bill, id.policy]]), 2, "and the dates");
  await as("authenticated", w.S.id);
  eq(await cnt(dates, [[id.bill, id.policy]]), 0, "staff without money access don't see the dates");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.barn_member_remove((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2))`, [w.barn, w.M.id]);
  await db.query(`select horsegpt.money_policy_save($1, $2)`, [id.policy, JSON.stringify({ kind: "liability", company: "New Insurer", policy_no: "B2", ends_on: "2030-02-01", barn_id: w.barn })]);
  await db.query(`select horsegpt.money_bill_save($1, $2)`, [id.bill, JSON.stringify({ payee: "New Feed", amount_cents: 950, due_on: "2030-02-28", barn_id: w.barn })]);
  await as("authenticated", w.M.id);
  for (const [t, key] of BARN_ROWS) eq(await cnt(`select count(*) n from horsegpt.${t} where id = $1`, [id[key]]), 0, `gone from them: ${t} ${key}`);
  eq(await cnt(dates, [[id.bill, id.policy]]), 0, "the dates too");
  eq(await rows(`select * from horsegpt.lane4_barn_pnl($1, '2000-01-01', '2100-01-01')`, [w.M.id]), [], "nothing in the older barn report");
  eq(await rows(`select * from horsegpt.lane4_tax_package($1, extract(year from current_date)::int)`, [w.M.id]), [], "nor in the older tax one");
  eq(await cnt(`select count(*) n from horsegpt.expenses where id = $1`, [id.own]), 1, "their own books are untouched");
  await as("authenticated", w.O.id);
  eq(await cnt(dates, [[id.bill, id.policy]]), 2, "the owner sees the dates");
  await asOwner();
  eq(await rows(`select distinct r.user_id u from horsegpt.event_reminders r join horsegpt.calendar_events e on e.id = r.event_id where e.source_id = any($1::uuid[])`, [[id.bill, id.policy]]), [{ u: w.O.id }], "and is the one reminded");
});

// ---------- Smaller ones ----------
await check("asking a co-owner again sends no second notice until the amount changes", async () => {
  const w = await world();
  await asOwner();
  await db.query(`update horsegpt.animal_ties set status = 'ended' where animal_id = $1 and role in ('owner', 'co_owner')`, [w.dash]);
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, status, share_pct) values ($1, $2, 'owner', 'active', 50), ($1, $3, 'co_owner', 'active', 50)`, [w.dash, w.O.id, w.C.id]);
  await as("authenticated", w.O.id);
  const e = (await one(`insert into horsegpt.expenses (kind, amount_cents, animal_id) values ('vet', 10000, $1) returning id`, [w.dash])).id;
  for (let i = 0; i < 5; i++) await db.query(`select horsegpt.money_share_out($1)`, [e]);
  eq(await notices(w.C.id, "money_share"), 1, "asked five times, told once");
  await as("authenticated", w.O.id);
  await db.query(`update horsegpt.expenses set amount_cents = 12000 where id = $1`, [e]);
  await db.query(`select horsegpt.money_share_out($1)`, [e]);
  eq(await notices(w.C.id, "money_share"), 2, "a new amount is told");
});

await check("the note on a payment is the barn's: the client can't read it", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const inv = await sent(w);
  await db.query(`select horsegpt.invoice_pay_add($1, 5000, current_date, 'check', 'slow payer')`, [inv]);
  eq((await rows(`select note from horsegpt.invoice_pay_notes($1)`, [inv])).map((r) => r.note), ["slow payer"], "the barn reads it");
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.invoice_payments where invoice_id = $1`, [inv]), 1, "the client sees the payment");
  await mustFail(`select note from horsegpt.invoice_payments where invoice_id = $1`, [inv], /permission denied/);
  eq(await rows(`select * from horsegpt.invoice_pay_notes($1)`, [inv]), [], "but not the note");
});

await check("a card payment is always written down once, and the barn hears when it isn't what was owed", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const [whole, less, crossed] = [await sent(w), await sent(w), await sent(w)];
  const card = async (inv, cents, ref) => { await as("service_role"); return (await one(`select horsegpt.invoice_card_paid($1, $2, '2026-11-20', $3) r`, [inv, cents, ref])).r; };
  const state = async (inv) => { await asOwner(); return one(`select status, (select coalesce(sum(amount_cents), 0)::int from horsegpt.invoice_payments p where p.invoice_id = i.id) paid from horsegpt.client_invoices i where id = $1`, [inv]); };
  await mustFail(`select horsegpt.invoice_card_paid($1, 20000, current_date, 'cs_0')`, [whole], /permission denied/);
  eq(await card(whole, 20000, "cs_off"), "off", "card payment starts off");
  eq(await state(whole), { status: "sent", paid: 0 }, "nothing written while the switch is off");
  await asOwner();
  await db.query("update horsegpt.feature_flags set enabled = true where key = 'money_card_pay'");
  eq([await card(whole, 20000, "cs_1"), await card(whole, 20000, "cs_1")], ["paid", "duplicate"], "the same checkout counts once");
  eq(await state(whole), { status: "paid", paid: 20000 }, "paid once");
  eq(await notices(w.O.id, "invoice_card_differs"), 0, "nothing odd to tell");
  eq(await card(less, 5000, "cs_2"), "part", "less than owed");
  eq(await state(less), { status: "sent", paid: 5000 }, "still open");
  // A part comes in by check while the client is on the card page.
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.invoice_pay_add($1, 5000)`, [crossed]);
  await db.query(`select horsegpt.money_close($1, '2026-11-30')`, [w.barn]);
  eq(await card(crossed, 20000, "cs_3"), "over", "more than owed, and written down on a closed day too");
  eq(await state(crossed), { status: "paid", paid: 25000 }, "all of it is in the books");
  eq([await notices(w.O.id, "invoice_card_differs"), await notices(w.C.id, "invoice_card_differs")], [2, 1], "the barn hears about both, the client about the one that took too much");
});

await check("a category of somebody else's books is refused everywhere, so its name never shows", async () => {
  const w = await world();
  const cat = async (o) => (await one(`insert into horsegpt.barnledger_categories (category_key, label, kind, owner_id, barn_id) values ($4, $1, 'expense', $2, $3) returning id, category_key k`, [...o, `m_${randomUUID()}`]));
  await as("authenticated", w.O.id);
  const [theirs, barns] = [await cat(["Secret plan", w.O.id, null]), await cat(["Barn only", w.O.id, w.barn])];
  await as("authenticated", w.X.id);
  const no = /HG_NOT_FOUND|row-level security/;
  for (const c of [theirs, barns]) {
    await mustFail(`insert into horsegpt.expenses (kind, amount_cents, category_id) values ('feed', 5, $1)`, [c.id], no);
    await mustFail(`insert into horsegpt.barnledger_entries (owner_id, category_key, amount_cents, occurred_on) values ($1, $2, 5, current_date)`, [w.X.id, c.k], no);
    await mustFail(`insert into horsegpt.money_budgets (category_id, amount_cents) values ($1, 5)`, [c.id], no);
    await mustFail(`select horsegpt.money_bill_save(null, $1)`, [JSON.stringify({ payee: "x", amount_cents: 5, due_on: "2030-01-01", category_id: c.id })], no);
  }
  const e = (await one(`insert into horsegpt.expenses (kind, amount_cents) values ('feed', 5) returning id`)).id;
  await mustFail(`update horsegpt.expenses set category_id = $1 where id = $2`, [theirs.id, e], no);
  await as("authenticated", w.O.id);
  await mustFail(`insert into horsegpt.expenses (barn_id, kind, amount_cents, category_id) values ($1, 'feed', 5, $2)`, [w.barn, theirs.id], no);
  await db.query(`insert into horsegpt.expenses (barn_id, kind, amount_cents, category_id) values ($1, 'feed', 5, $2)`, [w.barn, barns.id]);
});

await finish();
