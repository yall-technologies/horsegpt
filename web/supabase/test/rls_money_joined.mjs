// Money together with the apps before it (20261226211900): copies of a horse put together, Download my data, and a cost from a health record kept private.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_money_joined.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { cnt, eq, member, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";

const me = (who) => as("authenticated", who.id);
const horse = async (who, name) => { await me(who); return (await one(`insert into horsegpt.animals (name) values ($1) returning id`, [name])).id; };
const put = async (sql, args) => (await one(`${sql} returning id`, args)).id;
const download = async (who) => { await me(who); return (await one(`select horsegpt.my_data_export() x`)).x; };
const HOMES = [["money_bill_horses", "animal_id"], ["money_budgets", "animal_id"], ["money_goals", "animal_id"], ["money_shares", "animal_id"], ["money_assets", "animal_id"],
  ["barnledger_entries", "horse_uuid"], ["barnledger_mileage", "horse_uuid"], ["stablecover_policies", "horse_uuid"]];

/** One row of each of Money's eight kinds that name a horse, in the owner's own books. */
async function books(who, animal) {
  await me(who);
  const cost = await put(`insert into horsegpt.expenses (kind, amount_cents, animal_id, vendor) values ('vet', 10000, $1, 'Hill Vet')`, [animal]);
  await db.query(`select horsegpt.money_bill_save(null, $1)`, [JSON.stringify({ payee: "Hill Feed", amount_cents: 900, due_on: "2030-01-31", horses: [animal] })]);
  await put(`insert into horsegpt.money_budgets (animal_id, amount_cents) values ($1, 5000)`, [animal]);
  await put(`insert into horsegpt.money_goals (animal_id, name, target_cents) values ($1, 'Futurity', 90000)`, [animal]);
  await put(`insert into horsegpt.money_assets (side, kind, name, animal_id, value_cents) values ('own', 'horse', 'Sample horse', $1, 700000)`, [animal]);
  await put(`insert into horsegpt.barnledger_entries (owner_id, horse_uuid, category_key, amount_cents, occurred_on) values ($1, $2, 'prize', 4000, current_date)`, [who.id, animal]);
  await db.query(`select horsegpt.money_policy_save(null, $1)`, [JSON.stringify({ kind: "mortality", company: "Hill Mutual", policy_no: "A1", ends_on: "2030-01-01", animal_id: animal })]);
  await asOwner();
  await put(`insert into horsegpt.barnledger_mileage (owner_id, horse_uuid, miles, occurred_on) values ($1, $2, 12, current_date)`, [who.id, animal]);
  await put(`insert into horsegpt.money_shares (expense_id, animal_id, created_by, party_name, share_pct, amount_cents) values ($1, $2, $3, 'Pat Sample', 50, 5000)`, [cost, animal, who.id]);
  return cost;
}
const on = async (animal) => { await asOwner(); const n = []; for (const [t, c] of HOMES) n.push(await cnt(`select count(*) n from horsegpt.${t} where ${c} = $1`, [animal])); return n; };

await check("two copies put together: all eight of Money's kinds go along with Horse Health's, and come back", async () => {
  const w = await member();
  const [kept, copy] = [await horse(w, "Sample Dusty Echo"), await horse(w, "Sample Dusty Echo")];
  await books(w, copy);
  await db.query(`insert into horsegpt.care_record_history (record_id, animal_id, area_code, action, before, written_by) values (gen_random_uuid(), $1, 'health', 'removed', '{"title":"Shots"}', $2)`, [copy, w.id]);
  const health = async (id) => { await asOwner(); return cnt(`select count(*) n from horsegpt.care_record_history where animal_id = $1`, [id]); };
  await me(w);
  const merge = (await one(`select horsegpt.horse_merge($1, $2) ->> 'id' id`, [kept, copy])).id;
  eq([await on(kept), await on(copy)], [HOMES.map(() => 1), HOMES.map(() => 0)], "moved");
  eq([await health(kept), await health(copy)], [1, 0], "health history moved too");
  await me(w);
  await db.query(`select horsegpt.horse_unmerge($1)`, [merge]);
  eq([await on(kept), await on(copy)], [HOMES.map(() => 0), HOMES.map(() => 1)], "came back");
  eq([await health(kept), await health(copy)], [0, 1], "and so did the history");
});

await check("a budget the kept horse already has stays, and the copy keeps its own", async () => {
  const w = await member();
  const [kept, copy] = [await horse(w, "Sample Blue"), await horse(w, "Sample Blue")];
  for (const id of [kept, copy]) { await me(w); await put(`insert into horsegpt.money_budgets (animal_id, amount_cents) values ($1, 5000)`, [id]); }
  await me(w);
  await db.query(`select horsegpt.horse_merge($1, $2)`, [kept, copy]);
  await asOwner();
  eq(await cnt(`select count(*) n from horsegpt.money_budgets where animal_id = $1`, [kept]), 1, "one budget on the kept horse");
});

// ---------- A cost that came from a health record ----------
const SECRET = "Quiet surgery";
/** A vet cost written with a health record, and a plain one beside it. */
async function costs(o, animal, onlyMe) {
  await me(o);
  const record = (await one(`select horsegpt.care_record_add(p_animal => $1, p_area => 'health', p_kind => 'vet_visit', p_occurred_on => current_date, p_details => $2, p_title => $3) r`,
    [animal, JSON.stringify(onlyMe ? { only_me: true } : {}), SECRET])).r.record_id;
  const cost = await put(`insert into horsegpt.expenses (animal_id, kind, amount_cents, care_record_id, notes, vendor) values ($1, 'vet', 30000, $2, $3, 'Dr Hush')`, [animal, record, SECRET]);
  await put(`insert into horsegpt.expenses (animal_id, kind, amount_cents, notes, vendor) values ($1, 'feed', 2000, 'Ten bales', 'Hill Feed')`, [animal]);
  return { record, cost };
}
const accountant = async (o, viewer) => {
  await me(o);
  const { c } = await one(`select horsegpt.money_viewer_code(null, 'accountant', 'Books') c`);
  await me(viewer);
  await db.query(`select horsegpt.money_viewer_accept($1)`, [c]);
};
const list = (o, find = null) => rows(`select who, notes, cents::int, category, parts from horsegpt.money_lines($1, null, current_date - 5, current_date, null, null, null, $2) order by cents desc`, [o.id, find]);
const byHorse = (o) => rows(`select animal_id, category, cents::int from horsegpt.money_totals($1, null, current_date - 5, current_date) order by cents desc`, [o.id]);

await check("an accountant sees the amount of a kept-private vet cost, and never its words, its vendor or its horse, also after the record is taken off", async () => {
  const [o, a] = [await member(), await member()];
  const animal = await horse(o, "Sample Echo");
  const { record } = await costs(o, animal, true);
  await accountant(o, a);
  for (const step of ["while the record stands", "after it is taken off"]) {
    await me(o);
    if (step !== "while the record stands") await db.query(`delete from horsegpt.care_records where id = $1`, [record]);
    eq((await list(o)).map((r) => [r.who, r.notes, r.parts.length]), [["Dr Hush", SECRET, 1], ["Hill Feed", "Ten bales", 1]], `the owner reads everything ${step}`);
    await me(a);
    eq((await list(o)).map((r) => [r.who, r.notes, r.cents, r.category, r.parts.length]), [[null, null, 30000, "Vet", 0], ["Hill Feed", "Ten bales", 2000, "Feed and hay", 1]], `the accountant ${step}`);
    for (const word of ["surgery", "hush"]) eq(await list(o, word), [], `searching for ${word} finds nothing ${step}`);
    eq(await byHorse(o), [{ animal_id: null, category: "Vet", cents: 30000 }, { animal_id: animal, category: "Feed and hay", cents: 2000 }], `totals ${step}`);
  }
});

/** The owner changes which horses the cost is for, the way the Change form saves it. */
const CHANGES = {
  "split between two horses": async (cost, animal, other) => {
    await db.query(`update horsegpt.expenses set animal_id = null where id = $1`, [cost]);
    for (const h of [animal, other]) await db.query(`insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents) values ($1, $2, 15000)`, [cost, h]);
  },
  "moved to another horse": (cost, _animal, other) => db.query(`update horsegpt.expenses set animal_id = $2 where id = $1`, [cost, other]),
};
for (const [how, change] of Object.entries(CHANGES)) {
  await check(`a kept-private vet cost ${how} reads the same to an accountant, also after the record is taken off`, async () => {
    const [o, a, b] = [await member(), await member(), await member()];
    const [animal, other] = [await horse(o, "Sample Echo"), await horse(o, "Sample Two")];
    const { record, cost } = await costs(o, animal, true);
    await accountant(o, a);
    await asOwner();
    await put(`insert into horsegpt.money_shares (expense_id, animal_id, created_by, user_id, party_name, share_pct, amount_cents) values ($1, $2, $3, $4, 'Pat Sample', 50, 15000)`, [cost, animal, o.id, b.id]);
    await me(o);
    await change(cost, animal, other);
    for (const step of ["while the record stands", "after it is taken off"]) {
      await me(o);
      if (step !== "while the record stands") eq((await db.query(`delete from horsegpt.care_records where id = $1`, [record])).rowCount, 1, "taken off");
      eq((await list(o)).map((r) => [r.who, r.notes, r.parts.length]), [["Dr Hush", SECRET, how.startsWith("split") ? 2 : 1], ["Hill Feed", "Ten bales", 1]], `the owner reads everything ${step}`);
      await me(a);
      eq((await list(o)).map((r) => [r.who, r.notes, r.cents, r.category, r.parts.length]), [[null, null, 30000, "Vet", 0], ["Hill Feed", "Ten bales", 2000, "Feed and hay", 1]], `the accountant ${step}`);
      for (const word of ["surgery", "hush"]) eq(await list(o, word), [], `searching for ${word} finds nothing ${step}`);
      eq((await byHorse(o)).filter((r) => r.category === "Vet").map((r) => r.animal_id).filter(Boolean), [], `no horse in the totals ${step}`);
      await me(b);
      eq((await rows(`select vendor from horsegpt.money_shares_list()`)).map((r) => r.vendor), [null], `the co-owner isn't told the vendor ${step}`);
    }
  });
}

const seenBy = async (o, a) => { await me(a); return (await list(o)).map((r) => [r.who, r.notes, r.cents, r.parts.length]); };
for (const first of [false, true]) {
  await check(`a kept-private vet cost stays that way when the horse is deleted${first ? ", its record taken off first and the cost moved" : ""}`, async () => {
    const [o, a] = [await member(), await member()];
    const [animal, other] = [await horse(o, "Sample Echo"), await horse(o, "Sample Two")];
    const { record, cost } = await costs(o, animal, true);
    await accountant(o, a);
    await me(o);
    if (first) {
      await CHANGES["moved to another horse"](cost, animal, other);
      await db.query(`delete from horsegpt.care_records where id = $1`, [record]);
    }
    await db.query(`update horsegpt.expenses set spent_on = current_date - 2 where created_by = $1`, [o.id]);
    await db.query(`select horsegpt.money_close(null, current_date - 1)`);
    eq((await db.query(`delete from horsegpt.animals where id = $1`, [animal])).rowCount, 1, "horse deleted");
    eq((await list(o)).map((r) => r.who), ["Dr Hush", "Hill Feed"], "the owner reads both vendors, in a closed month too");
    eq((await seenBy(o, a))[0], [null, null, 30000, 0], "the accountant sees the amount only");
    eq((await seenBy(o, a))[1].slice(0, 3), ["Hill Feed", "Ten bales", 2000], "and the plain cost as before");
  });
}

await check("a manager's kept-private vet cost in a barn's books stays that way when their account is deleted", async () => {
  const w = await world();
  const { record, cost } = await costs(w.M, await horse(w.M, "Sample Echo"), true);
  ok(record, "a record");
  await asOwner();
  await db.query(`update horsegpt.expenses set barn_id = $1 where id = $2`, [w.barn, cost]);
  await db.query(`update horsegpt.barn_members set invited_by = null where invited_by = $1`, [w.M.id]);
  await db.query(`delete from auth.users where id = $1`, [w.M.id]);
  const row = await one(`select created_by, care_record_id, horsegpt.money_kept(id) kept from horsegpt.expenses where id = $1`, [cost]);
  eq(row, { created_by: w.O.id, care_record_id: null, kept: true }, "the barn owner has the cost, still kept private");
});

await check("a cost from a record that isn't private reads as before", async () => {
  const [o, a] = [await member(), await member()];
  const animal = await horse(o, "Sample Echo");
  await costs(o, animal, false);
  await accountant(o, a);
  eq((await list(o)).map((r) => [r.who, r.notes, r.parts.length]), [["Dr Hush", SECRET, 1], ["Hill Feed", "Ten bales", 1]], "all of it");
});

await check("a co-owner asked to pay a part of a kept-private cost isn't told the vendor", async () => {
  const [o, b] = [await member(), await member()];
  const animal = await horse(o, "Sample Echo");
  await asOwner();
  await db.query(`update horsegpt.animal_ties set status = 'ended' where animal_id = $1 and role in ('owner', 'co_owner')`, [animal]);
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, status, share_pct) values ($1, $2, 'owner', 'active', 50), ($1, $3, 'co_owner', 'active', 50)`, [animal, o.id, b.id]);
  const { cost } = await costs(o, animal, true);
  await me(o);
  await db.query(`select horsegpt.money_share_out($1)`, [cost]);
  const seen = async (who) => { await me(who); return (await rows(`select vendor, amount_cents::int from horsegpt.money_shares_list()`)).map((r) => [r.vendor, r.amount_cents]); };
  eq([await seen(o), await seen(b)], [[["Dr Hush", 15000]], [[null, 15000]]], "vendor");
});

// ---------- Download my data ----------
const KEYS = ["money_spent", "money_in", "money_categories", "money_miles", "money_closed_through", "money_bills", "money_budgets", "money_goals", "money_own_and_owe", "money_not_added", "money_crew",
  "money_policies", "money_clients", "money_invoices_sent", "money_invoices_to_me", "money_co_owners_owe_me", "money_i_owe_co_owners", "money_who_may_look", "money_books_i_may_look_at"];

await check("a member's download holds their own books and their barn's, with no code, card id or other person's id", async () => {
  const w = await world();
  await books(w.O, w.dash);
  await accountant(w.O, w.V);
  await me(w.O);
  const client = await put(`insert into horsegpt.money_clients (barn_id, name) values ($1, 'Pat Outside')`, [w.barn]);
  const crew = await put(`insert into horsegpt.money_crew (barn_id, name, pay_by, rate_cents) values ($1, 'Sam', 'day', 9000)`, [w.barn]);
  await db.query(`insert into horsegpt.money_work (crew_id, qty, rate_cents) values ($1, 2, 9000)`, [crew]);
  await db.query(`insert into horsegpt.barnledger_categories (category_key, label, kind, owner_id) values ($1, 'Clinics', 'expense', $2)`, [`m_${randomUUID()}`, w.O.id]);
  await db.query(`insert into horsegpt.money_skips (created_by, source_table, source_id) values ($1, 'entries', gen_random_uuid())`, [w.O.id]);
  const invoice = async (o) => {
    const { id } = await one(`select horsegpt.invoice_save(null, $1) id`, [JSON.stringify({ barn_id: w.barn, lines: [{ description: "Board", unit_cents: 10000, source_kind: "board" }], ...o })]);
    await db.query(`select horsegpt.invoice_send($1)`, [id]);
    return id;
  };
  const sent = await invoice({ client_user_id: w.C.id });
  await db.query(`select horsegpt.invoice_pay_add($1, 5000, current_date, 'check', 'slow payer')`, [sent]);
  await invoice({ client_id: client });
  await one(`select horsegpt.invoice_save(null, $1) id`, [JSON.stringify({ barn_id: w.barn, client_user_id: w.C.id, lines: [{ description: "Still a draft", unit_cents: 1, source_kind: "board" }] })]);
  await db.query(`select horsegpt.money_close(null, current_date - 40)`);
  await asOwner();
  await db.query(`insert into horsegpt.invoice_links (invoice_id, created_by, code_hash, ends_at) values ($1, $2, 'SECRET_CODE', now() + interval '1 day')`, [sent, w.O.id]);
  await db.query(`update horsegpt.invoice_payments set card_ref = 'SECRET_CARD' where invoice_id = $1`, [sent]);
  await db.query(`update horsegpt.money_shares set user_id = $1 where created_by = $2`, [w.C.id, w.O.id]);

  const o = await download(w.O);
  const empty = KEYS.filter((k) => !o[k]?.length);
  eq(empty, ["money_invoices_to_me", "money_i_owe_co_owners", "money_books_i_may_look_at"], "the owner's empty lists");
  const all = JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, o[k]])));
  for (const no of ["SECRET_CODE", "SECRET_CARD", "code_hash", w.C.id, w.V.id, w.M.id]) ok(!all.includes(no), `the owner's download holds ${no}`);
  ok(all.includes("slow payer"), "the barn's own note is in the barn owner's file");
  ok(o.accounts === undefined && Array.isArray(o.health_links) && Array.isArray(o.message_settings), "the other apps' lists are still there");

  const c = await download(w.C);
  eq(c.money_invoices_to_me.map((i) => [i.from, i.lines.length, i.payments.length]), [["Cedar Draw", 1, 1]], "the client's one sent invoice, not the draft");
  eq(c.money_i_owe_co_owners.length, 1, "and the part they owe");
  ok(!JSON.stringify(c).includes("slow payer") && !JSON.stringify(c).includes("SECRET"), "without the barn's note or a code");

  const v = await download(w.V);
  eq([v.money_books_i_may_look_at.length, v.money_spent.length, "label" in v.money_books_i_may_look_at[0]], [1, 0, false], "an accountant gets the row that says so, not the books");
  for (const who of [w.M, w.S, w.X]) {
    const x = await download(who);
    eq(KEYS.filter((k) => x[k]?.length), [], "a manager, a worker and a stranger get none of it");
  }
});

await finish();
