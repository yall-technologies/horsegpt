// Money app, part 3: two copies of a horse take their money along, closed months hold for a shared bill's parts, no picking a stranger's horse, crew pay and its cost stay together, and drafts keep their order.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, rows, world } from "./harness/barn_care-helpers.mjs";

const horse = async (name) => (await one(`insert into horsegpt.animals (name) values ($1) returning id`, [name])).id;
const cost = async (o = {}) => (await one(`insert into horsegpt.expenses (kind, amount_cents, spent_on, animal_id) values ('feed', 100, coalesce($1::date, current_date), $2) returning id`, [o.on ?? null, o.animal ?? null])).id;

await check("the parts of a bill in a closed month can't change, and open again they can", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const [a, b] = [await horse("One"), await horse("Two")];
  const e = await cost({ on: "2026-01-10" });
  await db.query(`insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents) values ($1, $2, 100)`, [e, a]);
  await db.query(`select horsegpt.money_close(null, '2026-01-31')`);
  await mustFail(`insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents) values ($1, $2, 50)`, [e, b], /HG_BOOKS_CLOSED/);
  await mustFail(`update horsegpt.expense_splits set amount_cents = 1 where expense_id = $1`, [e], /HG_BOOKS_CLOSED/);
  await mustFail(`delete from horsegpt.expense_splits where expense_id = $1`, [e], /HG_BOOKS_CLOSED/);
  await db.query(`select horsegpt.money_close(null, null)`);
  eq((await db.query(`delete from horsegpt.expenses where id = $1`, [e])).rowCount, 1, "open again, the bill and its parts go together");
  eq(await cnt(`select count(*) n from horsegpt.expense_splits where expense_id = $1`, [e]), 0, "parts gone");
});

await check("nobody can put a horse they can't see on a cost to learn its name", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const mine = await horse("Quiet One");
  await db.query(`update horsegpt.animals set visibility = 'private' where id = $1`, [mine]);
  await as("authenticated", w.X.id);
  await mustFail(`insert into horsegpt.expenses (kind, amount_cents, animal_id) values ('feed', 5, $1)`, [mine], /HG_NOT_FOUND/);
  const e = await cost();
  await mustFail(`update horsegpt.expenses set animal_id = $1 where id = $2`, [mine, e], /HG_NOT_FOUND/);
  await mustFail(`insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents) values ($1, $2, 5)`, [e, mine], /HG_NOT_FOUND/);
  eq((await rows(`select * from horsegpt.money_horse_names($1, null)`, [w.X.id])).length, 0, "no name shows");
});

await check("the cost of crew pay goes only when the pay is taken back", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const c = (await one(`insert into horsegpt.money_crew (name, pay_by, rate_cents) values ('Pat', 'day', 9000) returning id`)).id;
  await db.query(`insert into horsegpt.money_work (crew_id, qty, rate_cents) values ($1, 2, 9000)`, [c]);
  const r = (await one(`select horsegpt.money_crew_pay($1, current_date) r`, [c])).r;
  await mustFail(`delete from horsegpt.expenses where id = $1`, [r.expense_id], /HG_CREW_PAY/);
  await db.query(`select horsegpt.money_crew_unpay($1)`, [r.run_id]);
  eq(await cnt(`select count(*) n from horsegpt.expenses where id = $1`, [r.expense_id]), 0, "the cost went with it");
  eq(await cnt(`select count(*) n from horsegpt.money_work where run_id is null and crew_id = $1`, [c]), 1, "the work is unpaid again");
});

await check("a bill due on the 31st stays on the 31st after a February edit", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = { payee: "Hill Insurance", amount_cents: 100, due_on: "2027-01-31", repeats: "monthly" };
  const id = (await one(`select horsegpt.money_bill_save(null, $1) id`, [p])).id;
  const next = (await one(`select horsegpt.money_bill_done($1, true, '2026-01-01') r`, [id])).r;
  eq(next.next_due, "2027-02-28", "February's bill");
  await db.query(`select horsegpt.money_bill_save($1, $2)`, [next.next_id, { ...p, due_on: "2027-02-28", amount_cents: 200 }]);
  eq((await one(`select horsegpt.money_bill_done($1, true, '2026-01-01') r`, [next.next_id])).r.next_due, "2027-03-31", "March goes back to the 31st");
});

await check("a draft keeps its lines in order, and a link stops after too many tries", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const client = (await one(`insert into horsegpt.money_clients (barn_id, name) values ($1, 'Lee') returning id`, [w.barn])).id;
  const lines = ["c", "a", "d", "b"].map((description) => ({ description, unit_cents: 100 }));
  const id = (await one(`select horsegpt.invoice_save(null, $1) id`, [{ barn_id: w.barn, client_id: client, lines }])).id;
  const order = async (i) => (await rows(`select description d from horsegpt.invoice_lines where invoice_id = $1 order by created_at, id`, [i])).map((x) => x.d).join("");
  eq(await order(id), "cadb", "saved order");
  eq(await order((await one(`select horsegpt.invoice_copy($1) id`, [id])).id), "cadb", "copied order");
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = true where key = 'money_invoice_links'`);
  for (let i = 0; i < 30; i++) await db.query(`select horsegpt.invoice_by_link('nope', 'one visitor')`);
  await mustFail(`select horsegpt.invoice_by_link('nope', 'one visitor')`, [], /HG_RATE_LIMIT/);
  eq((await one(`select horsegpt.invoice_by_link('nope', 'another') r`)).r, null, "someone else can still try");
});

await check("two copies of a horse put together: the money on the copy goes along, also in a closed month, and comes back", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const [kept, copy] = [await horse("Dusty"), await horse("Dusty again")];
  const bill = (await one(`select horsegpt.money_bill_save(null, $1) id`, [{ payee: "Hill Vet", amount_cents: 100, due_on: "2027-01-31", horses: [copy] }])).id;
  await db.query(`insert into horsegpt.money_budgets (animal_id, amount_cents) values ($1, 500), ($2, 900)`, [kept, copy]);
  await db.query(`insert into horsegpt.money_budgets (animal_id, period, amount_cents) values ($1, 'year', 7000)`, [copy]);
  await db.query(`insert into horsegpt.money_goals (animal_id, name, target_cents) values ($1, 'New saddle', 90000)`, [copy]);
  await db.query(`insert into horsegpt.money_assets (animal_id, side, kind, name, value_cents) values ($1, 'own', 'horse', 'Dusty', 500000)`, [copy]);
  await db.query(`insert into horsegpt.barnledger_entries (owner_id, horse_uuid, category_key, amount_cents, occurred_on) values ($1, $2, 'lesson', 4000, '2026-01-12')`, [w.O.id, copy]);
  await db.query(`select horsegpt.money_policy_save(null, $1)`, [{ kind: "medical", company: "Sample Mutual", animal_id: copy }]);
  eq((await rows(`select name from horsegpt.money_horse_names($1, null) order by 1`, [w.O.id])).map((x) => x.name), ["Dusty", "Dusty again"], "a horse named only on a bill or budget still shows its name");
  const e = await cost({ on: "2026-01-10" });
  await db.query(`insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents) values ($1, $2, 100)`, [e, copy]);
  await asOwner();
  await db.query(`insert into horsegpt.money_shares (expense_id, animal_id, created_by, party_name, share_pct, amount_cents) values ($1, $2, $3, 'Lee', 50, 50)`, [e, copy, w.O.id]);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.money_close(null, '2026-01-31')`);
  const on = async (id) => { await asOwner(); const r = await one(`select (select count(*) from horsegpt.money_bill_horses where bill_id = $2 and animal_id = $1)::int bill,
    (select count(*) from horsegpt.money_budgets where animal_id = $1)::int budgets, (select count(*) from horsegpt.money_goals where animal_id = $1)::int goals,
    (select count(*) from horsegpt.money_assets where animal_id = $1)::int assets, (select count(*) from horsegpt.money_shares where animal_id = $1)::int shares,
    (select count(*) from horsegpt.expense_splits where animal_id = $1)::int splits,
    (select count(*) from horsegpt.barnledger_entries where horse_uuid = $1)::int money_in, (select count(*) from horsegpt.stablecover_policies where horse_uuid = $1)::int policies`, [id, bill]); await as("authenticated", w.O.id); return Object.values(r).join(); };
  const m = (await one(`select horsegpt.horse_merge($1, $2) r`, [kept, copy])).r;
  eq(await on(kept), "1,2,1,1,1,1,1,1", "all on the kept horse");
  eq(await on(copy), "0,1,0,0,0,0,0,0", "only the second monthly budget stays");
  eq(m.left, 1, "and it is counted as left");
  await mustFail(`update horsegpt.expense_splits set amount_cents = 1 where expense_id = $1`, [e], /HG_BOOKS_CLOSED/);
  await db.query(`select horsegpt.horse_unmerge($1)`, [m.id]);
  eq(await on(copy), "1,2,1,1,1,1,1,1", "all back on the copy");
  eq(await on(kept), "0,1,0,0,0,0,0,0", "the kept horse has its own budget only");
});

await finish();
