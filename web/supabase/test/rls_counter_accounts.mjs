// CounterTop, house accounts (20261227020300): who reads them, payments, credits and statements that are invoices in Money.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_counter_accounts.mjs
import { asOwner, check, finish } from "./harness/rls-harness.mjs";
import { assert, call, member, nope, one, product, q, row, run, shop } from "./harness/market-helpers.mjs";
import { account, key, order, owed, sell, store } from "./harness/counter-helpers.mjs";

const pay = (w, a, cents, kind = "payment", how = "cash") => run(w.owner, "store_account_pay", a, kind, cents, how, null);
const bill = (w, a) => run(w.owner, "store_statement_make", a);
const balance = async (i) => Number((await one("select horsegpt.invoice_balance($1) b", [i])).b);

await check("A member is only tied to an account at a store they picked, and only once", async () => {
  const w = await store();
  const stranger = await member();
  await nope(w.owner, /HG_NOT_MEMBER/, "store_account_save", w.shop, null, { name: "Not asked", member_id: stranger });
  await nope(w.buyer, /HG_NOT_YOURS/, "store_account_save", w.shop, null, { name: "My own idea" });
  const a = await account(w, { note: "Slow to pay", limit_cents: "100000" });
  await nope(w.owner, /HG_ANSWERED/, "store_account_save", w.shop, null, { name: "Again", member_id: w.buyer });
  assert((await call(w.buyer, "select * from horsegpt.store_accounts")).length === 0, "the store's own notes stay with the store");
  assert((await call(w.buyer, "select * from horsegpt.store_entries")).length === 0, "and its rows");
  const [mine] = await call(w.buyer, "select * from horsegpt.store_my_owed($1)", [w.shop]);
  assert(mine.account_id === a && !("note" in mine), "the member sees what they owe");
  assert((await call(stranger, "select * from horsegpt.store_my_owed($1)", [w.shop])).length === 0, "nobody else does");
  assert((await call(stranger, "select * from horsegpt.store_accounts_list($1)", [w.shop])).length === 0, "nor the list");
});

await check("Statement: one invoice in the store's books, no charge billed twice", async () => {
  const w = await store();
  const a = await account(w, { terms_days: "10" });
  await sell(w, 1, { account: a });
  await order(w, 2, { account: true });
  const i = await bill(w, a);
  const inv = await row("client_invoices", i);
  const line = await q("select description from horsegpt.invoice_lines where invoice_id = $1", [i]);
  assert(inv.barn_id === w.page && inv.status === "sent" && inv.number && line.length === 2 && (await balance(i)) === 6290, "two charges on one invoice");
  assert((await one("select due_on - current_date d from horsegpt.client_invoices where id = $1", [i])).d === 10, "the account's own terms");
  await nope(w.owner, /HG_EMPTY/, "store_statement_make", a);
  assert((await owed(a)) === 6290, "owed once, not twice");
  const seen = await call(w.buyer, "select * from horsegpt.store_statements($1)", [a]);
  assert(seen.length === 1 && Number(seen[0].owed_cents) === 6290 && seen[0].lines.length === 2, "the member reads it");
  const stranger = await member();
  assert((await call(stranger, "select * from horsegpt.store_statements($1)", [a])).length === 0, "a stranger doesn't");
  assert((await call(stranger, "select * from horsegpt.store_account_lines($1)", [a])).length === 0, "nor the charges");
  await nope(w.buyer, /HG_NOT_YOURS/, "store_statement_make", a);
});

await check("Payments pay the oldest statement first; extra waits for the next one", async () => {
  const w = await store();
  const a = await account(w);
  await sell(w, 1, { account: a });
  const first = await bill(w, a);
  await sell(w, 1, { account: a });
  const second = await bill(w, a);
  await nope(w.buyer, /HG_NOT_YOURS/, "store_account_pay", a, "payment", 100, "cash", null);
  await nope(w.owner, /HG_BAD_NUMBER/, "store_account_pay", a, "payment", 0, "cash", null);
  await nope(w.owner, /HG_BAD_KIND/, "store_account_pay", a, "charge", 100, "cash", null);
  assert(Number(await pay(w, a, 2500, "payment", "check")) === 1500, "1500 left");
  assert((await row("client_invoices", first)).status === "paid" && (await balance(second)) === 1500, "oldest first");
  await pay(w, a, 5000);
  assert((await row("client_invoices", second)).status === "paid" && (await owed(a)) === -3500, "3500 in hand");
  await sell(w, 2, { account: a });
  assert((await owed(a)) === 500, "used against new charges");
  assert((await balance(await bill(w, a))) === 500, "the next statement starts with it");
});

await check("A payment typed by mistake comes off while it is unused; a used one doesn't", async () => {
  const w = await store();
  const a = await account(w);
  await pay(w, a, 1000);
  const e = await one("select id from horsegpt.store_entries where account_id = $1", [a]);
  await nope(w.buyer, /HG_NOT_YOURS/, "store_entry_undo", e.id);
  await run(w.owner, "store_entry_undo", e.id);
  assert((await owed(a)) === 0, "taken back");
  await sell(w, 1, { account: a });
  await bill(w, a);
  await pay(w, a, 1000);
  const used = await one("select id from horsegpt.store_entries where account_id = $1 and used_cents > 0", [a]);
  await nope(w.owner, /HG_BAD_STEP/, "store_entry_undo", used.id);
});

await check("A billed sale that is called off gives credit; a voided statement bills again", async () => {
  const w = await store();
  const a = await account(w);
  const id = await sell(w, 1, { account: a });
  const i = await bill(w, a);
  await run(w.owner, "shop_booth_undo", id);
  assert((await owed(a)) === 0, "the credit cancels it out");
  assert((await row("client_invoices", i)).status === "paid" && (await q("select id from horsegpt.invoice_payments where invoice_id = $1", [i])).length === 0, "the open statement is settled, and no income is written down");
  await sell(w, 2, { account: a });
  await q("update horsegpt.client_invoices set status = 'void' where id = $1", [i]);
  assert((await owed(a)) === 4000, "charge and credit both back, new sale owed");
  const again = await bill(w, a);
  assert((await balance(again)) === 4000, "the new statement nets out");
});

await check("A credit goes over two statements and never counts as income; a buyer's own cancel isn't late", async () => {
  const w = await store();
  const a = await account(w);
  await sell(w, 1, { account: a });
  const first = await bill(w, a);
  await sell(w, 1, { account: a });
  const second = await bill(w, a);
  assert(Number(await pay(w, a, 2500, "credit", null)) === 1500, "1500 left");
  assert((await row("client_invoices", first)).status === "paid" && (await balance(second)) === 1500, "oldest first");
  assert((await q("select id from horsegpt.invoice_payments where invoice_id = any($1)", [[first, second]])).length === 0, "no money came in");
  const used = await q("select id from horsegpt.store_entries where account_id = $1 and kind = 'credit'", [a]);
  assert(used.length === 2, "one part a statement");
  await nope(w.owner, /HG_BAD_STEP/, "store_entry_undo", used[0].id);
  await q("update horsegpt.client_invoices set status = 'void' where id = $1", [second]);
  assert((await owed(a)) === 1500, "a cancelled statement gives its credit back");
  await pay(w, a, 1500);
  assert((await owed(a)) === 0, "settled");
  const id = await order(w, 1, { account: true });
  const third = await bill(w, a);
  await run(w.buyer, "store_order_cancel", id);
  await q("update horsegpt.client_invoices set issued_on = current_date - 40, due_on = current_date - 10 where id = $1", [third]);
  const [mine] = await call(w.owner, "select * from horsegpt.store_accounts_list($1)", [w.shop]);
  assert(Number(mine.owed_cents) === 0 && mine.late === false, "nothing owed, not late");
});

await check("Statements need a business page the store may keep books for", async () => {
  const owner = await member();
  const s = await shop(owner);
  const p = await product(owner, s, { price_cents: 2000 });
  const a = await run(owner, "store_account_save", s, null, { name: "Sample Ranch", phone: "555 0100" });
  await run(owner, "shop_booth_sale", s, key(), JSON.stringify([{ variant: p.size, qty: 1, title: "Feed", price_cents: 2000 }]), { account: a });
  await nope(owner, /HG_NO_PAGE/, "store_statement_make", a);
  await run(owner, "store_account_pay", a, "payment", 2000, "cash", null);
  assert((await owed(a)) === 0, "payments still work without a page");
});

await check("Tax-free buyers: on the account until the form runs out", async () => {
  const w = await store();
  const a = await account(w, { exempt_reason: "Farm or ranch use", exempt_form: "TC-721", exempt_until: "2099-01-01" });
  const id = await order(w, 1, { account: true });
  const o = await row("shop_orders", id);
  assert(o.tax_cents === 0 && o.exempt_reason === "Farm or ranch use", "no tax");
  await account(w, { id: a, exempt_reason: "Farm or ranch use", exempt_until: "2020-01-01" });
  assert((await row("shop_orders", await order(w, 1, { account: true }))).tax_cents === 145, "the form ran out");
});

await check("An account with charges is never handed to somebody else; its own member comes off and goes back on", async () => {
  const w = await store();
  const next = await member();
  await run(next, "store_pick", w.shop, true);
  const swap = (id) => nope(w.owner, /HG_ANSWERED: this account has/, "store_account_save", w.shop, id, { name: "Sample Ranch", member_id: next });
  const a = await account(w);
  await account(w, { id: a, member_id: next });
  await account(w, { id: a });
  await sell(w, 1, { account: a });
  await bill(w, a);
  await swap(a);
  await account(w, { id: a, member_id: "" });
  await swap(a);
  assert((await call(next, "select * from horsegpt.store_statements($1)", [a])).length === 0 && (await call(next, "select * from horsegpt.store_account_lines($1)", [a])).length === 0, "the next person reads nothing");
  await account(w, { id: a });
  assert((await call(w.buyer, "select * from horsegpt.store_statements($1)", [a])).length === 1, "put back, they read their own again");
  await asOwner();
  await q("delete from horsegpt.store_members where user_id = $1", [w.buyer]);
  await q("update horsegpt.store_accounts set member_id = null where id = $1", [a]);
  await swap(a);
  const paper = await account(w, { member_id: "", name: "Paper account" });
  await sell(w, 1, { account: paper });
  await account(w, { id: paper, member_id: next, name: "Paper account" });
  assert((await call(next, "select * from horsegpt.store_account_lines($1)", [paper])).length === 1, "an account nobody was tied to can get its first member");
  const other = await store();
  const special = await account(other);
  await run(other.owner, "store_special_save", other.shop, null, { account: special, what: "Sample saddle pad", price_cents: "10000" });
  await run(next, "store_pick", other.shop, true);
  await nope(other.owner, /HG_ANSWERED: this account has/, "store_account_save", other.shop, special, { name: "Sample Ranch", member_id: next });
});

await check("Payments, credits, taking one back and statements ask for the money right first, before and after a statement", async () => {
  const w = await store();
  const helper = await member();
  await asOwner();
  await q("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [w.page, helper]);
  const a = await account(w);
  await sell(w, 1, { account: a }, helper);
  await pay(w, a, 100);
  const held = await one("select id from horsegpt.store_entries where account_id = $1 and kind = 'payment'", [a]);
  const refused = async () => {
    const no = /HG_NOT_ALLOWED: house account money/;
    await nope(helper, no, "store_account_pay", a, "payment", 100, "cash", null);
    await nope(helper, no, "store_account_pay", a, "credit", 100, null, null);
    await nope(helper, no, "store_account_pay", a, "nonsense", 0, null, null);
    await nope(helper, no, "store_entry_undo", held.id);
    await nope(helper, no, "store_statement_make", a);
  };
  await refused();
  await bill(w, a);
  await refused();
  assert((await owed(a)) === 1900, "nothing was written down");
  await asOwner();
  await q("insert into horsegpt.barn_members (barn_id, user_id, role, can_see_money, accepted_at) values ($1, $2, 'staff', true, now())", [w.page, helper]);
  assert(Number(await run(helper, "store_account_pay", a, "payment", 900, "cash", null)) === 1000, "with the right, it is written down");
});
await finish();
