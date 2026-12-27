// Lane 4 settled marketplace sale cascade. Executes horsegpt.lane4_settle_marketplace_sale against Postgres.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_lane4_cascade.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];

await check("settle cascade posts ledger, barn book, bill of sale, and outbox once", async () => {
  const seller = randomUUID();
  const buyer = randomUUID();
  const order = randomUUID();
  const amount = 2500;
  await db.query(
    `insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key, released_at)
     values ($1, $2, $3, $4, 'paid', $5, now())`,
    [order, seller, buyer, amount, `cascade-${order}`],
  );
  const first = await one(`select horsegpt.lane4_settle_marketplace_sale($1) as result`, [order]);
  assert(first.result.idempotent === false, "first settle should write");
  const status = await one(`select status from horsegpt.tradingpost_orders where id = $1`, [order]);
  assert(status.status === "settled", "order settled");
  const books = await one(
    `select coalesce(sum(debit_cents),0)::int as debit, coalesce(sum(credit_cents),0)::int as credit
       from horsegpt.ledger_entries where tx_id = $1`,
    [order],
  );
  assert(books.debit === amount && books.credit === amount, "ledger is zero-sum");
  const barn = await one(`select amount_cents from horsegpt.barnledger_entries where source_order_id = $1`, [order]);
  assert(barn.amount_cents === amount, "barnledger sale row");
  const paper = await one(`select kind, status from horsegpt.dealpapers where order_id = $1`, [order]);
  assert(paper.kind === "bill_of_sale" && paper.status === "draft", "a bill of sale to sign: nobody's name is signed for them");
  const box = await one(`select count(*)::int as n from horsegpt.lane4_outbox where dedupe_key in ($1, $2)`, [`settle-${order}`, `sale-${order}`]);
  assert(box.n === 2, "affiliate outbox rows");
  const second = await one(`select horsegpt.lane4_settle_marketplace_sale($1) as result`, [order]);
  assert(second.result.idempotent === true, "second settle is idempotent");
  const again = await one(`select count(*)::int as n from horsegpt.barnledger_entries where source_order_id = $1`, [order]);
  assert(again.n === 1, "one barnledger row after replay");
});

await check("an open or refunded order can't be settled, and nothing is written", async () => {
  for (const state of ["open", "refunded"]) {
    const order = randomUUID();
    await db.query(
      `insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key)
       values ($1, $2, $3, 2500, $4, $5)`, [order, randomUUID(), randomUUID(), state, `unpaid-${order}`]);
    await db.query("savepoint s");
    const refused = await db.query(`select horsegpt.lane4_settle_marketplace_sale($1)`, [order]).then(() => null, (e) => e.message);
    await db.query("rollback to savepoint s");
    assert(/HG_NOT_PAID/.test(refused ?? ""), `${state} order settled: ${refused}`);
    assert((await one(`select status from horsegpt.tradingpost_orders where id = $1`, [order])).status === state, "status changed");
    assert((await one(`select count(*)::int as n from horsegpt.ledger_entries where tx_id = $1`, [order])).n === 0, "ledger written");
  }
});

await check("public read RPCs set a 5s statement timeout", async () => {
  const src = await one(`select pg_get_functiondef('horsegpt.lane4_wallet_gate()'::regprocedure) as def`);
  assert(String(src.def).includes("SET LOCAL statement_timeout = '5000'"), "wallet gate timeout");
  const pool = await one(`select horsegpt.lane4_pool_guard($1) as ok`, ["postgres://u:p@host:5432/db"]);
  assert(pool.ok === false, "session port 5432 is rejected");
  const tx = await one(`select horsegpt.lane4_pool_guard($1) as ok`, ["postgres://u:p@host:6543/db"]);
  assert(tx.ok === true, "supavisor port 6543 is accepted");
});

await db.end();
if (failures.length) {
  console.log(`lane4 cascade: ${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`lane4 cascade: ${passed} passed`);
