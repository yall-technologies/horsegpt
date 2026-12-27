// Money app, part 1: separate books, money in, categories, closed months, people who may look, and the report adding up.
import { randomUUID } from "node:crypto";
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";

const cat = async (key) => (await one(`select id from horsegpt.barnledger_categories where category_key = $1 and owner_id is null`, [key])).id;
const spend = async (o) => (await one(
  `insert into horsegpt.expenses (kind, amount_cents, spent_on, vendor, barn_id, animal_id, category_id, business_pct) values ($1, $2, coalesce($3, current_date), $4, $5, $6, $7, coalesce($8, 100)) returning id`,
  [o.kind ?? "feed", o.cents, o.on ?? null, o.vendor ?? "Shop", o.barn ?? null, o.animal ?? null, o.category ?? null, o.pct ?? null])).id;
const earn = async (uid, cents, o = {}) => (await one(
  `insert into horsegpt.barnledger_entries (owner_id, barn_uuid, category_key, amount_cents, occurred_on, payer) values ($1, $2, $3, $4, coalesce($5, current_date), 'Payer') returning id`,
  [uid, o.barn ?? null, o.key ?? "lesson", cents, o.on ?? null])).id;
const YEAR = `date_trunc('year', current_date)::date - 400, current_date`;
const totals = async (owner, barn) => {
  const r = await rows(`select direction, sum(cents)::int c, sum(business_cents)::int b from horsegpt.money_totals($1, $2, ${YEAR}) group by 1`, [owner, barn]);
  return Object.fromEntries(r.map((x) => [x.direction, [x.c, x.b]]));
};

await check("my own books and each barn's books are kept apart", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await spend({ cents: 1000 });
  await spend({ cents: 7000, barn: w.barn });
  await earn(w.O.id, 500);
  await earn(w.O.id, 9000, { barn: w.barn });
  eq(await totals(w.O.id, null), { in: [500, 500], out: [1000, 1000] }, "own books");
  eq(await totals(w.O.id, w.barn), { in: [9000, 9000], out: [7000, 7000] }, "barn books");
  const books = await rows(`select name, can_change from horsegpt.money_my_books()`);
  eq(books.map((b) => b.name), ["My own books", "Cedar Draw"], "books listed");
});

await check("a stranger and a teammate without money access see nothing and can't write", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await spend({ cents: 7000, barn: w.barn });
  const e = await earn(w.O.id, 9000, { barn: w.barn });
  for (const who of [w.X, w.S, w.C]) {
    await as("authenticated", who.id);
    eq(await cnt(`select count(*) n from horsegpt.barnledger_entries`), 0, "entries hidden");
    await mustFail(`select * from horsegpt.money_totals($1, $2, ${YEAR})`, [w.O.id, w.barn], /HG_NOT_ALLOWED/);
    await mustFail(`select * from horsegpt.money_totals($1, null, ${YEAR})`, [w.O.id], /HG_NOT_ALLOWED/);
    await mustFail(`select * from horsegpt.money_lines($1, $2, ${YEAR})`, [w.O.id, w.barn], /HG_NOT_ALLOWED/);
    await mustFail(`insert into horsegpt.barnledger_entries (owner_id, barn_uuid, category_key, amount_cents, occurred_on) values ($1, $2, 'lesson', 5, current_date)`, [who.id, w.barn], /row-level security/);
    await mustFail(`insert into horsegpt.barnledger_entries (owner_id, category_key, amount_cents, occurred_on) values ($1, 'lesson', 5, current_date)`, [w.O.id], /row-level security/);
    eq((await db.query(`delete from horsegpt.barnledger_entries where id = $1`, [e])).rowCount, 0, "can't delete");
  }
  await mustFail(`select * from horsegpt.money_all_lines($1, $2, ${YEAR})`, [w.O.id, w.barn], /permission denied/);
});

await check("a sale posted by the Marketplace can't be edited, removed or faked by a member", async () => {
  const w = await world();
  await asOwner();
  const order = randomUUID();
  await db.query(`insert into horsegpt.barnledger_entries (owner_id, category_key, amount_cents, occurred_on, source_order_id) values ($1, 'sale', 400000, current_date, $2)`, [w.O.id, order]);
  await as("authenticated", w.O.id);
  eq(await totals(w.O.id, null), { in: [400000, 400000] }, "the sale counts as money in");
  eq((await db.query(`update horsegpt.barnledger_entries set amount_cents = 1`)).rowCount, 0, "no edit");
  eq((await db.query(`delete from horsegpt.barnledger_entries`)).rowCount, 0, "no delete");
  await mustFail(`insert into horsegpt.barnledger_entries (owner_id, category_key, amount_cents, occurred_on, source_order_id) values ($1, 'sale', 5, current_date, $2)`, [w.O.id, randomUUID()], /permission denied/);
});

await check("a member's own category stays private and shared ones can't be changed by members", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const key = `m_${randomUUID()}`;
  await db.query(`insert into horsegpt.barnledger_categories (category_key, label, kind, owner_id, base_kind, tax_line) values ($1, 'Secret project', 'expense', $2, 'other', '32')`, [key, w.O.id]);
  eq(await cnt(`select count(*) n from horsegpt.barnledger_categories where category_key = $1`, [key]), 1, "I see mine");
  eq((await db.query(`update horsegpt.barnledger_categories set label = 'x' where category_key = 'feed'`)).rowCount, 0, "shared ones locked");
  await mustFail(`insert into horsegpt.barnledger_categories (category_key, label, kind) values ('mine', 'For everyone', 'expense')`, [], /row-level security/);
  await mustFail(`insert into horsegpt.barnledger_categories (category_key, label, kind, owner_id) values ($1, 'As somebody else', 'expense', $2)`, [`m_${randomUUID()}`, w.X.id], /row-level security/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.barnledger_categories where category_key = $1`, [key]), 0, "others don't");
  await as("authenticated", w.AD.id);
  eq((await db.query(`update horsegpt.barnledger_categories set sort = 11 where category_key = 'feed'`)).rowCount, 1, "admin can");
});

await check("a closed month refuses new, changed and removed rows until it is opened", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const last = (await one(`select (date_trunc('month', current_date) - interval '1 day')::date::text d`)).d;
  const e = await spend({ cents: 1000, on: last });
  const inn = await earn(w.O.id, 800, { on: last });
  await mustFail(`select horsegpt.money_close(null, current_date)`, [], /HG_TOO_SOON/);
  await db.query(`select horsegpt.money_close(null, $1::date)`, [last]);
  await mustFail(`insert into horsegpt.expenses (kind, amount_cents, spent_on) values ('feed', 5, $1)`, [last], /HG_BOOKS_CLOSED/);
  await mustFail(`update horsegpt.expenses set amount_cents = 2 where id = $1`, [e], /HG_BOOKS_CLOSED/);
  await mustFail(`update horsegpt.expenses set spent_on = current_date where id = $1`, [e], /HG_BOOKS_CLOSED/);
  await mustFail(`delete from horsegpt.expenses where id = $1`, [e], /HG_BOOKS_CLOSED/);
  await mustFail(`delete from horsegpt.barnledger_entries where id = $1`, [inn], /HG_BOOKS_CLOSED/);
  await db.query(`update horsegpt.expenses set notes = 'a note is fine' where id = $1`, [e]);
  await spend({ cents: 5 });
  await spend({ cents: 5, barn: w.barn, on: last });
  await db.query(`select horsegpt.money_close(null, null)`);
  await db.query(`delete from horsegpt.expenses where id = $1`, [e]);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.money_close($1, $2::date)`, [w.barn, last], /HG_NOT_ALLOWED/);
  await asOwner();
  await db.query(`insert into horsegpt.expenses (created_by, kind, amount_cents, spent_on) values ($1, 'feed', 5, $2)`, [w.X.id, last]);
  await db.query(`insert into horsegpt.money_locks (created_by, through_on) values ($1, $2)`, [w.X.id, last]);
  await db.query(`delete from auth.users where id = $1`, [w.X.id]); // closing an account is never stopped by a closed month
});

await check("an accountant with a code only looks, in one set of books, until it ends", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await spend({ cents: 1000, animal: w.dash });
  await spend({ cents: 7000, barn: w.barn });
  const code = (await one(`select horsegpt.money_viewer_code(null, 'accountant', 'My tax person') c`)).c;
  await mustFail(`select horsegpt.money_viewer_accept($1)`, [code], /HG_OWN_CODE/);
  await mustFail(`select code_hash from horsegpt.money_viewers`, [], /permission denied/);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.money_viewer_accept('wrong')`, [], /HG_BAD_CODE/);
  const id = (await one(`select horsegpt.money_viewer_accept($1) id`, [code])).id;
  await mustFail(`select horsegpt.money_viewer_accept($1)`, [code], /HG_BAD_CODE/);
  eq(await totals(w.O.id, null), { out: [1000, 1000] }, "sees the shared books");
  await mustFail(`select * from horsegpt.money_totals($1, $2, ${YEAR})`, [w.O.id, w.barn], /HG_NOT_ALLOWED/);
  eq((await rows(`select name from horsegpt.money_horse_names($1, null)`, [w.O.id])).map((r) => r.name), ["Dash"], "horse names of those books");
  eq(await cnt(`select count(*) n from horsegpt.expenses`), 0, "their own screens don't mix in somebody else's rows");
  await mustFail(`select horsegpt.money_close(null, null), horsegpt.money_viewer_code($1, 'lender', 'x')`, [w.barn], /HG_NOT_ALLOWED/);
  eq((await db.query(`update horsegpt.expenses set amount_cents = 1`)).rowCount, 0, "no changes");
  const listed = await one(`select ref_id, receipt_path, cents::int c from horsegpt.money_lines($1, null, ${YEAR})`, [w.O.id]);
  eq([listed.receipt_path, listed.c], [null, 1000], "list without receipts");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.money_viewer_end($1)`, [id]);
  await as("authenticated", w.X.id);
  await mustFail(`select * from horsegpt.money_totals($1, null, ${YEAR})`, [w.O.id], /HG_NOT_ALLOWED/);
});

await check("splits, business share and invoice payments add up to the cent", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const e = await spend({ cents: 1001, barn: w.barn, pct: 50, category: await cat("repairs"), kind: "other" });
  await db.query(`insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents) values ($1, $2, 501), ($1, $3, 500)`, [e, w.dash, w.rio]);
  eq((await totals(w.O.id, w.barn)).out, [1001, 501], "business half of each part");
  const inv = (await one(`select horsegpt.invoice_save(null, $1) id`, [JSON.stringify({ barn_id: w.barn, client_user_id: w.C.id,
    lines: [{ description: "Board", unit_cents: 3333, source_kind: "board", animal_id: w.rio }, { description: "Lesson", unit_cents: 3334, source_kind: "lesson" }, { description: "Credit", unit_cents: -1000 }] })])).id;
  await db.query(`select horsegpt.invoice_send($1)`, [inv]);
  for (const c of [1000, 1, 4666]) await db.query(`select horsegpt.invoice_pay_add($1, $2)`, [inv, c]);
  eq((await totals(w.O.id, w.barn)).in, [5667, 5667], "money in equals what was paid");
  const by = await rows(`select category_key k, sum(cents)::int c from horsegpt.money_totals($1, $2, ${YEAR}) where direction = 'in' group by 1 order by 1`, [w.O.id, w.barn]);
  eq(by, [{ k: "board", c: 3333 }, { k: "lesson", c: 3334 }, { k: "rebilled", c: -1000 }], "each kind gets its own lines once it is paid in full");
  const l = await rows(`select direction, cents::int c, total::int t from horsegpt.money_lines($1, $2, ${YEAR}, p_find => 'sho')`, [w.O.id, w.barn]);
  eq(l, [{ direction: "out", c: 1001, t: 1 }], "search");
});

await check("a client's paid invoice is offered to the client's own books once", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const inv = (await one(`select horsegpt.invoice_save(null, $1) id`, [JSON.stringify({ barn_id: w.barn, client_user_id: w.C.id, lines: [{ description: "Board", unit_cents: 45000, source_kind: "board", animal_id: w.rio }] })])).id;
  await db.query(`select horsegpt.invoice_send($1)`, [inv]);
  await db.query(`select horsegpt.invoice_mark_paid($1)`, [inv]);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.money_found()`), 0, "nobody else is offered it");
  await as("authenticated", w.C.id);
  const f = await rows(`select * from horsegpt.money_found()`);
  eq([f.length, Number(f[0].cents), f[0].animal_id], [1, 45000, w.rio], "offered");
  await db.query(`select horsegpt.money_found_add('invoice_payments', $1)`, [f[0].source_id]);
  await mustFail(`select horsegpt.money_found_add('invoice_payments', $1)`, [f[0].source_id], /HG_NOT_FOUND/);
  eq(await totals(w.C.id, null), { out: [45000, 45000] }, "in the client's books");
  ok((await cnt(`select count(*) n from horsegpt.money_found()`)) === 0, "not offered again");
});

await finish();
