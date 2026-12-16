// Wave 2 group d (vet practice tools, barn invoices and online payments): row-level security checks, run AS the signed-in role
// ("authenticated" with a JWT subject), never as the service key. Each check runs in a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_w2d.mjs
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
async function asOwner() {
  await db.query("reset role");
}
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
async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "TX", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member() {
  const email = `${randomUUID()}@example.test`;
  return { id: await signUp(await makeInvite(email), email), email };
}

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const cnt = async (sql, p = []) => Number((await db.query(sql, p)).rows[0].n);
function eq(got, want, msg) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}

// Invite `who` (by email) as `inviter`, then accept as `who`.
async function join(inviter, who, o) {
  await as("authenticated", inviter.id);
  const inv = await one(
    `select * from horsegpt.care_invite_create(p_email => $1, p_role => $2, p_barn => $3, p_animal => $4,
       p_can_see_health => $5, p_can_see_money => $6, p_can_edit => $7, p_all_horses => $8, p_horse_ids => $9::uuid[])`,
    [who.email, o.role, o.barn ?? null, o.animal ?? null, o.health ?? true, o.money ?? false, o.edit ?? false, o.all ?? true, o.horses ?? []]);
  await as("authenticated", who.id);
  await db.query(`select horsegpt.care_invite_accept($1)`, [inv.code]);
  return inv;
}

// O owns the barn Cedar Draw and bills a client. C is a client at the barn and owns the horse Rio, who lives there on a board plan.
// V is a vet: C shared Rio with V (can edit) and listed V under "my pros". W is a vet C shared Rio with read-only.
// L is a vet C only listed under "my pros" (no share). X is a stranger. V runs a practice page (a business) and bills C from it.
async function world() {
  await asOwner();
  const [O, C, V, W, L, X] = [await member(), await member(), await member(), await member(), await member(), await member()];
  await as("authenticated", O.id);
  const barn = (await one(`insert into horsegpt.profiles (kind, slug, name, visibility) values ('farm', $1, 'Cedar Draw', 'private') returning id`, ["cedar-" + randomUUID().slice(0, 8)])).id;
  await join(O, C, { role: "client", barn });
  await as("authenticated", C.id);
  const rio = (await one(`insert into horsegpt.animals (name, barn_name, visibility) values ('RIO GRANDE JET', 'Rio', 'private') returning id`)).id;
  await db.query(`insert into horsegpt.barn_horses (barn_id, animal_id, client_user_id, billpayer_user_id) values ($1, $2, $3, $3)`, [barn, rio, C.id]);
  await join(C, V, { role: "vet", animal: rio, health: true, edit: true });
  await join(C, W, { role: "vet", animal: rio, health: true, edit: false });
  await as("authenticated", C.id);
  const pro = async (who) => (await one(`insert into horsegpt.providers (kind, name, member_user_id) values ('vet', 'Sample Vet', $1) returning id`, [who.id])).id;
  const proV = await pro(V), proL = await pro(L);
  await db.query(`insert into horsegpt.provider_horses (provider_id, animal_id) values ($1, $3), ($2, $3)`, [proV, proL, rio]);
  await as("authenticated", O.id);
  await db.query(`insert into horsegpt.board_plans (barn_id, animal_id, client_user_id, description, monthly_cents) values ($1, $2, $3, 'Monthly board', 65000)`, [barn, rio, C.id]);
  await as("authenticated", V.id);
  const practice = (await one(`insert into horsegpt.profiles (kind, slug, name, visibility) values ('business', $1, 'Sample Equine Vets', 'private') returning id`, ["vets-" + randomUUID().slice(0, 8)])).id;
  return { O, C, V, W, L, X, barn, rio, practice, proV, proL };
}
const addRecord = (animal, p = {}) => one(`select horsegpt.care_record_add(p_animal => $1, p_area => 'health', p_kind => $2, p_details => $3::jsonb, p_title => $4, p_provider => $5) r`,
  [animal, p.kind ?? "vet_visit", JSON.stringify(p.details ?? { findings: "sound" }), p.title ?? "Exam", p.provider ?? null]);

await check("vet: sees the horse shared with them, logs an exam as a care record in health, and the owner sees it", async () => {
  const w = await world();
  await as("authenticated", w.V.id);
  const mine = await rows(`select animal_id, name, is_mine, access from horsegpt.my_care_horses()`);
  eq(mine.map((r) => [r.animal_id, r.is_mine, r.access]), [[w.rio, false, "edit"]], "vet patients");
  eq(await cnt(`select count(*) n from horsegpt.horse_shares where user_id = $1 and role = 'vet' and can_edit`, [w.V.id]), 1, "my share");
  const rec = (await addRecord(w.rio, { provider: w.proV, title: "Exam: lameness work-up" })).r;
  ok(rec.record_id, "record id");
  const medicine = (await addRecord(w.rio, { kind: "medication_dose", title: "Medicine: Bute paste", details: { product: "Bute paste", dose: "1 g", app_kind: "medication" } })).r;
  ok(medicine.record_id, "medicine record");
  eq(await cnt(`select count(*) n from horsegpt.care_records where created_by = $1 and area_code = 'health'`, [w.V.id]), 2, "vet's own records");
  const p = await rows(`select id, member_user_id from horsegpt.providers`);
  eq(p.map((r) => r.id), [w.proV], "vet reads only the pro row that names them");
  await as("authenticated", w.C.id);
  const seen = await rows(`select title, provider_id, created_by from horsegpt.care_records where animal_id = $1 order by created_at`, [w.rio]);
  eq(seen.map((r) => r.title), ["Exam: lameness work-up", "Medicine: Bute paste"], "owner sees the vet's records");
  eq(seen[0].provider_id, w.proV, "record tied to the owner's pro row");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records`), 0, "stranger sees records");
  await mustFail(`select horsegpt.care_record_add(p_animal => $1, p_area => 'health', p_kind => 'vet_visit')`, [w.rio], /row-level security/);
});

await check("vet: a read-only share can read the history but not add; a wrong record kind is refused; other horses stay closed", async () => {
  const w = await world();
  await as("authenticated", w.C.id);
  const other = (await one(`insert into horsegpt.animals (name, visibility) values ('SECOND HORSE', 'private') returning id`)).id;
  await as("authenticated", w.V.id);
  await mustFail(`select horsegpt.care_record_add(p_animal => $1, p_area => 'health', p_kind => 'vet_visit')`, [other], /row-level security/);
  await mustFail(`select horsegpt.care_record_add(p_animal => $1, p_area => 'health', p_kind => 'not_a_kind')`, [w.rio], /HG_BAD_KIND/);
  await addRecord(w.rio);
  await as("authenticated", w.W.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records where animal_id = $1`, [w.rio]), 1, "read-only vet reads");
  await mustFail(`select horsegpt.care_record_add(p_animal => $1, p_area => 'health', p_kind => 'vet_visit')`, [w.rio], /row-level security/);
  eq((await rows(`select access from horsegpt.my_care_horses()`)).map((r) => r.access), ["view"], "read-only access word");
});

await check("vet: a pro list entry without a share gives the vet nothing (linking a horse does not share it)", async () => {
  const w = await world();
  await as("authenticated", w.C.id);
  await addRecord(w.rio);
  await as("authenticated", w.L.id);
  eq(await cnt(`select count(*) n from horsegpt.my_care_horses()`), 0, "listed-only vet sees a horse");
  eq(await cnt(`select count(*) n from horsegpt.care_records`), 0, "listed-only vet reads records");
  eq(await cnt(`select count(*) n from horsegpt.provider_horses`), 0, "listed-only vet reads the horse link");
  eq(await cnt(`select count(*) n from horsegpt.providers where member_user_id = $1`, [w.L.id]), 1, "listed-only vet reads the row that names them");
  await mustFail(`select horsegpt.care_record_add(p_animal => $1, p_area => 'health', p_kind => 'vet_visit')`, [w.rio], /row-level security/);
});

await check("vet billing: bills from their own practice page, the owner joins as a client first, lines tie to the care record", async () => {
  const w = await world();
  await as("authenticated", w.V.id);
  const rec = (await addRecord(w.rio, { provider: w.proV })).r.record_id;
  await mustFail(`insert into horsegpt.client_invoices (barn_id, client_user_id) values ($1, $2)`, [w.practice, w.C.id], /HG_NOT_ON_TEAM/);
  await mustFail(`insert into horsegpt.client_invoices (barn_id, client_user_id) values ($1, $2)`, [w.barn, w.C.id], /row-level security/);
  await join(w.V, w.C, { role: "client", barn: w.practice });
  await as("authenticated", w.V.id);
  eq((await rows(`select barn_id, my_role, can_see_money from horsegpt.my_barns()`)).map((r) => [r.barn_id, r.my_role, r.can_see_money]), [[w.practice, "owner", true]], "vet's practice page");
  const inv = (await one(`insert into horsegpt.client_invoices (barn_id, client_user_id, period_start, period_end, due_on) values ($1, $2, current_date, current_date, current_date + 30) returning id`, [w.practice, w.C.id])).id;
  await db.query(`insert into horsegpt.invoice_lines (invoice_id, animal_id, description, qty, unit_cents, source_kind, care_record_id) values ($1, $2, 'Exam (today)', 1, 8500, 'care', $3)`, [inv, w.rio, rec]);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_invoices where barn_id = $1`, [w.practice]), 0, "owner sees a draft");
  await as("authenticated", w.V.id);
  await db.query(`select horsegpt.invoice_send($1)`, [inv]);
  await as("authenticated", w.C.id);
  const got = await rows(`select i.status, l.amount_cents, l.source_kind, l.care_record_id from horsegpt.client_invoices i join horsegpt.invoice_lines l on l.invoice_id = i.id where i.barn_id = $1`, [w.practice]);
  eq(got.map((r) => [r.status, String(r.amount_cents), r.source_kind, r.care_record_id]), [["sent", "8500", "care", rec]], "owner sees the sent bill and its line");
  eq((await db.query(`update horsegpt.client_invoices set status = 'paid' where id = $1`, [inv])).rowCount, 0, "client marked own bill paid");
  await mustFail(`select horsegpt.invoice_mark_paid($1)`, [inv], /HG_NOT_ALLOWED/);
  for (const who of [w.W, w.X, w.O]) {
    await as("authenticated", who.id);
    eq(await cnt(`select count(*) n from horsegpt.client_invoices where id = $1`, [inv]), 0, "invoice leak");
    eq(await cnt(`select count(*) n from horsegpt.invoice_lines where invoice_id = $1`, [inv]), 0, "line leak");
  }
  await as("authenticated", w.V.id);
  await db.query(`select horsegpt.invoice_mark_paid($1, current_date)`, [inv]);
  eq((await one(`select status from horsegpt.client_invoices where id = $1`, [inv])).status, "paid", "vet marks cash paid");
});

await check("barn invoices: board plan + billable expense become one draft; send; client sees only the sent one; mark paid (cash)", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`insert into horsegpt.expenses (barn_id, animal_id, kind, amount_cents, billable_to_client, vendor) values ($1, $2, 'farrier', 5000, true, 'Sample Farrier')`, [w.barn, w.rio]);
  eq((await one(`select horsegpt.board_billing_run($1) n`, [w.barn])).n, 1, "invoices made");
  const inv = await one(`select id, status from horsegpt.client_invoices where barn_id = $1`, [w.barn]);
  eq(inv.status, "draft", "starts as a draft");
  const lines = await rows(`select source_kind, amount_cents from horsegpt.invoice_lines where invoice_id = $1 order by source_kind`, [inv.id]);
  eq(lines.map((l) => [l.source_kind, String(l.amount_cents)]), [["board", "65000"], ["expense", "5000"]], "lines");
  eq((await one(`select horsegpt.board_billing_run($1) n`, [w.barn])).n, 1, "second run touches the same draft");
  eq(await cnt(`select count(*) n from horsegpt.invoice_lines where invoice_id = $1`, [inv.id]), 2, "no duplicate lines on a re-run");
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_invoices`), 0, "client sees a draft");
  await mustFail(`select horsegpt.invoice_send($1)`, [inv.id], /HG_NOT_ALLOWED/);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.invoice_send($1, current_date + 10)`, [inv.id]);
  await mustFail(`select horsegpt.invoice_send($1)`, [inv.id], /HG_NOT_DRAFT/);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_invoices where status = 'sent'`), 1, "client sees the sent invoice");
  eq(await cnt(`select count(*) n from horsegpt.invoice_lines`), 2, "client sees the lines");
  eq((await db.query(`update horsegpt.client_invoices set status = 'paid' where id = $1`, [inv.id])).rowCount, 0, "client marked own invoice paid");
  await mustFail(`insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'discount', -65000)`, [inv.id], /row-level security/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.client_invoices`), 0, "stranger sees invoices");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.invoice_mark_paid($1, current_date)`, [inv.id]);
  const p = await one(`select status, paid_on from horsegpt.client_invoices where id = $1`, [inv.id]);
  eq([p.status, !!p.paid_on], ["paid", true], "cash paid");
});

await check("webhook door: the service role marks a sent invoice paid once; a repeat touches nothing; a repeat is never a second payment", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.board_billing_run($1)`, [w.barn]);
  const inv = (await one(`select id from horsegpt.client_invoices where barn_id = $1`, [w.barn])).id;
  await db.query(`select horsegpt.invoice_send($1, current_date + 10)`, [inv]);
  await asOwner();
  await db.query(`set local role service_role`);
  const total = (await one(`select sum(amount_cents) t from horsegpt.invoice_lines where invoice_id = $1`, [inv])).t;
  eq(String(total), "65000", "total the webhook compares with Stripe's amount");
  const pay = () => db.query(`update horsegpt.client_invoices set status = 'paid', paid_on = current_date where id = $1 and status in ('sent', 'overdue') returning id`, [inv]);
  eq((await pay()).rowCount, 1, "first delivery pays");
  eq((await pay()).rowCount, 0, "second delivery changes nothing");
  await db.query(`reset role`);
  await as("authenticated", w.O.id);
  eq((await one(`select status from horsegpt.client_invoices where id = $1`, [inv])).status, "paid", "paid");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
