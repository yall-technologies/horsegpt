// Taking the Marketplace, Money and Accounts back out (the bundle's undo files, newest first) runs to the end with bills, offers and deals saved, and leaves no bill asking for more than is owed.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_group5_undo_rows.mjs
import { readFileSync } from "node:fs";
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { cnt, eq, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";
import { ad, answer, member, offer, run, save as keep } from "./harness/market-helpers.mjs";

const at = (p) => new URL(`../${p}`, import.meta.url);
const files = [...readFileSync(at("bundles/20261226_group5_ready.yaml"), "utf8").matchAll(/^\s+undo: (undo\/\S+\.sql)$/gm)].map((m) => m[1]).filter((f) => f >= "undo/UNDO_20261226210000").toReversed();
const undo = async () => {
  for (const f of files) {
    await asOwner();
    await db.query("set constraints all immediate");
    await db.query(readFileSync(at(f), "utf8")).catch((e) => { throw new Error(`${f}: ${e.message}`); });
  }
  await asOwner();
};
const KEPT = "horsegpt_lockbox.money_undo_kept";
const save = async (o) => (await one("select horsegpt.invoice_save(null, $1) id", [JSON.stringify(o)])).id;
const line = (cents) => [{ description: "Board", unit_cents: cents, source_kind: "board" }];
const send = (id) => db.query("select horsegpt.invoice_send($1)", [id]);
const pay = (id, cents) => db.query("select horsegpt.invoice_pay_add($1, $2, current_date, 'check')", [id, cents]);
const owed = async (id) => Number((await one("select coalesce(sum(amount_cents), 0) n from horsegpt.invoice_lines where invoice_id = $1", [id])).n);
const kept = async () => Object.fromEntries((await rows(`select home_table, count(*)::int n from ${KEPT} group by 1 order by 1`)).map((r) => [r.home_table, r.n]));

/** A barn with every kind of bill: to a member (open, half paid, very large, paid, an estimate) and to somebody without an account. */
async function books({ outsiders = true } = {}) {
  const w = await world();
  await as("authenticated", w.O.id);
  const outside = (await one("insert into horsegpt.money_clients (barn_id, name, phone) values ($1, 'Sample Client', '555-0100') returning id", [w.barn])).id;
  const to = { barn_id: w.barn, client_user_id: w.C.id, due_on: "2026-12-20" };
  const b = { w, outside };
  for (const [name, cents, paid] of [["open", 10000, 0], ["half", 20000, 5000], ["paid", 7000, 7000]]) {
    b[name] = await save({ ...to, lines: line(cents) }); await send(b[name]);
    if (paid) await pay(b[name], paid);
  }
  b.big = await save({ ...to, lines: [...line(90000000), ...line(90000000)] }); await send(b.big); await pay(b.big, 150000000);
  b.quote = await save({ ...to, kind: "estimate", lines: line(90000) }); await send(b.quote);
  if (!outsiders) return b;
  b.other = await save({ barn_id: w.barn, client_id: outside, lines: line(30000) }); await send(b.other); await pay(b.other, 1000);
  b.quoteDraft = await save({ barn_id: w.barn, client_id: outside, kind: "estimate", lines: line(1200) });
  return b;
}

await check("the undo runs to the end with bills to clients without an account, estimates and part payments saved", async () => {
  const b = await books();
  await undo();
  eq((await rows("select id from horsegpt.client_invoices where barn_id = $1", [b.w.barn])).map((r) => r.id).sort(), [b.open, b.half, b.paid, b.big].sort(), "bills left");
  eq((await rows("select column_name from information_schema.columns where table_schema = 'horsegpt' and table_name = 'client_invoices' and column_name in ('client_id', 'kind')")).length, 0, "the older table");
});
await check("an estimate never turns into a bill: it is gone from the list, and the nightly job tells the client only about real bills", async () => {
  const b = await books({ outsiders: false });
  await undo();
  await db.query("update horsegpt.client_invoices set due_on = current_date - 2 where barn_id = $1", [b.w.barn]);
  await db.query("select horsegpt.care_tick()");
  eq(await cnt("select count(*) n from horsegpt.client_invoices where id = any ($1::uuid[])", [[b.quote]]), 0, "the estimate");
  eq((await one("select status from horsegpt.client_invoices where id = $1", [b.open])).status, "overdue", "the job ran");
});
await check("a half-paid or fully paid bill asks only for what is still owed, and one never paid keeps its total", async () => {
  const b = await books({ outsiders: false });
  await undo();
  eq([await owed(b.open), await owed(b.half), await owed(b.paid), await owed(b.big)], [10000, 15000, 0, 30000000], "totals");
  await as("authenticated", b.w.C.id);
  ok((await rows("select description from horsegpt.invoice_lines where invoice_id = $1", [b.half])).some((r) => /^Already paid by /.test(r.description)), "the client reads why");
});
await check("everything taken off is kept word for word where no member can read it", async () => {
  const b = await books();
  await undo();
  eq(await kept(), { calendar_events: 1, client_invoices: 3, invoice_lines: 3, invoice_payments: 4, money_clients: 1 }, "kept");
  const c = (await one(`select saved from ${KEPT} where row_id = $1`, [b.outside])).saved;
  eq([c.name, c.phone], ["Sample Client", "555-0100"], "the client's details");
  eq((await one(`select saved ->> 'kind' k from ${KEPT} where row_id = $1`, [b.quote])).k, "estimate", "still says estimate");
  for (const role of ["anon", "authenticated"]) eq((await one("select has_table_privilege($1, $2, 'select, insert, update, delete') t", [role, KEPT])).t, false, role);
});
await check("with no such bill saved, the undo leaves nothing extra behind", async () => {
  await undo();
  eq((await one("select to_regclass($1) t", [KEPT])).t, null, "no table");
});
await check("the undo runs to the end with an open offer, a counter and a deal saved", async () => {
  const seller = await member(), [x, y] = [await ad(seller), await ad(seller)];
  await answer(seller, await offer(await member(), y), "counter", 450000);
  await offer(await member(), y);
  const saver = await member();
  await keep(saver, x);
  await keep(saver, y);
  eq(await run(seller, "market_special_send", y, 300000), 1, "a special price");
  await answer(seller, await offer(await member(), x), "accept");
  await undo();
  eq((await rows("select id from horsegpt.listings where id = any ($1::uuid[])", [[x, y]])).length, 2, "the ads stay");
});
await finish();
