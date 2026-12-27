// Money app, part 2: bills and their next one, invoices with part payments and outside clients, co-owners' parts, crew pay and insurance.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, member, one, rows, world } from "./harness/barn_care-helpers.mjs";

const save = async (fn, o, id = null) => (await one(`select horsegpt.${fn}($1, $2) id`, [id, JSON.stringify(o)])).id;
const bill = (o) => save("money_bill_save", { payee: "Hill Insurance", amount_cents: 10001, due_on: "2027-01-31", repeats: "monthly", ...o });
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };

await check("paying a repeating bill writes the split expense, the calendar and one next bill; undo puts it back", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const b = await bill({ horses: [w.dash, w.rio], barn_id: w.barn });
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where source_id = $1 and status = 'open'`, [b]), 1, "on the calendar");
  const done = (await one(`select horsegpt.money_bill_done($1, true, current_date) r`, [b])).r;
  eq(done.next_due, "2027-02-28", "the short month uses its last day");
  eq((await rows(`select amount_cents::int c from horsegpt.expense_splits where expense_id = $1 order by 1 desc`, [done.expense_id])).map((r) => r.c), [5001, 5000], "split to the cent");
  const again = (await one(`select horsegpt.money_bill_done($1, true, current_date) r`, [b])).r;
  eq([again.already, again.expense_id], [true, done.expense_id], "pressing twice pays once");
  eq((await one(`select horsegpt.money_bill_done($1, false) r`, [done.next_id])).r.next_due, "2027-03-31", "and goes back to the 31st");
  await mustFail(`select horsegpt.money_bill_reopen($1)`, [b], /HG_LATER_DONE/);
  await db.query(`select horsegpt.money_bill_reopen($1)`, [done.next_id]);
  await db.query(`select horsegpt.money_bill_reopen($1)`, [b]);
  eq(await cnt(`select count(*) n from horsegpt.expenses`), 0, "the expense went");
  eq(await rows(`select status, due_on::text d from horsegpt.money_bills`), [{ status: "open", d: "2027-01-31" }], "one open bill left");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.money_bills`), 0, "strangers see none");
  await mustFail(`select horsegpt.money_bill_done($1, true)`, [b], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.money_bill_drop($1)`, [b], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.money_bill_save(null, $1)`, [JSON.stringify({ payee: "x", amount_cents: 5, due_on: "2027-01-01", horses: [w.dash] })], /HG_NOT_FOUND/);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where source_table = 'money_bills'`), 0, "nor the calendar item");
});

await check("part payments close an invoice only when it is whole, and can be taken back", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const inv = await save("invoice_save", { barn_id: w.barn, client_user_id: w.C.id, lines: [{ description: "Board", unit_cents: 50000, source_kind: "board" }] });
  await mustFail(`select horsegpt.invoice_pay_add($1, 100)`, [inv], /HG_NOT_OPEN/);
  await db.query(`select horsegpt.invoice_send($1)`, [inv]);
  await mustFail(`select horsegpt.invoice_save($1, $2)`, [inv, JSON.stringify({ client_user_id: w.C.id, lines: [{ description: "x", unit_cents: 1 }] })], /HG_NOT_DRAFT/);
  eq(Number((await one(`select horsegpt.invoice_pay_add($1, 20000, current_date, 'check', 'No. 12') n`, [inv])).n), 30000, "what is left");
  await mustFail(`select horsegpt.invoice_pay_add($1, 30001)`, [inv], /HG_TOO_MUCH/);
  await db.query(`select horsegpt.invoice_mark_paid($1)`, [inv]);
  eq((await rows(`select amount_cents::int c from horsegpt.invoice_payments where invoice_id = $1 order by 1`, [inv])).map((r) => r.c), [20000, 30000], "marking paid writes only the rest");
  const p = (await one(`select id from horsegpt.invoice_payments where amount_cents = 30000`)).id;
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.invoice_payments`), 2, "the client sees what they paid");
  await mustFail(`select horsegpt.invoice_pay_drop($1)`, [p], /HG_NOT_ALLOWED/);
  await mustFail(`insert into horsegpt.invoice_payments (invoice_id, amount_cents) values ($1, 1)`, [inv], /permission denied/);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.invoice_pay_drop($1)`, [p]);
  eq((await one(`select status from horsegpt.client_invoices where id = $1`, [inv])).status, "sent", "open again");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.invoice_payments`), 0, "strangers see none");
});

await check("a client without an account can be billed, and the nightly job doesn't trip on them", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const c = (await one(`insert into horsegpt.money_clients (barn_id, name, phone) values ($1, 'Pat Outside', '555') returning id`, [w.barn])).id;
  const lines = [{ description: "Training", unit_cents: 90000 }];
  const inv = await save("invoice_save", { barn_id: w.barn, client_id: c, lines, due_on: "2020-01-01" });
  await mustFail(`select horsegpt.invoice_save(null, $1)`, [JSON.stringify({ barn_id: w.barn, lines })], /one_client/);
  await db.query(`select horsegpt.invoice_send($1)`, [inv]);
  const est = await save("invoice_save", { barn_id: w.barn, client_user_id: w.C.id, kind: "estimate", lines, due_on: "2020-01-01" });
  await db.query(`select horsegpt.invoice_send($1)`, [est]);
  await mustFail(`select horsegpt.invoice_mark_paid($1)`, [est], /HG_ESTIMATE/);
  await asOwner();
  await db.query(`select horsegpt.care_tick()`);
  eq((await rows(`select status from horsegpt.client_invoices order by kind desc`)).map((r) => r.status), ["overdue", "sent"], "late invoice, waiting estimate");
  eq(await cnt(`select count(*) n from horsegpt.care_notifications where ref_id = $1 and user_id = $2`, [inv, w.O.id]), 1, "the barn is told");
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.invoice_remind($1)`, [inv], /HG_NO_ACCOUNT/);
  await db.query(`select horsegpt.invoice_late_fee($1, 2500)`, [inv]);
  await mustFail(`select horsegpt.invoice_late_fee($1, 2500)`, [inv], /HG_ALREADY/);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.money_clients`), 0, "clients can't read the barn's list");
  await db.query(`select horsegpt.estimate_answer($1, true)`, [est]);
  await mustFail(`select horsegpt.estimate_answer($1, false)`, [est], /HG_NOT_OPEN/);
  await as("authenticated", w.O.id);
  const copy = (await one(`select horsegpt.invoice_copy($1) id`, [est])).id;
  eq(await one(`select kind, status from horsegpt.client_invoices where id = $1`, [copy]), { kind: "invoice", status: "draft" }, "the estimate became an invoice");
});

await check("a private invoice link is off to start, opens one invoice and only through our server", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const inv = await save("invoice_save", { barn_id: w.barn, client_user_id: w.C.id, lines: [{ description: "Board", unit_cents: 100 }] });
  await db.query(`select horsegpt.invoice_send($1)`, [inv]);
  await mustFail(`select horsegpt.invoice_link_make($1)`, [inv], /HG_OFF/);
  await flag("money_invoice_links", true);
  await as("authenticated", w.O.id);
  const code = (await one(`select horsegpt.invoice_link_make($1) c`, [inv])).c;
  await mustFail(`select horsegpt.invoice_by_link($1, 'v')`, [code], /permission denied/);
  await mustFail(`select code_hash from horsegpt.invoice_links`, [], /permission denied/);
  await as("service_role");
  eq(Number((await one(`select horsegpt.invoice_by_link($1, 'v') r`, [code])).r.balance_cents), 100, "opens");
  eq((await one(`select horsegpt.invoice_by_link('nope', 'v') r`)).r, null, "a wrong code opens nothing");
});

await check("a bill on a shared horse splits by shares to the cent, and each side can only do its part", async () => {
  const w = await world();
  await asOwner();
  await db.query(`update horsegpt.animal_ties set status = 'ended' where animal_id = $1 and role in ('owner', 'co_owner')`, [w.dash]);
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, party_name, role, status, share_pct, created_at) values ($1, $2, null, 'owner', 'active', 33.33, now() - interval '3 days'), ($1, $3, null, 'co_owner', 'active', 33.33, now() - interval '2 days'), ($1, null, 'Aunt Jo', 'co_owner', 'active', 33.34, now())`, [w.dash, w.O.id, w.C.id]);
  await as("authenticated", w.O.id);
  const e = (await one(`insert into horsegpt.expenses (kind, amount_cents, animal_id, vendor, notes) values ('vet', 10001, $1, 'Clinic', 'private words') returning id`, [w.dash])).id;
  eq((await one(`select horsegpt.money_share_out($1) n`, [e])).n, 2, "two others");
  const mine = Number((await one(`select sum(amount_cents) n from horsegpt.money_shares`)).n);
  eq(mine + 3333, 10001, "their parts and mine make the bill");
  await as("authenticated", w.C.id);
  const l = await rows(`select * from horsegpt.money_shares_list()`);
  eq([l.length, l[0].mine, l[0].vendor, "notes" in l[0]], [1, false, "Clinic", false], "the co-owner sees one part and no notes");
  eq(await cnt(`select count(*) n from horsegpt.expenses`), 0, "and not the expense itself");
  await mustFail(`select horsegpt.money_share_mark($1, 'settled')`, [l[0].id], /HG_NOT_YOURS/);
  await mustFail(`select horsegpt.money_share_out($1)`, [e], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.money_share_mark($1, 'said_paid')`, [l[0].id]);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.money_share_mark($1, 'waived')`, [l[0].id], /HG_NOT_FOUND/);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.money_share_out($1)`, [e], /HG_PARTLY_PAID/);
  await db.query(`select horsegpt.money_share_mark($1, 'settled')`, [l[0].id]);
});

await check("crew pay covers open work once, writes the expense, and can be undone", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const c = (await one(`insert into horsegpt.money_crew (barn_id, user_id, name, rate_cents) values ($1, $2, 'Sam', 1550) returning id`, [w.barn, w.S.id])).id;
  await mustFail(`insert into horsegpt.money_crew (barn_id, user_id, name) values ($1, $2, 'Not on the team')`, [w.barn, w.X.id], /row-level security/);
  await db.query(`insert into horsegpt.money_work (crew_id, qty, rate_cents) values ($1, 7.5, 1550)`, [c]);
  await asOwner();
  await db.query(`insert into horsegpt.time_entries (barn_id, user_id, clock_in, clock_out) values ($1, $2, now() - interval '3 hours', now() - interval '1 hour')`, [w.barn, w.S.id]);
  await as("authenticated", w.O.id);
  eq((await one(`select horsegpt.money_crew_clock($1) n`, [c])).n, 1, "clocked hours come in");
  eq((await one(`select horsegpt.money_crew_clock($1) n`, [c])).n, 0, "once");
  const r = (await one(`select horsegpt.money_crew_pay($1, current_date) r`, [c])).r;
  eq(r.amount_cents, 11625 + 3100, "7.5 and 2 hours");
  await mustFail(`select horsegpt.money_crew_pay($1, current_date)`, [c], /HG_NOTHING/);
  eq((await one(`select kind, barn_id from horsegpt.expenses where id = $1`, [r.expense_id])), { kind: "staff", barn_id: w.barn }, "in the barn's books");
  await mustFail(`insert into horsegpt.crewpay_runs (owner_id, worker_id, amount_cents) values ($1, $2, 1)`, [w.O.id, c], /permission denied/);
  await as("authenticated", w.S.id);
  eq(await cnt(`select count(*) n from horsegpt.money_crew`), 0, "crew without money access can't read pay");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.money_crew_unpay($1)`, [r.run_id]);
  eq([await cnt(`select count(*) n from horsegpt.expenses`), await cnt(`select count(*) n from horsegpt.money_work where run_id is null`)], [0, 2], "undone");
});

await check("insurance, claims, budgets, goals and what you own stay with their books", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await save("money_policy_save", { kind: "mortality", company: "Hill", animal_id: w.dash, ends_on: "2030-01-01", premium_cents: 90000, barn_id: w.barn });
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where source_id = $1`, [p]), 1, "the end date is on the calendar");
  await mustFail(`select horsegpt.money_policy_save(null, $1)`, [JSON.stringify({ starts_on: "2030-01-02", ends_on: "2030-01-01" })], /HG_BAD_DATES/);
  await db.query(`insert into horsegpt.money_claims (policy_id, happened_on, what) values ($1, current_date, 'Colic')`, [p]);
  await db.query(`insert into horsegpt.money_budgets (barn_id, amount_cents) values ($1, 100)`, [w.barn]);
  await mustFail(`insert into horsegpt.money_budgets (barn_id, amount_cents) values ($1, 200)`, [w.barn], /money_budgets_once/);
  const g = (await one(`insert into horsegpt.money_goals (name, target_cents) values ('Trailer', 100) returning id`)).id;
  await db.query(`insert into horsegpt.money_goal_adds (goal_id, amount_cents) values ($1, 40)`, [g]);
  await db.query(`insert into horsegpt.money_assets (side, kind, name, value_cents) values ('own', 'land', 'Home place', 100), ('owe', 'loan', 'Truck', 50)`);
  await mustFail(`insert into horsegpt.money_assets (side, kind, name, value_cents) values ('own', 'loan', 'x', 1)`, [], /check constraint/);
  const T = ["stablecover_policies", "money_claims", "money_budgets", "money_goals", "money_goal_adds", "money_assets"];
  await asOwner();
  const X = await member();
  for (const who of [w.S, w.X, X]) {
    await as("authenticated", who.id);
    for (const t of T) eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `${t} hidden`);
    await mustFail(`insert into horsegpt.money_goal_adds (goal_id, amount_cents) values ($1, 1)`, [g], /row-level security/);
    await mustFail(`insert into horsegpt.money_claims (policy_id, happened_on, what) values ($1, current_date, 'x')`, [p], /row-level security/);
    await mustFail(`select horsegpt.money_policy_drop($1)`, [p], /HG_NOT_FOUND/);
  }
});

await check("the lists members saved before are copied in once", async () => {
  await asOwner();
  const m = await member();
  eq(await cnt(`select count(*) n from horsegpt.money_bills where created_by = $1`, [m.id]), 0, "a new member starts empty");
  await as("authenticated", m.id);
  const a = await bill({ old_key: "old1" });
  eq(await bill({ old_key: "old1" }), a, "the same old bill comes in once");
});

await finish();
