// The Marketplace, Money and Accounts and plans together (20261226214000): one download holds all three, and deleting an account works on what the other two keep.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_group5_joined.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, member, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";
import { ad, deal, product, run, shop } from "./harness/market-helpers.mjs";

const me = (who) => as("authenticated", who.id ?? who);
const gone = async (who) => { await asOwner(); await db.query("delete from auth.users where id = $1", [who.id ?? who]); };
const lines = [{ description: "Sample board", unit_cents: 50000, source_kind: "board" }];
const outside = async (w, by) => { await me(by); return (await one("insert into horsegpt.money_clients (barn_id, name, phone) values ($1, 'Sample Outside', '555') returning id", [w.barn])).id; };
const invoice = async (w, by, who) => { await me(by); return (await one("select horsegpt.invoice_save(null, $1) id", [JSON.stringify({ barn_id: w.barn, lines, ...who })])).id; };

await check("the download has the parts of all three and of the apps before them, and nobody can ask for one part alone", async () => {
  const w = await world();
  await ad(w.O.id);
  await me(w.O);
  await db.query("select horsegpt.money_bill_save(null, $1)", [JSON.stringify({ payee: "Sample Insurance", amount_cents: 10001, due_on: "2027-01-31" })]);
  const x = (await one("select horsegpt.my_data_export() x")).x;
  eq([x.ads.length, x.money_bills.length], [1, 1], "my ad and my bill");
  for (const k of ["cards", "earned_questions", "parent_links", "page_helpers", "health_links", "messages_sent", "account"]) ok(k in x, `${k} is missing`);
  for (const f of ["market_my_data", "money_my_data", "accounts_my_data"]) await mustFail(`select horsegpt.${f}()`, [], /permission denied/);
});

await check("a client without an account can still be billed, and a bill to a member still needs them on the barn's team", async () => {
  const w = await world();
  const inv = await invoice(w, w.O, { client_id: await outside(w, w.O) });
  await db.query("select horsegpt.invoice_send($1)", [inv]);
  await mustFail("select horsegpt.invoice_save(null, $1)", [JSON.stringify({ barn_id: w.barn, lines, client_user_id: w.X.id })], /HG_NOT_ON_TEAM/);
  const other = await world();
  await mustFail("select horsegpt.invoice_save(null, $1)", [JSON.stringify({ barn_id: w.barn, lines, client_id: await outside(other, other.O) })], /HG_NOT_YOUR_CLIENT|HG_NOT_FOUND|HG_NOT_ALLOWED/);
});

await check("what a manager typed in the barn's books, and who they let look at them, stays with the barn when their account is deleted", async () => {
  const w = await world();
  await asOwner();
  await db.query("update horsegpt.barn_members set can_see_money = true where barn_id = $1 and user_id = $2", [w.barn, w.M.id]);
  const inv = await invoice(w, w.M, { client_id: await outside(w, w.M) });
  await asOwner();
  const viewer = await member();
  await db.query("insert into horsegpt.money_viewers (created_by, barn_id, viewer_id, label, accepted_at) values ($1, $2, $3, 'Sample accountant', now())", [w.M.id, w.barn, viewer.id]);
  await gone(w.M);
  eq(await rows("select created_by from horsegpt.client_invoices where id = $1", [inv]), [{ created_by: w.O.id }], "the invoice");
  eq(await rows("select created_by from horsegpt.money_viewers where barn_id = $1", [w.barn]), [{ created_by: w.O.id }], "who may look");
  await me(viewer);
  ok(await one("select horsegpt.money_can($1, $2) x", [w.O.id, w.barn]).then((r) => r.x), "the accountant can still look");
});

await check("what a client was billed and paid stays in the barn's books when the client's account is deleted, also in a closed month", async () => {
  const w = await world();
  const paid = await invoice(w, w.O, { client_user_id: w.C.id }), open = await invoice(w, w.O, { client_user_id: w.C.id });
  for (const id of [paid, open]) await db.query("select horsegpt.invoice_send($1)", [id]);
  await db.query("select horsegpt.invoice_mark_paid($1)", [paid]);
  const books = async () => {
    await me(w.O);
    const month = await rows("select direction, sum(cents)::int cents from horsegpt.money_totals($1, $2, current_date - 1, current_date + 1) group by 1", [w.O.id, w.barn]);
    await asOwner(); // invoice_balance isn't open to members
    return { month, bills: await rows("select id, status, horsegpt.invoice_balance(id)::int owed from horsegpt.client_invoices where barn_id = $1 order by id", [w.barn]) };
  };
  const before = await books();
  eq(before.month, [{ direction: "in", cents: 50000 }], "the month before");
  await me(w.O);
  const seen = (await one("select horsegpt.display_name($1) x", [w.C.id])).x;
  await asOwner();
  await db.query("insert into horsegpt.money_locks (created_by, barn_id, through_on) values ($1, $2, current_date)", [w.O.id, w.barn]);
  await gone(w.C);
  eq(await books(), before, "the books after");
  eq(await rows(`select c.name, c.email, c.phone, c.address, c.notes, c.created_by, c.archived_at is not null away, count(*)::int bills from horsegpt.client_invoices i join horsegpt.money_clients c on c.id = i.client_id
    where i.barn_id = $1 and i.client_user_id is null group by c.id`, [w.barn]), [{ name: seen, email: null, phone: null, address: null, notes: null, created_by: w.O.id, away: true, bills: 2 }], "one client, only the name the barn saw");
  await me(w.O);
  await db.query("select horsegpt.invoice_mark_paid($1)", [open]).then(() => ok(false, "a closed month took a payment"), (e) => ok(/HG_BOOKS_CLOSED/.test(e.message), e.message));
});

await check("a barn owner with a team, clients, a closed month, a shop and an ad can be deleted, and nobody else goes with them", async () => {
  const w = await world();
  const people = [w.M, w.C, w.X].map((p) => p.id);
  const inv = await invoice(w, w.O, { client_user_id: w.C.id });
  await db.query("select horsegpt.invoice_send($1)", [inv]);
  await db.query("select horsegpt.invoice_mark_paid($1)", [inv]);
  await asOwner();
  await db.query("insert into horsegpt.money_locks (created_by, barn_id, through_on) values ($1, $2, current_date)", [w.O.id, w.barn]);
  await ad(w.O.id);
  await product(w.O.id, await shop(w.O.id));
  await gone(w.O);
  eq(await cnt("select count(*) n from horsegpt.client_invoices where id = $1", [inv]), 0, "the barn's books went with the barn");
  eq(await cnt("select count(*) n from auth.users where id = any ($1)", [people]), people.length, "the others");
});

await check("either side of an open sale can be deleted", async () => {
  for (const side of ["seller", "buyer"]) {
    const d = await deal();
    const other = side === "seller" ? "buyer" : "seller";
    ok(d[side] && d[other], "the sale has both sides");
    await gone(d[side]);
    eq(await cnt("select count(*) n from auth.users where id = $1", [d[other].id ?? d[other]]), 1, `the ${other}`);
  }
});

// What the Page helpers screen tells a member before they add somebody. If this changes, change those words too.
await check("a page helper can't see the barn's books or the owner's own", async () => {
  const w = await world();
  await asOwner();
  const helper = await member();
  await invoice(w, w.O, { client_id: await outside(w, w.O) });
  await db.query("select horsegpt.money_bill_save(null, $1)", [JSON.stringify({ payee: "Sample Insurance", amount_cents: 10001, due_on: "2027-01-31" })]);
  await asOwner();
  await db.query("insert into horsegpt.delegates (owner_id, delegate_id) values ($1, $2)", [w.O.id, helper.id]);
  for (const [who, want] of [[w.O, [true, true, 1, 1, 1]], [helper, [false, false, 0, 0, 0]]]) {
    await me(who);
    const can = await one("select horsegpt.money_can($1, null) a, horsegpt.money_can($1, $2) b", [w.O.id, w.barn]);
    const n = []; for (const t of ["money_bills", "money_clients", "client_invoices"]) n.push(await cnt(`select count(*) n from horsegpt.${t}`));
    eq([can.a, can.b, ...n], want, who === helper ? "the helper" : "the owner");
  }
});

await finish();
