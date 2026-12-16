// Group E (race picks, cattle and stock, featured ads, business enquiries): row-level security and function tests,
// run AS the signed-in role ("authenticated" with a JWT subject), never as the service key. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_e.mjs   (needs the backend migrations + 20261216340000)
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
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
const asOwner = () => db.query("reset role");
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
async function member(first = "Test", last = "Rider") {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).rows[0].code;
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: first, last_name: last, residence_state: "TX", is_18_plus: true }]);
  return { id, email };
}
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const cnt = async (sql, p = []) => Number((await db.query(sql, p)).rows[0].n);
function eq(got, want, msg) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }

const TABLES = ["race_cards", "race_entries", "race_picks", "stock_animals", "stock_use_log", "stock_health_notes",
  "featured_kinds", "featured_placements", "business_enquiries"];

let raceNo = 0;
async function card(owner) {
  await as("authenticated", owner.id);
  const c = await one(`insert into horsegpt.race_cards (track, race_date, race_no, distance, surface) values ('Sample Downs', current_date, $1, '6 f', 'dirt') returning id`, [++raceNo]);
  const e = [];
  for (const [n, name] of [["1", "Sample Dancer"], ["2", "Sample Comet"], ["3", "Sample Dust"]]) {
    e.push((await one(`insert into horsegpt.race_entries (card_id, program_no, horse_name, jockey, trainer, morning_line) values ($1, $2, $3, 'Sample Jockey', 'Sample Trainer', '5-2') returning id`, [c.id, n, name])).id);
  }
  return { id: c.id, e };
}

await check("every new table has row-level security on and forced", async () => {
  await asOwner();
  const r = await rows(`select relname, relrowsecurity and relforcerowsecurity f from pg_class where relnamespace = 'horsegpt'::regnamespace and relname = any ($1)`, [TABLES]);
  eq(r.length, TABLES.length, "tables found");
  for (const t of r) ok(t.f, `${t.relname} not forced`);
});

await check("signed-out visitors read no table and run no function", async () => {
  await as("anon", null);
  for (const t of TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const f of ["horsegpt.featured_listings(null)", "horsegpt.featured_active('horse_sale')", "horsegpt.race_leaderboard_rows(90)",
    `horsegpt.race_card_picks('${randomUUID()}')`, `horsegpt.race_entry_form('${randomUUID()}')`,
    `horsegpt.featured_start('horse_sale', '${randomUUID()}', 7)`, "horsegpt.business_enquiry_create('x','other','{}',null,'xxxxxxxxxxxx')"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});

await check("race cards: members read; only the adder changes the card and entries; strangers can't", async () => {
  const A = await member(), B = await member();
  const c = await card(A);
  await as("authenticated", B.id);
  eq(await cnt(`select count(*) n from horsegpt.race_entries where card_id = $1`, [c.id]), 3, "member reads entries");
  await db.query(`update horsegpt.race_cards set track = 'Hacked' where id = $1`, [c.id]);
  await db.query(`update horsegpt.race_entries set horse_name = 'Hacked' where card_id = $1`, [c.id]);
  await mustFail(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, '9', 'X')`, [c.id], /row-level security/);
  await mustFail(`select horsegpt.race_card_results($1, $2)`, [c.id, JSON.stringify({ [c.e[0]]: 1 })], /only the member/);
  await asOwner();
  eq((await one(`select track from horsegpt.race_cards where id = $1`, [c.id])).track, "Sample Downs", "stranger update ignored");
  eq(await cnt(`select count(*) n from horsegpt.race_entries where horse_name = 'Hacked'`), 0, "stranger entry update ignored");
});

await check("picks: own pick only, only horses in that race, locked once official; leaderboard shows initials", async () => {
  const A = await member("Alpha", "Rider"), B = await member("Bravo", "Sample");
  const c = await card(A);
  const other = await card(B);
  await as("authenticated", B.id);
  await db.query(`insert into horsegpt.race_picks (card_id, win_entry, exacta_first, exacta_second, note) values ($1, $2, $2, $3, 'Likes the dirt')`, [c.id, c.e[0], c.e[1]]);
  await mustFail(`insert into horsegpt.race_picks (card_id, user_id, win_entry) values ($1, $2, $3)`, [c.id, A.id, c.e[1]], /row-level security/);
  await mustFail(`insert into horsegpt.race_picks (card_id, win_entry) values ($1, $2)`, [other.id, c.e[0]], /every pick must be a horse in this race/);
  await mustFail(`insert into horsegpt.race_picks (card_id, exacta_first, exacta_second) values ($1, $2, $2)`, [other.id, other.e[0]], /race_picks_exacta/);
  await as("authenticated", A.id);
  await db.query(`update horsegpt.race_picks set note = 'changed by A' where card_id = $1`, [c.id]);
  await db.query(`select horsegpt.race_card_results($1, $2)`, [c.id, JSON.stringify({ [c.e[0]]: 1, [c.e[1]]: 2, [c.e[2]]: 3 })]);
  await as("authenticated", B.id);
  const p = await rows(`select * from horsegpt.race_card_picks($1)`, [c.id]);
  eq(p.length, 1, "one pick"); eq(p[0].note, "Likes the dirt", "A could not change B's note"); eq(p[0].who.startsWith("B. S. · #"), true, "initials only");
  eq(p[0].is_me, true, "is_me");
  await mustFail(`update horsegpt.race_picks set note = 'too late' where card_id = $1`, [c.id], /row-level security/);
  eq((await one(`select note from horsegpt.race_picks where card_id = $1`, [c.id])).note, "Likes the dirt", "locked after official");
  const lb = await rows(`select * from horsegpt.race_leaderboard_rows(30)`);
  eq(lb.length, 1, "leaderboard row"); eq(lb[0].finish[c.e[0]], 1, "finish map");
});

await check("handicapping helper reads our own results for a horse of the same name", async () => {
  const A = await member();
  const c = await card(A);
  await asOwner();
  const ev = await one(`insert into horsegpt.events (owner_id, name, slug, kind, starts_on, status) values ($2, 'Sample Derby Day', $1, 'race', current_date - 30, 'draft') returning id`, [`sample-derby-${randomUUID().slice(0, 8)}`, A.id]);
  const cl = await one(`insert into horsegpt.classes (event_id, name, kind) values ($1, 'Sample Allowance', 'race') returning id`, [ev.id]);
  await db.query(`insert into horsegpt.results (event_id, class_id, place, horse_name, time_text, status) values ($1, $2, 2, 'SAMPLE DANCER', '1:11.2', 'official')`, [ev.id, cl.id]);
  await as("authenticated", A.id);
  const f = await rows(`select * from horsegpt.race_entry_form($1)`, [c.id]);
  eq(f.length, 1, "one past result"); eq(f[0].entry_id, c.e[0], "matched by name"); eq(f[0].place, 2, "place");
});

await check("stock: owner adds, logs use and health; strangers see and change nothing", async () => {
  const A = await member(), X = await member();
  await as("authenticated", A.id);
  const s = await one(`insert into horsegpt.stock_animals (tag, kind, use_for, sex, color) values ('A12', 'cattle', 'roping', 'steer', 'Brindle') returning id`);
  await db.query(`insert into horsegpt.stock_use_log (stock_id, used_on, runs, what) values ($1, current_date, 6, 'Practice')`, [s.id]);
  await db.query(`insert into horsegpt.stock_health_notes (stock_id, noted_on, note) values ($1, current_date, 'Horns wrapped')`, [s.id]);
  await mustFail(`insert into horsegpt.stock_animals (tag) values ('a12')`, [], /duplicate key/);
  await as("authenticated", X.id);
  for (const t of ["stock_animals", "stock_use_log", "stock_health_notes"]) eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `${t} leak`);
  await mustFail(`insert into horsegpt.stock_use_log (stock_id, used_on, runs) values ($1, current_date, 1)`, [s.id], /row-level security/);
  await mustFail(`insert into horsegpt.stock_health_notes (stock_id, noted_on, note) values ($1, current_date, 'x')`, [s.id], /row-level security/);
  await db.query(`update horsegpt.stock_animals set status = 'sold' where id = $1`, [s.id]);
  await db.query(`delete from horsegpt.stock_animals where id = $1`, [s.id]);
  await as("authenticated", A.id);
  eq((await one(`select status from horsegpt.stock_animals where id = $1`, [s.id])).status, "active", "stranger change ignored");
  await db.query(`update horsegpt.stock_animals set status = 'sold', status_on = current_date where id = $1`, [s.id]);
  await db.query(`delete from horsegpt.stock_animals where id = $1`, [s.id]);
  eq(await cnt(`select count(*) n from horsegpt.stock_use_log`), 0, "log removed with the animal");
});

await check("featured: only the owner of a for-sale listing starts one; paying needs the saved test session; featured sorts first; expiry", async () => {
  const A = await member(), X = await member();
  await as("authenticated", A.id);
  const h = await one(`insert into horsegpt.animals (name, sale_status) values ('Sample Sale Horse', 'for_sale') returning id`);
  const h2 = await one(`insert into horsegpt.animals (name, sale_status) values ('Sample Other Horse', 'for_lease') returning id`);
  const notSale = await one(`insert into horsegpt.animals (name) values ('Sample Keeper') returning id`);
  const s = await one(`insert into horsegpt.stock_animals (tag, for_sale) values ('S1', true) returning id`);
  await mustFail(`select * from horsegpt.featured_start('horse_sale', $1, 7)`, [notSale.id], /not yours or is not for sale/);
  await mustFail(`select * from horsegpt.featured_start('horse_sale', $1, 14)`, [h.id], /7 or 30/);
  await mustFail(`insert into horsegpt.featured_placements (kind, item_id, title, days, amount_cents, status, featured_from, featured_until) values ('horse_sale', $1, 'x', 7, 1, 'paid', now(), now() + interval '7 days')`, [h.id], /permission denied/);
  const p = await one(`select * from horsegpt.featured_start('horse_sale', $1, 7)`, [h.id]);
  eq([p.title, p.amount_cents, p.days], ["Sample Sale Horse", 500, 7], "pending placement");
  await mustFail(`select horsegpt.featured_confirm($1, 'cs_test_abcdefgh')`, [p.id], /does not match/);
  await db.query(`select horsegpt.featured_set_session($1, 'cs_test_abcdefgh')`, [p.id]);
  await as("authenticated", X.id);
  await mustFail(`select * from horsegpt.featured_start('horse_sale', $1, 7)`, [h.id], /not yours/);
  await mustFail(`select horsegpt.featured_confirm($1, 'cs_test_abcdefgh')`, [p.id], /no such payment/);
  eq(await cnt(`select count(*) n from horsegpt.featured_placements`), 0, "stranger sees no placements");
  await as("authenticated", A.id);
  await db.query(`select horsegpt.featured_confirm($1, 'cs_test_abcdefgh')`, [p.id]);
  const s2 = await one(`select * from horsegpt.featured_start('stock_sale', $1, 30)`, [s.id]);
  eq(s2.amount_cents, 1500, "30-day price");
  await as("authenticated", X.id);
  const list = await rows(`select * from horsegpt.featured_listings(null)`);
  eq(list[0].item_id, h.id, "featured first");
  ok(list.some((l) => l.item_id === h2.id) && list.some((l) => l.item_id === s.id), "other listings shown");
  eq(list.find((l) => l.item_id === s.id).featured_until, null, "unpaid not featured");
  eq((await rows(`select * from horsegpt.featured_active('horse_sale')`)).length, 1, "active list");
  await asOwner();
  await db.query(`update horsegpt.featured_placements set featured_from = now() - interval '9 days', featured_until = now() - interval '1 day' where id = $1`, [p.id]);
  await as("authenticated", X.id);
  eq((await rows(`select * from horsegpt.featured_active('horse_sale')`)).length, 0, "expired not featured");
  eq(await one(`select horsegpt.featured_expire() n`).then((r) => r.n), 1, "expire tidies one");
});

await check("business enquiries: saved with a support ticket; owner and admins read; only admins change status", async () => {
  const A = await member(), X = await member(), AD = await member();
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD.id]);
  await as("authenticated", A.id);
  const id = (await one(`select horsegpt.business_enquiry_create('Sample Breed Association', 'breed_registry', array['branded_app','registry_lookup'], '1000_10000', 'We would like our members to look up horses.') id`)).id;
  await mustFail(`select horsegpt.business_enquiry_create('X', 'nope', '{}', null, 'short')`, [], /check constraint/);
  const e = await one(`select status, support_ticket_id from horsegpt.business_enquiries where id = $1`, [id]);
  eq(e.status, "new", "new"); ok(e.support_ticket_id, "ticket made");
  eq(await cnt(`select count(*) n from horsegpt.support_tickets where id = $1`, [e.support_ticket_id]), 1, "member sees own ticket");
  await mustFail(`update horsegpt.business_enquiries set org_name = 'x' where id = $1`, [id], /permission denied/);
  await db.query(`update horsegpt.business_enquiries set status = 'closed' where id = $1`, [id]);
  await as("authenticated", X.id);
  eq(await cnt(`select count(*) n from horsegpt.business_enquiries`), 0, "stranger sees none");
  await as("authenticated", AD.id);
  eq((await one(`select status from horsegpt.business_enquiries where id = $1`, [id])).status, "new", "member could not change status");
  await db.query(`update horsegpt.business_enquiries set status = 'talking', admin_note = 'Called back' where id = $1`, [id]);
  eq((await one(`select status from horsegpt.business_enquiries where id = $1`, [id])).status, "talking", "admin changes status");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
