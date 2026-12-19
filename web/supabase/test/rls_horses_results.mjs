// Row-level security and RPC tests for 20261216120000_horsegpt_horses_results.sql, run AS the signed-in role
// ("authenticated" with a JWT subject), as "anon", and as "service_role" for the server-only functions.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horses_results.mjs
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
  await db.query(`select set_config('request.jwt.claims', '', true)`);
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
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const n = async (sql, params = []) => Number((await db.query(sql, params)).rows[0].n);
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function makeInvite(email) {
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
// All setup helpers run as the table owner and return to the owner role.
async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const id = randomUUID();
  const meta = { invite_code: await makeInvite(email), first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
async function producer() {
  const id = await member();
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Test Barrel Co', 'approved')`, [id]);
  return id;
}
async function horse(owner, opts = {}) {
  await as("authenticated", owner);
  const r = await one(
    `insert into horsegpt.animals (name, visibility, sex) values ($1, $2, $3) returning id`,
    [opts.name || "Dash " + randomUUID().slice(0, 6), opts.visibility || "members", opts.sex || null]);
  await asOwner();
  return r.id;
}
async function riderPage(owner, opts = {}) {
  await as("authenticated", owner);
  const slug = opts.minor ? `rider-${randomUUID().replace(/-/g, "").slice(0, 10)}` : `rider-page-${randomUUID().slice(0, 8)}`;
  const r = await one(
    `insert into horsegpt.profiles (kind, slug, name, is_minor, visibility) values ('rider', $1, $2, $3, $4) returning id`,
    [slug, opts.minor ? "J. D." : opts.name || "Pat Rider", !!opts.minor, opts.visibility || "members"]);
  await asOwner();
  return r.id;
}
// An event owned by a producer, published, with one open class.
async function event(owner, opts = {}) {
  await as("authenticated", owner);
  const e = await one(
    `insert into horsegpt.events (name, slug, starts_on, status, kind, state, lat, lng, entries_close_at)
     values ($1, $2, $3, $4, 'jackpot', 'TX', 32.7, -97.3, $5) returning id`,
    [opts.name || "Winter Jackpot", `ev-${randomUUID().slice(0, 8)}`, opts.starts_on || "2027-01-09", opts.status || "published",
     opts.close || null]);
  const c = await one(
    `insert into horsegpt.classes (event_id, name, discipline, kind, division_count, entry_fee_cents, office_fee_cents,
       show_on_horsegpt, let_ai_use, max_horses_per_rider)
     values ($1, 'Open 4D', 'barrels', '4d', 4, 10000, 2000, $2, $3, $4) returning id`,
    [e.id, opts.show !== false, opts.ai !== false, opts.maxHorses || null]);
  await asOwner();
  return { event: e.id, cls: c.id };
}
async function enter(uid, ev, extra = {}) {
  await as("authenticated", uid);
  const r = await one(
    `insert into horsegpt.entries (event_id, class_id, animal_id, rider_profile_id, rider_name, horse_name)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [ev.event, ev.cls, extra.animal || null, extra.rider || null, extra.riderName || "Rider " + uid.slice(0, 4), extra.horseName || "Horse"]);
  await asOwner();
  return r.id;
}

const NEW_TABLES = ["horse_links", "animal_ties", "animal_transfers", "animal_photos", "animal_parentage", "pedigree_notes",
  "horse_revisions", "data_fixes", "stallion_details", "breedings", "planned_crosses", "bloodline_watches", "programs",
  "program_deadlines", "program_enrollments", "data_sources", "suppressions", "sale_results", "sale_notes",
  "producer_applications", "events", "event_staff", "classes", "class_divisions", "event_extras", "entries", "entry_extras",
  "stall_bookings", "event_schedule", "event_updates", "event_sponsors", "volunteer_shifts", "event_rsvps", "event_sanctions",
  "office_ledger", "result_column_maps", "result_uploads", "result_upload_rows", "results", "result_payouts", "standings",
  "app_runs", "rider_claims", "watches", "show_day_plans", "share_links"];

// ---------------------------------------------------------------------------
await check("anon: every new table, lockbox table and function is closed", async () => {
  await as("anon", null);
  for (const t of NEW_TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const t of ["animal_identifiers", "transfer_codes", "upload_rights_tokens"])
    await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  for (const f of ["select * from horsegpt.my_horses()", "select * from horsegpt.event_search()",
    "select horsegpt.public_event_page('x')", "select * from horsegpt.share_link_resolve('x')",
    "select horsegpt.confirm_upload_rights('x', 'Name')", "select * from horsegpt.leaderboard()",
    "select horsegpt.tie_add(gen_random_uuid(), 'rider')", "select horsegpt.publish_due_uploads()"])
    await mustFail(f, [], /permission denied/);
});

await check("signed-in members cannot reach the lockbox or server-only functions", async () => {
  const a = await member();
  await as("authenticated", a);
  for (const t of ["animal_identifiers", "transfer_codes", "upload_rights_tokens"])
    await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  for (const f of ["select horsegpt.public_event_page('x')", "select * from horsegpt.share_link_resolve('x')",
    "select horsegpt.confirm_upload_rights('x', 'Name')", "select horsegpt.publish_due_uploads()",
    "select * from horsegpt.results_alert_targets(gen_random_uuid())", "select * from horsegpt.watchers_for('event','x','results')",
    "select horsegpt.public_horse_results(gen_random_uuid())", "select * from horsegpt.bloodline_watchers('{}','{}','for_sale')",
    "select horsegpt._publish_upload(gen_random_uuid(), null, false)", "select horsegpt._animal_do_transfer(gen_random_uuid(), gen_random_uuid(), null, null)"])
    await mustFail(f, [], /permission denied/);
  for (const t of ["results", "result_payouts", "animal_ties", "animal_transfers", "horse_revisions", "share_links"])
    await mustFail(`insert into horsegpt.${t} default values`, [], /permission denied/);
});

// ---------------------------------------------------------------------------
// Horses
// ---------------------------------------------------------------------------
await check("animals: new horse gets an owner tie; 'team' horses show to tied people only; 'private' to the owner only", async () => {
  const a = await member(), b = await member(), c = await member();
  const team = await horse(a, { visibility: "team" });
  const priv = await horse(a, { visibility: "private" });
  const tie = await one(`select role, permission, status from horsegpt.animal_ties where animal_id = $1`, [team]);
  expect(tie.role === "owner" && tie.permission === "manage" && tie.status === "active", "owner tie missing");
  await as("authenticated", a);
  const t1 = await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [team, b]);
  const t2 = await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [priv, b]);
  await as("authenticated", b);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t1.id]);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t2.id]);
  expect(await n(`select count(*) n from horsegpt.animals where id = $1`, [team]) === 1, "tied trainer cannot see team horse");
  expect(await n(`select count(*) n from horsegpt.animals where id = $1`, [priv]) === 0, "tied trainer sees private horse");
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.animals where id in ($1, $2)`, [team, priv]) === 0, "stranger sees team/private horse");
});

await check("animals: editors (edit permission) change facts but not owner, visibility or sale status; history logs every change", async () => {
  const a = await member(), b = await member(), c = await member();
  const h = await horse(a);
  await as("authenticated", a);
  const t = await one(`select horsegpt.tie_add($1, 'trainer', $2, null, 'edit') id`, [h, b]);
  await as("authenticated", c);
  const u0 = await db.query(`update horsegpt.animals set markings = 'hack' where id = $1`, [h]);
  expect(u0.rowCount === 0, "stranger edited a horse");
  await as("authenticated", b);
  const u1 = await db.query(`update horsegpt.animals set markings = 'star' where id = $1`, [h]);
  expect(u1.rowCount === 0, "pending tie gave edit rights");
  await db.query(`select horsegpt.tie_respond($1, true)`, [t.id]);
  await db.query(`update horsegpt.animals set markings = 'star, snip', jobs = '{competing}' where id = $1`, [h]);
  await mustFail(`update horsegpt.animals set visibility = 'private' where id = $1`, [h], /HG_OWNER_ONLY/);
  await mustFail(`update horsegpt.animals set sale_status = 'for_sale' where id = $1`, [h], /HG_OWNER_ONLY/);
  await as("authenticated", a);
  await mustFail(`update horsegpt.animals set owner_id = $2 where id = $1`, [h, b], /HG_USE_TRANSFER/);
  await db.query(`update horsegpt.animals set sale_status = 'for_sale', visibility = 'team' where id = $1`, [h]);
  const rev = await q(`select field, new_value, changed_by from horsegpt.horse_revisions where animal_id = $1 order by id`, [h]);
  const fields = rev.map((r) => r.field).join(",");
  expect(fields.includes("markings") && fields.includes("jobs") && fields.includes("sale_status"), "history missing: " + fields);
  expect(rev.find((r) => r.field === "markings").changed_by === b, "history lost who changed it");
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.horse_revisions where animal_id = $1`, [h]) === 0, "stranger reads history of a team horse");
});

await check("horse_add_from_registry: links, syncs registry_ref, refuses a second owner, ties other roles; registry_link_lookup", async () => {
  const a = await member(), b = await member();
  await as("authenticated", a);
  const id = (await one(`select horsegpt.horse_add_from_registry('REG-1001', 'SAMPLE BRISK ARROW', 'owner', 'Quarter Horse', 'mare', 'sorrel', 2010) id`)).id;
  const row = await one(`select registry_ref, owner_id from horsegpt.animals where id = $1`, [id]);
  expect(row.registry_ref === "REG-1001" && row.owner_id === a, "registry link not saved");
  await db.query(`insert into horsegpt.horse_links (animal_id, registry_horse_id) values ($1, 'REG-1001-DUP')`, [id]);
  expect(await n(`select count(*) n from horsegpt.horse_links where animal_id = $1`, [id]) === 2, "duplicate registry row not listed");
  await as("authenticated", b);
  await mustFail(`select horsegpt.horse_add_from_registry('REG-1001', 'X')`, [], /HG_ALREADY_LINKED/);
  await mustFail(`insert into horsegpt.horse_links (animal_id, registry_horse_id) values ($1, 'REG-9')`, [id], /row-level security/);
  const again = (await one(`select horsegpt.horse_add_from_registry('REG-1001', 'X', 'rider') id`)).id;
  expect(again === id, "rider tie not put on the existing page");
  const t = await one(`select status, role from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2`, [id, b]);
  expect(t.status === "pending" && t.role === "rider", "rider tie request missing");
  const lk = await q(`select * from horsegpt.registry_link_lookup(array['REG-1001','NOPE'])`);
  expect(lk.length === 1 && lk[0].animal_id === id, "lookup wrong");
  await mustFail(`select horsegpt.horse_add_from_registry('', 'X')`, [], /HG_BAD_INPUT/);
});

await check("ties: managers tie people, people ask to be tied, private ties stay with the two sides; end and permission rules", async () => {
  const a = await member(), b = await member(), c = await member(), d = await member();
  const h = await horse(a);
  await as("authenticated", c);
  await mustFail(`select horsegpt.tie_add($1, 'rider', $2)`, [h, b], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.tie_add($1, 'owner', $2)`, [h, c], /HG_BAD_ROLE/);
  const req = (await one(`select horsegpt.tie_add($1, 'rider', $2, null, 'manage') id`, [h, c])).id; // self request: view only
  await mustFail(`select horsegpt.tie_respond($1, true)`, [req], /HG_NOT_ALLOWED/);
  await as("authenticated", a);
  await db.query(`select horsegpt.tie_respond($1, true)`, [req]);
  const r = await one(`select status, permission from horsegpt.animal_ties where id = $1`, [req]);
  expect(r.status === "active" && r.permission === "view", "self request not approved as view");
  const priv = (await one(`select horsegpt.tie_add($1, 'lessee', $2, null, 'edit', null, 'private') id`, [h, b])).id;
  await as("authenticated", d);
  expect(await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [priv]) === 0, "member sees private tie");
  expect(await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [req]) === 1, "member cannot see public active tie");
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [priv]) === 1, "tied person cannot see own pending tie");
  await db.query(`select horsegpt.tie_respond($1, true)`, [priv]);
  await mustFail(`select horsegpt.tie_set_permission($1, 'manage')`, [priv], /HG_NOT_ALLOWED/);
  await as("authenticated", a);
  await db.query(`select horsegpt.tie_set_permission($1, 'manage')`, [priv]);
  await as("authenticated", b);
  const t3 = (await one(`select horsegpt.tie_add($1, 'trainer', $2, null, 'edit') id`, [h, d])).id;
  await mustFail(`select horsegpt.tie_add($1, 'trainer', $2, null, 'manage')`, [h, d], /HG_OWNER_ONLY/);
  await as("authenticated", d);
  await db.query(`select horsegpt.tie_end($1)`, [t3]);
  expect((await one(`select status from horsegpt.animal_ties where id = $1`, [t3])).status === "declined", "pending tie not declined on end");
  await as("authenticated", a);
  const own = (await one(`select id from horsegpt.animal_ties where animal_id = $1 and role = 'owner'`, [h])).id;
  await mustFail(`select horsegpt.tie_end($1)`, [own], /HG_USE_TRANSFER/);
  await db.query(`select horsegpt.tie_end($1)`, [req]);
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.my_horses() where id = $1`, [h]) === 0, "ended tie still lists the horse");
});

await check("tie to a page: the page owner accepts; profile_horses lists the horse on the farm page", async () => {
  const a = await member(), f = await member();
  const h = await horse(a);
  await as("authenticated", f);
  const farm = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', 'cedar-draw', 'Cedar Draw') returning id`)).id;
  await as("authenticated", a);
  const t = (await one(`select horsegpt.tie_add($1, 'standing_location', null, $2) id`, [h, farm])).id;
  await mustFail(`select horsegpt.tie_respond($1, true)`, [t], /HG_NOT_ALLOWED/);
  await as("authenticated", f);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  const rows = await q(`select * from horsegpt.profile_horses($1)`, [farm]);
  expect(rows.length === 1 && rows[0].role === "standing_location", "farm page does not list the horse");
});

await check("transfer: owner offers, buyer accepts; seller keeps a dated 'owned until' tie and loses edit rights", async () => {
  const s = await member(), buyer = await member(), x = await member();
  const h = await horse(s);
  await as("authenticated", x);
  await mustFail(`select * from horsegpt.animal_transfer_offer($1, $2)`, [h, x], /HG_OWNER_ONLY/);
  await as("authenticated", s);
  const off = await one(`select * from horsegpt.animal_transfer_offer($1, $2, current_date + 1, 'sold at the sale')`, [h, buyer]);
  expect(off.code === null, "named offer should not make a code");
  await as("authenticated", x);
  await mustFail(`select horsegpt.animal_transfer_respond($1, true)`, [off.transfer_id], /HG_NOT_ALLOWED/);
  expect(await n(`select count(*) n from horsegpt.animal_transfers`) === 0, "outsider sees transfers");
  await as("authenticated", buyer);
  await db.query(`select horsegpt.animal_transfer_respond($1, true)`, [off.transfer_id]);
  await asOwner();
  expect((await one(`select owner_id from horsegpt.animals where id = $1`, [h])).owner_id === buyer, "owner not moved");
  const old = await one(`select status, end_date::text e from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2 and role = 'owner'`, [h, s]);
  const tomorrow = (await one(`select (current_date + 1)::text d`)).d;
  expect(old.status === "ended" && old.e === tomorrow, "seller 'owned until' tie wrong: " + JSON.stringify(old));
  await as("authenticated", s);
  const up = await db.query(`update horsegpt.animals set markings = 'x' where id = $1`, [h]);
  expect(up.rowCount === 0, "seller can still edit");
  const ties = await q(`select role, status from horsegpt.animal_ties where animal_id = $1 order by created_at`, [h]);
  expect(ties.length === 2, "ownership history not visible to members: " + JSON.stringify(ties));
  const hist = await q(`select field from horsegpt.horse_revisions where animal_id = $1 and source = 'transfer'`, [h]);
  expect(hist.some((r) => r.field === "owner_id"), "transfer not in history");
});

await check("transfer by one-time code; claims with proof: owner declines, admin approves; append-only", async () => {
  const s = await member(), buyer = await member(), claimer = await member(), boss = await admin();
  const h = await horse(s);
  await as("authenticated", s);
  const off = await one(`select * from horsegpt.animal_transfer_offer($1)`, [h]);
  expect(/^[A-Za-z0-9_-]{16}$/.test(off.code), "no code");
  await as("authenticated", buyer);
  await mustFail(`select horsegpt.animal_claim_with_code('wrong-code-123')`, [], /HG_BAD_CODE/);
  expect((await one(`select horsegpt.animal_claim_with_code($1) id`, [off.code])).id === h, "code did not move the horse");
  await mustFail(`select horsegpt.animal_claim_with_code($1)`, [off.code], /HG_BAD_CODE/);
  await as("authenticated", claimer);
  await mustFail(`select horsegpt.animal_claim($1)`, [h], /HG_PROOF_NEEDED/);
  await mustFail(`select horsegpt.animal_claim($1, $2)`, [h, `${buyer}/papers.jpg`], /HG_BAD_PROOF/);
  const c1 = (await one(`select horsegpt.animal_claim($1, $2, null, 'my papers') id`, [h, `${claimer}/papers.jpg`])).id;
  await mustFail(`update horsegpt.animal_transfers set status = 'approved' where id = $1`, [c1], /permission denied/);
  await as("authenticated", buyer);
  await db.query(`select horsegpt.animal_transfer_respond($1, false, 'not yours')`, [c1]);
  await as("authenticated", claimer);
  const c2 = (await one(`select horsegpt.animal_claim($1, $2) id`, [h, `${claimer}/papers2.jpg`])).id;
  await mustFail(`select horsegpt.admin_decide_claim($1, true)`, [c2], /Only an admin/);
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_decide_claim($1, true, 'papers match')`, [c2]);
  expect((await one(`select owner_id from horsegpt.animals where id = $1`, [h])).owner_id === claimer, "admin approval did not move the horse");
  await as("authenticated", claimer);
  const c3 = await one(`select * from horsegpt.animal_transfer_offer($1, $2)`, [h, buyer]);
  await db.query(`select horsegpt.animal_transfer_cancel($1)`, [c3.transfer_id]);
  await mustFail(`select horsegpt.animal_transfer_cancel($1)`, [c3.transfer_id], /HG_NOT_PENDING/);
});

await check("animal_photos: editors and media managers add photos in their own folder; members see them; strangers cannot add", async () => {
  const a = await member(), m = await member(), x = await member();
  const h = await horse(a);
  const hp = await horse(a, { visibility: "private" });
  await as("authenticated", a);
  await db.query(`insert into horsegpt.animal_photos (animal_id, path, is_cover) values ($1, $2, true)`, [h, `${a}/dash.jpg`]);
  await db.query(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2)`, [hp, `${a}/secret.jpg`]);
  await mustFail(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2)`, [h, `${x}/dash.jpg`], /animal_photos_own_folder/);
  const t = (await one(`select horsegpt.tie_add($1, 'media_manager', $2) id`, [h, m])).id;
  await as("authenticated", m);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  await db.query(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2)`, [h, `${m}/side.jpg`]);
  await as("authenticated", x);
  await mustFail(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2)`, [h, `${x}/x.jpg`], /row-level security/);
  expect(await n(`select count(*) n from horsegpt.animal_photos where animal_id = $1`, [h]) === 2, "members cannot see photos");
  expect(await n(`select count(*) n from horsegpt.animal_photos where animal_id = $1`, [hp]) === 0, "private horse photos leak");
  const d = await db.query(`delete from horsegpt.animal_photos where animal_id = $1`, [h]);
  expect(d.rowCount === 0, "stranger deleted photos");
});

await check("identifiers: microchip private to editors, registration shown to members, lookup by number never returns the number", async () => {
  const a = await member(), b = await member();
  const h = await horse(a, { name: "Chip Horse" });
  await as("authenticated", a);
  await db.query(`select horsegpt.animal_identifier_add($1, 'microchip', '985 112 003 456 789')`, [h]);
  await db.query(`select horsegpt.animal_identifier_add($1, 'registration', 'AQHA-5551234', 'AQHA')`, [h]);
  expect((await q(`select * from horsegpt.animal_identifiers($1)`, [h])).length === 2, "owner cannot read numbers");
  await as("authenticated", b);
  await mustFail(`select horsegpt.animal_identifier_add($1, 'microchip', '123456')`, [h], /HG_NOT_ALLOWED/);
  const seen = await q(`select kind from horsegpt.animal_identifiers($1)`, [h]);
  expect(seen.length === 1 && seen[0].kind === "registration", "member sees microchip");
  const found = await q(`select * from horsegpt.animal_find_by_number('985112003456789')`);
  expect(found.length === 1 && found[0].animal_id === h && !("value" in found[0]), "lookup by chip failed");
  expect((await q(`select * from horsegpt.animal_find_by_number('12')`)).length === 0, "short lookups allowed");
  const id = (await asOwner(), await one(`select id from horsegpt_lockbox.animal_identifiers where kind = 'microchip'`)).id;
  await as("authenticated", b);
  await mustFail(`select horsegpt.animal_identifier_remove($1)`, [id], /HG_NOT_ALLOWED/);
  await as("authenticated", a);
  await db.query(`select horsegpt.animal_identifier_remove($1)`, [id]);
});

await check("parentage and pedigree notes: editors add sire/dam; notes private or shared; blocked authors hidden", async () => {
  const a = await member(), b = await member(), c = await member();
  const h = await horse(a);
  await as("authenticated", a);
  await db.query(`insert into horsegpt.animal_parentage (animal_id, side, parent_name, source, source_ref) values ($1, 'dam', 'Lacey Doc', 'web', 'https://example.test/lacey')`, [h]);
  await db.query(`insert into horsegpt.pedigree_notes (animal_id, body) values ($1, 'private thought')`, [h]);
  await db.query(`insert into horsegpt.pedigree_notes (registry_horse_id, body, visibility) values ('REG-77', 'Sample Quiet Blaze line crosses well', 'members')`);
  await as("authenticated", b);
  await mustFail(`insert into horsegpt.animal_parentage (animal_id, side, parent_name) values ($1, 'sire', 'Fake')`, [h], /row-level security/);
  expect(await n(`select count(*) n from horsegpt.animal_parentage where animal_id = $1`, [h]) === 1, "member cannot read parentage");
  expect(await n(`select count(*) n from horsegpt.pedigree_notes`) === 1, "member sees private note or misses the shared one");
  const u = await db.query(`update horsegpt.pedigree_notes set body = 'x'`);
  expect(u.rowCount === 0, "member edited someone's note");
  await as("authenticated", c);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [a]);
  expect(await n(`select count(*) n from horsegpt.pedigree_notes`) === 0, "blocked author's note still shows");
});

await check("data_fixes: members suggest, see their own; the horse owner sees fixes on the horse; only admins review", async () => {
  const a = await member(), b = await member(), c = await member(), boss = await admin();
  const h = await horse(a);
  await as("authenticated", b);
  const f = (await one(`insert into horsegpt.data_fixes (target_kind, target_id, kind, other_target_id, note) values ('animal', $1, 'same_horse', 'REG-5', 'same horse') returning id`, [h])).id;
  await mustFail(`insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind) values ($1, 'animal', 'x', 'fix')`, [c], /permission denied/);
  await mustFail(`select horsegpt.admin_review_fix($1, 'accepted')`, [f], /Only an admin/);
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.data_fixes`) === 0, "other member sees the fix");
  await as("authenticated", a);
  expect(await n(`select count(*) n from horsegpt.data_fixes where id = $1`, [f]) === 1, "horse owner cannot see the fix");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_review_fix($1, 'done', 'merged by hand')`, [f]);
  expect((await one(`select status from horsegpt.data_fixes where id = $1`, [f])).status === "done", "review not saved");
});

await check("stallion details: owner and stallion manager write, members read, directory search filters by fee and state", async () => {
  const a = await member(), mgr = await member(), x = await member();
  const st = await horse(a, { name: "SAMPLE EMBER CREEK", sex: "stallion" });
  await as("authenticated", a);
  const farm = (await one(`insert into horsegpt.profiles (kind, slug, name, state) values ('farm', 'stud-farm', 'Stud Farm', 'OK') returning id`)).id;
  await db.query(`insert into horsegpt.stallion_details (animal_id, fee_cents, fee_year, standing_at_profile_id, methods) values ($1, 150000, 2027, $2, '{fresh_cooled,frozen}')`, [st, farm]);
  const t = (await one(`select horsegpt.tie_add($1, 'stallion_manager', $2) id`, [st, mgr])).id;
  await as("authenticated", x);
  const u = await db.query(`update horsegpt.stallion_details set fee_cents = 1 where animal_id = $1`, [st]);
  expect(u.rowCount === 0, "stranger changed stud fee");
  expect((await q(`select * from horsegpt.stallion_search('ember', 'ok', null, 200000)`)).length === 1, "directory search missed");
  expect((await q(`select * from horsegpt.stallion_search(null, null, null, 100000)`)).length === 0, "fee filter ignored");
  await as("authenticated", mgr);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  const u2 = await db.query(`update horsegpt.stallion_details set booking_contact = 'call the barn' where animal_id = $1`, [st]);
  expect(u2.rowCount === 1, "stallion manager cannot update");
});

await check("breedings: mare side and stallion side see the record, others do not; in-foal shows in my horses and groups", async () => {
  const mo = await member(), so = await member(), x = await member();
  const mare = await horse(mo, { name: "Lacey", sex: "mare" });
  const stud = await horse(so, { name: "Stud", sex: "stallion" });
  await as("authenticated", mo);
  await db.query(`update horsegpt.animals set jobs = '{broodmare}' where id = $1`, [mare]);
  const b = (await one(`insert into horsegpt.breedings (season_year, mare_animal_id, stallion_animal_id, stallion_name, method, status, due_on)
                        values (2026, $1, $2, 'Stud', 'fresh_cooled', 'in_foal', '2027-04-01') returning id`, [mare, stud])).id;
  const mine = await one(`select in_foal from horsegpt.my_horses() where id = $1`, [mare]);
  expect(mine.in_foal === true, "in-foal not shown");
  const groups = Object.fromEntries((await q(`select * from horsegpt.my_horse_groups()`)).map((r) => [r.grp, r.horses]));
  expect(groups.broodmare === 1 && groups.in_foal === 1 && groups.all === 1, "groups wrong: " + JSON.stringify(groups));
  await as("authenticated", so);
  expect(await n(`select count(*) n from horsegpt.breedings where id = $1`, [b]) === 1, "stallion owner cannot see breeding");
  await as("authenticated", x);
  expect(await n(`select count(*) n from horsegpt.breedings`) === 0, "stranger sees breeding");
  await mustFail(`insert into horsegpt.breedings (season_year, mare_animal_id) values (2026, $1)`, [mare], /row-level security/);
  const u = await db.query(`update horsegpt.breedings set status = 'open'`);
  expect(u.rowCount === 0, "stranger edited breeding");
});

await check("owner-only tables: planned crosses, bloodline watches, sale notes, format profiles, watches, show-day plans", async () => {
  const a = await member(), b = await member();
  const h = await horse(a);
  const hiddenHorse = await horse(a, { visibility: "private" });
  const ev = await event(await producer());
  await as("authenticated", a);
  await db.query(`insert into horsegpt.planned_crosses (mare_animal_id, stallion_registry_id, label) values ($1, 'REG-STUD', '2027 plan')`, [h]);
  await db.query(`insert into horsegpt.bloodline_watches (ancestor_name, alert_kinds) values ('Sample Quiet Blaze', '{for_sale}')`);
  await db.query(`insert into horsegpt.sale_notes (sale_name, lot, note, rating) values ('Fall Sale', '12', 'nice mover', 4)`);
  await db.query(`insert into horsegpt.result_column_maps (name, format, column_map) values ('NBHA file', 'nbha_excel', '{"Time":"time_text"}')`);
  await db.query(`insert into horsegpt.watches (target_kind, event_id, alert_kinds) values ('event', $1, '{results,up_next}')`, [ev.event]);
  await db.query(`insert into horsegpt.show_day_plans (animal_id, run_at, steps) values ($1, now() + interval '1 day', horsegpt.show_day_steps(now() + interval '1 day', 45))`, [h]);
  for (const t of ["planned_crosses", "bloodline_watches", "sale_notes", "result_column_maps", "watches", "show_day_plans"])
    expect(await n(`select count(*) n from horsegpt.${t}`) === 1, `owner cannot read ${t}`);
  await as("authenticated", b);
  for (const t of ["planned_crosses", "bloodline_watches", "sale_notes", "result_column_maps", "watches", "show_day_plans"]) {
    expect(await n(`select count(*) n from horsegpt.${t}`) === 0, `other member reads ${t}`);
    const d = await db.query(`delete from horsegpt.${t}`);
    expect(d.rowCount === 0, `other member deleted ${t}`);
  }
  await mustFail(`insert into horsegpt.bloodline_watches (owner_id, ancestor_name) values ($1, 'x')`, [a], /row-level security/);
  await mustFail(`insert into horsegpt.watches (target_kind, animal_id) values ('animal', $1)`, [hiddenHorse], /row-level security/);
  await as("service_role", null);
  const w = await q(`select * from horsegpt.bloodline_watchers(null, array['SAMPLE QUIET BLAZE'], 'for_sale')`);
  expect(w.length === 1 && w[0].owner_id === a, "bloodline watchers wrong");
  const steps = (await one(`select horsegpt.show_day_steps('2027-01-09 10:00+00', 60, 30, 20, 4) s`)).s;
  expect(steps.length === 5 && steps[0].step === "feed" && steps[4].step === "run", "show day steps wrong");
});

await check("programs and enrollments: admins keep programs; editors enroll horses; deadlines list; members cannot write programs", async () => {
  const a = await member(), b = await member(), boss = await admin();
  const h = await horse(a, { name: "Pepper" });
  await as("authenticated", boss);
  const p = (await one(`insert into horsegpt.programs (name, organization, kind) values ('Future Fortunes', 'FF', 'incentive') returning id`)).id;
  await db.query(`insert into horsegpt.program_deadlines (program_id, label, due_on, fee_cents) values ($1, 'Yearling nomination', current_date + 10, 50000)`, [p]);
  await as("authenticated", b);
  await mustFail(`insert into horsegpt.programs (name) values ('Fake Program')`, [], /row-level security/);
  await mustFail(`insert into horsegpt.program_enrollments (animal_id, program_id) values ($1, $2)`, [h, p], /row-level security/);
  await as("authenticated", a);
  await db.query(`insert into horsegpt.program_enrollments (animal_id, program_id, enrollment_no, nominator_name) values ($1, $2, 'FF-1', 'Me')`, [h, p]);
  const d = await q(`select * from horsegpt.my_program_deadlines(30)`);
  expect(d.length === 1 && d[0].horse_name === "Pepper", "deadline missing");
  const cal = await q(`select kind from horsegpt.my_event_dates()`);
  expect(cal.some((r) => r.kind === "nomination_deadline"), "deadline not on the calendar feed");
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.program_enrollments`) === 1, "members cannot see enrollments of a members horse");
  expect((await q(`select * from horsegpt.my_program_deadlines(30)`)).length === 0, "other member gets my deadlines");
});

await check("data sources, suppressions, sale results, standings: admins write; members read released sources only", async () => {
  const a = await member(), boss = await admin();
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.data_sources (name, kind) values ('Mine', 'producer')`, [], /row-level security/);
  await mustFail(`insert into horsegpt.suppressions (target_kind, value) values ('rider_name', 'x')`, [], /row-level security/);
  await mustFail(`insert into horsegpt.standings (organization, season, as_of) values ('NBHA', '2026', current_date)`, [], /row-level security/);
  await as("authenticated", boss);
  const rel = (await one(`insert into horsegpt.data_sources (name, kind, released, ai_allowed) values ('NBHA TX', 'association', true, true) returning id`)).id;
  const held = (await one(`insert into horsegpt.data_sources (name, kind) values ('Platform pull', 'platform') returning id`)).id;
  await db.query(`insert into horsegpt.standings (data_source_id, organization, season, division, as_of, rank, rider_name, points) values
    ($1, 'NBHA', '2026', '1D', current_date, 1, 'Pat Rider', 120), ($2, 'NBHA', '2026', '1D', current_date, 1, 'Held Rider', 99),
    ($1, 'NBHA', '2026', '1D', current_date, 2, 'Hidden Name', 80)`, [rel, held]);
  await db.query(`insert into horsegpt.sale_results (data_source_id, sale_name, lot, horse_name, price_cents) values ($1, 'Fall Sale', '12', 'Lot Twelve', 2500000), ($2, 'Fall Sale', '13', 'Held Lot', 1)`, [rel, held]);
  await db.query(`insert into horsegpt.suppressions (target_kind, value, reason) values ('rider_name', 'hidden name', 'parent asked')`);
  await as("authenticated", a);
  const s = await q(`select rider_name from horsegpt.standings order by rank`);
  expect(s.length === 1 && s[0].rider_name === "Pat Rider", "standings leak: " + JSON.stringify(s));
  expect(await n(`select count(*) n from horsegpt.sale_results`) === 1, "held sale results leak");
  expect(await n(`select count(*) n from horsegpt.suppressions`) === 0, "members read the suppression list");
  expect(await n(`select count(*) n from horsegpt.data_sources`) === 2, "members cannot read source labels");
});

// ---------------------------------------------------------------------------
// Events, entries
// ---------------------------------------------------------------------------
await check("producers: apply, admin approves; only producers publish; drafts are private; blocks and admin hide apply", async () => {
  const a = await member(), b = await member(), boss = await admin();
  await as("authenticated", a);
  const app = (await one(`insert into horsegpt.producer_applications (org_name) values ('A Barrel Co') returning id`)).id;
  await mustFail(`insert into horsegpt.producer_applications (org_name, status) values ('x', 'approved')`, [], /permission denied/);
  await mustFail(`insert into horsegpt.events (name, slug, starts_on, status) values ('Early', 'early-ev', '2027-01-01', 'published')`, [], /HG_NOT_PRODUCER/);
  const ev = (await one(`insert into horsegpt.events (name, slug, starts_on) values ('Draft Show', 'draft-show', '2027-02-01') returning id`)).id;
  await mustFail(`update horsegpt.events set status = 'published' where id = $1`, [ev], /HG_NOT_PRODUCER/);
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.events where id = $1`, [ev]) === 0, "draft visible to others");
  expect(await n(`select count(*) n from horsegpt.producer_applications`) === 0, "others see applications");
  await mustFail(`select horsegpt.admin_decide_producer($1, true)`, [app], /Only an admin/);
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_decide_producer($1, true, 'welcome')`, [app]);
  await as("authenticated", a);
  await db.query(`update horsegpt.events set status = 'published' where id = $1`, [ev]);
  await mustFail(`update horsegpt.events set hidden_at = now() where id = $1`, [ev], /permission denied|Only an admin/);
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.events where id = $1`, [ev]) === 1, "published event hidden");
  const up = await db.query(`update horsegpt.events set name = 'Hacked' where id = $1`, [ev]);
  expect(up.rowCount === 0, "member edited someone's event");
  await mustFail(`insert into horsegpt.classes (event_id, name) values ($1, 'Fake class')`, [ev], /row-level security/);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [a]);
  expect(await n(`select count(*) n from horsegpt.events where id = $1`, [ev]) === 0, "blocked producer's event still shows");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_hide_event($1, true)`, [ev]);
  const c = await member();
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.events where id = $1`, [ev]) === 0, "hidden event still shows");
  await mustFail(`select horsegpt.admin_hide_event($1, false)`, [ev], /Only an admin/);
});

await check("event staff, schedule, sponsors, extras, updates, sanctions, ledger: runner writes; members read public parts only", async () => {
  const p = await producer(), sec = await member(), gate = await member(), m = await member();
  const ev = await event(p);
  await as("authenticated", p);
  await db.query(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, 'secretary'), ($1, $3, 'gate')`, [ev.event, sec, gate]);
  await as("authenticated", sec);
  await db.query(`insert into horsegpt.event_schedule (event_id, starts_at, label) values ($1, '2027-01-09 09:00+00', 'Exhibitions')`, [ev.event]);
  await db.query(`insert into horsegpt.event_sponsors (event_id, name, thanks_text) values ($1, 'Feed Store', 'Thanks!')`, [ev.event]);
  await db.query(`insert into horsegpt.event_extras (event_id, kind, label, price_cents, per_night) values ($1, 'stall', 'Stall', 3500, true)`, [ev.event]);
  await db.query(`insert into horsegpt.event_sanctions (event_id, association, status) values ($1, 'NBHA', 'submitted')`, [ev.event]);
  await db.query(`insert into horsegpt.office_ledger (event_id, kind, amount_cents, payer_name, client_uuid) values ($1, 'cash_in', 10000, 'Pat', $2)`, [ev.event, randomUUID()]);
  await as("authenticated", gate);
  await mustFail(`insert into horsegpt.office_ledger (event_id, kind, amount_cents) values ($1, 'cash_in', 1)`, [ev.event], /row-level security/);
  await db.query(`select horsegpt.event_set_arena_status($1, 'running_late', '15 min behind')`, [ev.event]);
  await as("authenticated", m);
  await mustFail(`select horsegpt.event_set_arena_status($1, 'drag')`, [ev.event], /HG_NOT_ALLOWED/);
  await mustFail(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, 'scorer')`, [ev.event, m], /row-level security/);
  for (const t of ["event_schedule", "event_sponsors", "event_extras", "event_updates"])
    expect(await n(`select count(*) n from horsegpt.${t}`) === 1, `member cannot read ${t}`);
  for (const t of ["event_sanctions", "office_ledger", "event_staff"])
    expect(await n(`select count(*) n from horsegpt.${t}`) === 0, `member reads ${t}`);
  await mustFail(`insert into horsegpt.event_sponsors (event_id, name) values ($1, 'Spam')`, [ev.event], /row-level security/);
  expect((await one(`select arena_status from horsegpt.events where id = $1`, [ev.event])).arena_status === "running_late", "arena status not set");
});

await check("volunteers and RSVPs: members take open shifts and RSVP; producers see who; others do not", async () => {
  const p = await producer(), v = await member(), w = await member();
  const ev = await event(p);
  await as("authenticated", p);
  const s = (await one(`insert into horsegpt.volunteer_shifts (event_id, role, starts_at, ends_at) values ($1, 'gate', '2027-01-09 08:00+00', '2027-01-09 12:00+00') returning id`, [ev.event])).id;
  await as("authenticated", v);
  await db.query(`select horsegpt.volunteer_take($1)`, [s]);
  await db.query(`insert into horsegpt.event_rsvps (event_id, status, guests) values ($1, 'going', 2)`, [ev.event]);
  await as("authenticated", w);
  await mustFail(`select horsegpt.volunteer_take($1)`, [s], /HG_TAKEN/);
  await mustFail(`select horsegpt.volunteer_drop($1)`, [s], /HG_NOT_FOUND/);
  expect(await n(`select count(*) n from horsegpt.volunteer_shifts`) === 0, "taken shift visible to others");
  expect(await n(`select count(*) n from horsegpt.event_rsvps`) === 0, "others see RSVPs");
  await mustFail(`insert into horsegpt.event_rsvps (event_id, user_id) values ($1, $2)`, [ev.event, v], /permission denied|row-level security/);
  await as("authenticated", p);
  await db.query(`update horsegpt.volunteer_shifts set hours_logged = 4, status = 'done' where id = $1`, [s]);
  expect(await n(`select count(*) n from horsegpt.event_rsvps`) === 1, "producer cannot see RSVPs");
  await as("authenticated", v);
  expect((await one(`select hours_logged from horsegpt.volunteer_shifts where id = $1`, [s])).hours_logged === "4.00", "hours not visible to volunteer");
});


await check("entries: members enter open classes with their horses; closed refused; office-only fields; limits; who sees what", async () => {
  const p = await producer(), a = await member(), b = await member(), trainer = await member();
  const ev = await event(p, { maxHorses: 2 });
  const closed = await event(p, { close: "2020-01-01" });
  const h1 = await horse(a), h2 = await horse(a), h3 = await horse(a);
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.entries (event_id, class_id, animal_id, status) values ($1, $2, $3, 'paid')`, [ev.event, ev.cls, h1], /permission denied/);
  const e1 = (await one(`insert into horsegpt.entries (event_id, class_id, animal_id, horse_name) values ($1, $2, $3, 'One') returning id, status, fee_cents`, [ev.event, ev.cls, h1]));
  expect(e1.status === "pending" && e1.fee_cents === "10000", "entry not pending with class fee: " + JSON.stringify(e1));
  await db.query(`insert into horsegpt.entries (event_id, class_id, animal_id) values ($1, $2, $3)`, [ev.event, ev.cls, h2]);
  await mustFail(`insert into horsegpt.entries (event_id, class_id, animal_id) values ($1, $2, $3)`, [ev.event, ev.cls, h3], /HG_MAX_HORSES/);
  await mustFail(`insert into horsegpt.entries (event_id, class_id, animal_id) values ($1, $2, $3)`, [closed.event, closed.cls, h3], /HG_ENTRIES_CLOSED/);
  await mustFail(`insert into horsegpt.entries (event_id, class_id) values ($1, $2)`, [ev.event, closed.cls], /HG_BAD_CLASS/);
  await mustFail(`update horsegpt.entries set draw_position = 1 where id = $1`, [e1.id], /HG_OFFICE_ONLY/);
  await mustFail(`update horsegpt.entries set status = 'paid' where id = $1`, [e1.id], /HG_OFFICE_ONLY/);
  await db.query(`update horsegpt.entries set start_pref = 'late', notes = 'second horse needs spacing' where id = $1`, [e1.id]);
  await as("authenticated", b);
  await mustFail(`insert into horsegpt.entries (event_id, class_id, animal_id) values ($1, $2, $3)`, [ev.event, ev.cls, h1], /row-level security/);
  expect(await n(`select count(*) n from horsegpt.entries`) === 0, "other member sees entries");
  const u = await db.query(`update horsegpt.entries set notes = 'x'`);
  expect(u.rowCount === 0, "other member edited entries");
  // a trainer tied to the horse may enter it
  await as("authenticated", a);
  const t = (await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [h3, trainer])).id;
  await as("authenticated", trainer);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  await db.query(`insert into horsegpt.entries (event_id, class_id, animal_id) values ($1, $2, $3)`, [ev.event, ev.cls, h3]);
  await as("authenticated", p);
  expect(await n(`select count(*) n from horsegpt.entries where event_id = $1`, [ev.event]) === 3, "producer cannot see entries");
  await db.query(`update horsegpt.entries set status = 'paid', back_number = '101' where id = $1`, [e1.id]);
  await as("authenticated", a);
  await db.query(`update horsegpt.entries set status = 'scratched' where id = $1`, [e1.id]);
  const s = await one(`select status, scratched_at from horsegpt.entries where id = $1`, [e1.id]);
  expect(s.status === "scratched" && s.scratched_at, "scratch failed");
  const mine = await q(`select * from horsegpt.my_entries()`);
  expect(mine.length === 2, "my_entries wrong: " + mine.length);
});

await check("youth: only the parent (rider page owner) enters a child's rider page or logs its runs", async () => {
  const p = await producer(), parent = await member(), other = await member();
  const ev = await event(p);
  const kid = await riderPage(parent, { minor: true, visibility: "private" });
  const h = await horse(parent);
  const oh = await horse(other);
  await as("authenticated", other);
  await mustFail(`insert into horsegpt.entries (event_id, class_id, animal_id, rider_profile_id) values ($1, $2, $3, $4)`, [ev.event, ev.cls, oh, kid], /row-level security/);
  await mustFail(`insert into horsegpt.app_runs (rider_profile_id, run_on, time_seconds) values ($1, current_date, 15.2)`, [kid], /row-level security/);
  await as("authenticated", parent);
  const e = (await one(`insert into horsegpt.entries (event_id, class_id, animal_id, rider_profile_id) values ($1, $2, $3, $4) returning id`, [ev.event, ev.cls, h, kid])).id;
  await db.query(`insert into horsegpt.app_runs (rider_profile_id, run_on, time_seconds) values ($1, current_date, 15.2)`, [kid]);
  expect((await q(`select * from horsegpt.my_entries()`)).some((r) => r.entry_id === e), "parent does not see child's entry");
});

await check("extras, stalls and the running total: entrant books, office confirms, entrant can only cancel", async () => {
  const p = await producer(), a = await member(), b = await member();
  const ev = await event(p);
  const h = await horse(a);
  await as("authenticated", p);
  const stall = (await one(`insert into horsegpt.event_extras (event_id, kind, label, price_cents, per_night) values ($1, 'stall', 'Stall', 3500, true) returning id`, [ev.event])).id;
  const side = (await one(`insert into horsegpt.event_extras (event_id, kind, label, price_cents) values ($1, 'sidepot', 'Sidepot', 2000) returning id`, [ev.event])).id;
  const other = await event(p);
  const otherExtra = (await one(`insert into horsegpt.event_extras (event_id, kind, label, price_cents) values ($1, 'other', 'X', 1) returning id`, [other.event])).id;
  const e = await enter(a, ev, { animal: h });
  await as("authenticated", a);
  await db.query(`insert into horsegpt.entry_extras (event_id, event_extra_id, entry_id, qty) values ($1, $2, $3, 1)`, [ev.event, side, e]);
  await mustFail(`insert into horsegpt.entry_extras (event_id, event_extra_id) values ($1, $2)`, [ev.event, otherExtra], /HG_BAD_EXTRA/);
  const bk = (await one(`insert into horsegpt.stall_bookings (event_id, event_extra_id, kind, arrive_on, depart_on, animal_id) values ($1, $2, 'stall', '2027-01-08', '2027-01-10', $3) returning id, status`, [ev.event, stall, h]));
  expect(bk.status === "requested", "booking not requested");
  await mustFail(`update horsegpt.stall_bookings set status = 'confirmed' where id = $1`, [bk.id], /HG_OFFICE_ONLY/);
  const tot = await one(`select * from horsegpt.my_event_total($1)`, [ev.event]);
  expect(tot.entries_cents === "10000" && tot.extras_cents === "2000" && tot.stalls_cents === "7000" && tot.total_cents === "19000", "total wrong: " + JSON.stringify(tot));
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.stall_bookings`) + await n(`select count(*) n from horsegpt.entry_extras`) === 0, "others see bookings");
  await as("authenticated", p);
  await db.query(`update horsegpt.stall_bookings set status = 'confirmed', stall_label = 'B-12' where id = $1`, [bk.id]);
  await as("authenticated", a);
  await db.query(`update horsegpt.stall_bookings set status = 'cancelled' where id = $1`, [bk.id]);
  const cal = await q(`select kind from horsegpt.my_event_dates()`);
  expect(cal.some((r) => r.kind === "event_day"), "event day not on calendar");
});

await check("draw: office draws with spacing for one rider's horses; members see the draw; members cannot draw", async () => {
  const p = await producer(), a = await member(), m = await member();
  const ev = await event(p);
  const riders = [];
  for (let i = 0; i < 4; i++) riders.push(await member());
  const ha = [await horse(a), await horse(a)];
  await enter(a, ev, { animal: ha[0], riderName: "Same Rider" });
  await enter(a, ev, { animal: ha[1], riderName: "Same Rider" });
  for (const r of riders) await enter(r, ev, { riderName: "R" + r.slice(0, 3) });
  await as("authenticated", m);
  await mustFail(`select horsegpt.producer_draw_class($1)`, [ev.cls], /HG_NOT_ALLOWED/);
  await mustFail(`select * from horsegpt.event_draw_list($1)`, [ev.cls], /HG_NOT_DRAWN/);
  await as("authenticated", p);
  await db.query(`update horsegpt.classes set starts_at = '2027-01-09 10:00+00' where id = $1`, [ev.cls]);
  expect((await one(`select horsegpt.producer_draw_class($1, 3, 60, 4, 10) n`, [ev.cls])).n === 6, "draw count wrong");
  const pos = await q(`select draw_position, entrant_id, ride_at, drag_before from horsegpt.entries where class_id = $1 order by draw_position`, [ev.cls]);
  const mine = pos.filter((r) => r.entrant_id === a).map((r) => r.draw_position);
  expect(Math.abs(mine[0] - mine[1]) >= 3, "same rider's horses not spaced: " + mine);
  expect(pos[4].drag_before === true, "drag not placed after 4 runs");
  await as("authenticated", m);
  const dl = await q(`select * from horsegpt.event_draw_list($1)`, [ev.cls]);
  expect(dl.length === 6 && dl[0].draw_position === 1, "draw list wrong");
});

await check("draw: the show office sees a private horse's name on its draw; other members still see 'Horse'", async () => {
  const p = await producer(), a = await member(), m = await member();
  const ev = await event(p);
  const priv = await horse(a, { name: "SECRET FILLY", visibility: "private" });
  await enter(a, ev, { animal: priv, riderName: "Owner Rider", horseName: "SECRET FILLY" });
  await as("authenticated", p);
  await db.query(`select horsegpt.producer_draw_class($1, 1)`, [ev.cls]);
  const office = await q(`select horse_name from horsegpt.event_draw_list($1)`, [ev.cls]);
  expect(office.length === 1 && office[0].horse_name === "SECRET FILLY", "office draw hides the horse: " + JSON.stringify(office));
  await as("authenticated", m);
  const pub = await q(`select horse_name from horsegpt.event_draw_list($1)`, [ev.cls]);
  expect(pub.length === 1 && pub[0].horse_name === "Horse", "private horse name leaked to another member: " + JSON.stringify(pub));
  await asOwner();
});

await check("live office: save runs offline-safe, scorer wins, live board up now / on deck, finalize divisions, ties and money", async () => {
  const p = await producer(), sec = await member(), scorer = await member(), m = await member();
  const ev = await event(p);
  await as("authenticated", p);
  await db.query(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, 'secretary'), ($1, $3, 'scorer')`, [ev.event, sec, scorer]);
  await db.query(`insert into horsegpt.class_divisions (class_id, division, purse_cents, payout_pcts) values ($1, '1D', 100000, '{50,30,20}'), ($1, '2D', 50000, '{60,40}')`, [ev.cls]);
  const ents = [];
  for (let i = 0; i < 6; i++) {
    const r = await member();
    ents.push(await enter(r, ev, { riderName: "Rider " + i, horseName: "Horse " + i }));
  }
  await as("authenticated", p);
  await db.query(`select horsegpt.producer_draw_class($1, 1)`, [ev.cls]);
  const order = (await q(`select id from horsegpt.entries where class_id = $1 order by draw_position`, [ev.cls])).map((r) => r.id);
  await as("authenticated", m);
  await mustFail(`select horsegpt.office_save_run($1, 15.1)`, [order[0]], /HG_NOT_ALLOWED/);
  await as("authenticated", scorer);
  const cu = randomUUID();
  const r0 = (await one(`select horsegpt.office_save_run($1, 15.100, '15.100', null, null, null, $2, 'tablet-1') id`, [order[0], cu])).id;
  const again = (await one(`select horsegpt.office_save_run($1, 15.100, '15.100', null, null, null, $2, 'tablet-1') id`, [order[0], cu])).id;
  expect(r0 === again, "offline resend made a second row");
  await as("authenticated", sec);
  await mustFail(`select horsegpt.office_save_run($1, 16.0)`, [order[0]], /HG_SCORER_WINS/);
  const times = [15.100, 15.100, 15.4, 15.62, null];
  for (let i = 1; i < 5; i++) {
    await db.query(`select horsegpt.office_save_run($1, $2::numeric, null, $3)`, [order[i], times[i], times[i] === null ? "NT" : null]);
  }
  await as("authenticated", m);
  const board = await q(`select * from horsegpt.live_class_board($1)`, [ev.cls]);
  const up = board.find((r) => r.slot === "up_now");
  expect(up && up.draw_position === 6 && Number(up.time_to_beat) === 15.1, "up now / time to beat wrong: " + JSON.stringify(up));
  expect(board.filter((r) => r.slot === "result").length === 5, "results missing from board");
  expect((await one(`select status from horsegpt.events where id = $1`, [ev.event])).status === "live", "event not live");
  await mustFail(`select horsegpt.class_finalize($1)`, [ev.cls], /HG_NOT_ALLOWED/);
  await as("authenticated", sec);
  expect((await one(`select horsegpt.class_finalize($1, true) n`, [ev.cls])).n === 5, "finalize count wrong");
  const res = await q(`select * from horsegpt.class_results($1)`, [ev.cls]);
  const firsts = res.filter((r) => r.division === "1D" && r.place === 1);
  expect(firsts.length === 2 && firsts[0].place_label === "T-1", "tie not shown as T-1: " + JSON.stringify(res));
  expect(firsts.every((r) => r.money_cents === "40000"), "tied places did not split 50%+30%: " + firsts.map((r) => r.money_cents));
  const d1 = res.find((r) => Number(r.time_seconds) === 15.4);
  expect(d1.division === "1D" && d1.place === 3 && d1.money_cents === "20000", "15.4 should be 1D 3rd: " + JSON.stringify(d1));
  const d2 = res.find((r) => Number(r.time_seconds) === 15.62);
  expect(d2.division === "2D" && d2.place === 1 && d2.money_cents === "30000", "15.62 should be 2D 1st: " + JSON.stringify(d2));
  expect(res.find((r) => r.no_time_code === "NT").place === null, "no-time row placed");
  const cut = await q(`select division, cutoff_seconds from horsegpt.class_divisions where class_id = $1 order by sort`, [ev.cls]);
  expect(cut.length === 4 && cut[1].cutoff_seconds === "15.600", "cutoffs wrong: " + JSON.stringify(cut));
  expect(res.every((r) => r.status === "official"), "not official after finalize");
  const pay = await n(`select count(*) n from horsegpt.result_payouts`);
  expect(pay === 4, "payout rows wrong: " + pay);
  const purse = await one(`select * from horsegpt.class_purse($1)`, [ev.cls]);
  expect(purse.entries === 6 && purse.purse_cents === "48000" && purse.nbha_rule_ok === true, "purse wrong: " + JSON.stringify(purse));
  const rep = await one(`select * from horsegpt.producer_event_report($1)`, [ev.event]);
  expect(rep.entries === 6 && rep.paid_out_cents === "130000", "report wrong: " + JSON.stringify(rep));
  await as("authenticated", m);
  await mustFail(`select * from horsegpt.producer_event_report($1)`, [ev.event], /HG_NOT_ALLOWED/);
});

await check("payout helpers: NBHA rule, payout calculator, D cutoffs", async () => {
  const a = await member();
  await as("authenticated", a);
  const r = await one(`select horsegpt.payout_rule_ok_nbha(75, 25, 0) a, horsegpt.payout_rule_ok_nbha(70, 30, 0) b, horsegpt.payout_rule_ok_nbha(70, 30, 100000) c`);
  expect(r.a === true && r.b === false && r.c === true, "NBHA rule wrong");
  const c = await one(`select * from horsegpt.payout_calc(100, 5000, 1000, 50000)`);
  expect(c.gross_cents === "500000" && c.office_cents === "100000" && c.purse_cents === "450000", "calc wrong");
  const d = await q(`select * from horsegpt.d_cutoffs(15.0, 4, 0.5)`);
  expect(d.length === 4 && d[3].starts_at_seconds === "16.5", "cutoffs wrong");
});

await check("results upload: rights link, preview rows, payout check, publish door, source gate, class switch, revoke, correction", async () => {
  const p = await producer(), m = await member(), boss = await admin();
  const ev = await event(p, { show: false });
  const regHorse = await horse(m, { name: "Reg Horse" });
  await as("authenticated", m);
  await db.query(`select horsegpt.animal_identifier_add($1, 'registration', 'AQHA 777')`, [regHorse]);
  await mustFail(`insert into horsegpt.result_uploads (event_id) values ($1)`, [ev.event], /row-level security/);
  await as("authenticated", p);
  await mustFail(`insert into horsegpt.result_uploads (event_id, data_source_id) values ($1, null)`, [ev.event], /permission denied/);
  const up = (await one(`insert into horsegpt.result_uploads (event_id, file_path, file_name, format) values ($1, $2, 'res.csv', 'equistat17') returning id`, [ev.event, `${p}/res.csv`])).id;
  await mustFail(`insert into horsegpt.result_uploads (event_id, file_path) values ($1, $2)`, [ev.event, `${m}/x.csv`], /result_uploads_own_folder/);
  await db.query(`insert into horsegpt.result_upload_rows (upload_id, row_no, class_name, division, place, horse_name, rider_name, time_text, time_seconds, money_cents, registration_no) values
    ($1, 1, 'Open 4D', '1D', 1, 'Reg Horse', 'Pat Rider', '15.101', 15.101, 50000, 'aqha-777'),
    ($1, 2, 'Open 4D', '1D', 2, 'Horse B', 'Sam Rider', '15.300', 15.3, 30000, null),
    ($1, 3, 'Open 4D', '1D', 3, 'Horse C', 'Lee Rider', '15.700', 15.7, 10000, null),
    ($1, 4, 'Youth', null, 1, 'Horse D', 'Kid Rider', '16.000', 16.0, 5000, null)`, [up]);
  const chk = await q(`select * from horsegpt.upload_payout_check($1)`, [up]);
  expect(chk.find((r) => r.row_no === 3).differs === true && chk.find((r) => r.row_no === 3).computed_division === "2D", "payout check missed the D error");
  await mustFail(`select horsegpt.upload_ready($1)`, [up], /HG_RIGHTS_NEEDED/);
  const tok = (await one(`select horsegpt.upload_rights_link($1) t`, [up])).t;
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.result_uploads`) + await n(`select count(*) n from horsegpt.result_upload_rows`) === 0, "member sees uploads");
  await mustFail(`select horsegpt.upload_rights_link($1)`, [up], /HG_NOT_ALLOWED/);
  await as("service_role", null);
  await mustFail(`select horsegpt.confirm_upload_rights('bad-token', 'Jo Producer')`, [], /HG_BAD_TOKEN/);
  expect((await one(`select horsegpt.confirm_upload_rights($1, 'Jo Producer') id`, [tok])).id === up, "rights not confirmed");
  await mustFail(`select horsegpt.confirm_upload_rights($1, 'Jo Producer')`, [tok], /HG_BAD_TOKEN/);
  await as("authenticated", p);
  expect((await one(`select horsegpt.upload_ready($1) s`, [up])).s === "confirmed", "not confirmed");
  const late = await db.query(`update horsegpt.result_upload_rows set horse_name = 'late edit' where upload_id = $1`, [up]);
  expect(late.rowCount === 0, "rows editable after confirm");
  await as("service_role", null);
  expect((await one(`select horsegpt.publish_due_uploads() n`)).n === 1, "publish session did not publish");
  await as("authenticated", p);
  const pub = await q(`select r.*, c.name cname from horsegpt.results r join horsegpt.classes c on c.id = r.class_id where r.upload_id = $1 order by r.time_seconds`, [up]);
  expect(pub.length === 4 && pub[0].animal_id === regHorse && pub[0].status === "official", "publish/match wrong: " + JSON.stringify(pub[0]));
  expect(pub.some((r) => r.cname === "Youth"), "missing class not created");
  await as("service_role", null);
  const targets = await q(`select * from horsegpt.results_alert_targets($1)`, [up]);
  expect(targets.some((t) => t.user_id === m && t.reason === "horse_owner"), "horse owner not alerted");
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 1, "member should see only own horse's row while class switch is off");
  await as("authenticated", p);
  await db.query(`update horsegpt.classes set show_on_horsegpt = true where event_id = $1`, [ev.event]);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 4, "switched-on class not visible");
  expect(await n(`select count(*) n from horsegpt.result_payouts`) === 4, "payout rows not visible");
  await as("authenticated", boss);
  const held = (await one(`insert into horsegpt.data_sources (name, kind) values ('Held', 'platform') returning id`)).id;
  await db.query(`select horsegpt.admin_set_source($1, null, $2)`, [held, up]);
  await mustFail(`update horsegpt.results set data_source_id = $1 where upload_id = $2`, [held, up], /permission denied/);
  await as("authenticated", p);
  await mustFail(`select horsegpt.admin_set_source($1, null, $2)`, [held, up], /Only an admin/);
  const other = await member();
  await as("authenticated", other);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 0, "held source still public");
  await as("authenticated", boss);
  await db.query(`update horsegpt.data_sources set released = true where id = $1`, [held]);
  await as("authenticated", other);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 4, "released source hidden");
  await as("authenticated", boss);
  await db.query(`update horsegpt.data_sources set killed = true where id = $1`, [held]);
  await as("authenticated", other);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 0, "kill switch did not hide");
  await as("authenticated", boss);
  await db.query(`update horsegpt.data_sources set killed = false where id = $1`, [held]);
  // row correction
  await as("authenticated", p);
  const row2 = pub.find((r) => r.horse_name === "Horse B");
  await as("authenticated", other);
  await mustFail(`select horsegpt.result_correct($1, '{"time_seconds": 15.2}')`, [row2.id], /HG_NOT_ALLOWED/);
  await as("authenticated", p);
  const fixed = (await one(`select horsegpt.result_correct($1, '{"time_seconds": 15.2, "time_text": "15.200"}') id`, [row2.id])).id;
  const old = await one(`select status from horsegpt.results where id = $1`, [row2.id]);
  expect(old.status === "superseded", "old row not superseded");
  await as("authenticated", other);
  const seen = await q(`select id, status, time_text from horsegpt.results where upload_id = $1 and horse_name = 'Horse B'`, [up]);
  expect(seen.length === 1 && seen[0].id === fixed && seen[0].status === "corrected", "correction not shown alone");
  // revoke the class
  await mustFail(`select horsegpt.revoke_results(null, $1, 'x')`, [pub[0].class_id], /HG_NOT_ALLOWED/);
  await as("authenticated", p);
  expect((await one(`select horsegpt.revoke_results(null, $1, 'producer asked') n`, [pub[0].class_id])).n === 3, "revoke count wrong");
  await as("authenticated", other);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [pub[0].class_id]) === 0, "revoked rows still visible");
  await as("authenticated", p);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1 and status = 'revoked'`, [pub[0].class_id]) === 3, "audit stub gone");
});

await check("upload versions: a new file replaces the old one; flagged rows block publish unless an admin forces it", async () => {
  const p = await producer(), boss = await admin(), m = await member();
  const ev = await event(p);
  await as("authenticated", boss);
  const v1 = (await one(`insert into horsegpt.result_uploads (event_id) values ($1) returning id`, [ev.event])).id;
  await db.query(`insert into horsegpt.result_upload_rows (upload_id, row_no, class_name, place, horse_name, rider_name, time_seconds) values ($1, 1, 'Open 4D', 1, 'Old', 'A', 15.0)`, [v1]);
  expect((await one(`select horsegpt.upload_ready($1, true) s`, [v1])).s === "published", "admin path did not publish");
  await as("authenticated", p);
  const v2 = (await one(`insert into horsegpt.result_uploads (event_id, version, replaces_upload_id, file_path) values ($1, 2, $2, null) returning id`, [ev.event, v1])).id;
  await db.query(`insert into horsegpt.result_upload_rows (upload_id, row_no, class_name, place, horse_name, rider_name, time_seconds, issues) values ($1, 1, 'Open 4D', 1, 'New', 'A', 14.9, '{"no time code"}')`, [v2]);
  const tok = (await one(`select horsegpt.upload_rights_link($1) t`, [v2])).t;
  await as("service_role", null);
  await db.query(`select horsegpt.confirm_upload_rights($1, 'Jo')`, [tok]);
  await as("authenticated", p);
  await db.query(`select horsegpt.upload_ready($1)`, [v2]);
  await mustFail(`select horsegpt.publish_upload($1)`, [v2], /HG_ROWS_NEED_REVIEW/);
  await mustFail(`select horsegpt.publish_upload($1, true)`, [v2], /only an admin/);
  await as("authenticated", m);
  await mustFail(`select horsegpt.publish_upload($1)`, [v2], /HG_NOT_ALLOWED/);
  await as("authenticated", boss);
  expect((await one(`select horsegpt.publish_upload($1, true) n`, [v2])).n === 1, "forced publish failed");
  await as("authenticated", m);
  const r = await q(`select horse_name, status from horsegpt.results where event_id = $1`, [ev.event]);
  expect(r.length === 1 && r[0].horse_name === "New" && r[0].status === "corrected", "new version did not replace old: " + JSON.stringify(r));
  await as("authenticated", p);
  await db.query(`select horsegpt.revoke_results($1)`, [v2]);
  expect((await one(`select status from horsegpt.result_uploads where id = $1`, [v2])).status === "revoked", "upload not revoked");
});

await check("judged class: scores with no times place highest first, ties share money (20261217061000)", async () => {
  const p = await producer();
  const ev = await event(p);
  await as("authenticated", p);
  await db.query(`insert into horsegpt.class_divisions (class_id, division, purse_cents, payout_pcts) values ($1, '1D', 100000, '{50,30,20}')`, [ev.cls]);
  const ents = [];
  for (let i = 0; i < 5; i++) ents.push(await enter(await member(), ev, { riderName: "Judged " + i, horseName: "Horse " + i }));
  await as("authenticated", p);
  const scores = [218.5, 221, 221, 215, null];
  for (let i = 0; i < 5; i++) {
    await db.query(`select horsegpt.office_save_run($1, null, null, $2, $3::numeric)`, [ents[i], scores[i] === null ? "NS" : null, scores[i]]);
  }
  expect((await one(`select horsegpt.class_finalize($1, true) n`, [ev.cls])).n === 5, "finalize count wrong");
  const res = await q(`select score, place, tie_count, money_cents, division from horsegpt.results where class_id = $1 order by place nulls last, score desc`, [ev.cls]);
  const s = (v) => res.filter((r) => Number(r.score) === v);
  expect(s(221).every((r) => r.place === 1 && r.tie_count === 2 && r.money_cents === "40000"), "221 tie not 1st sharing 50%+30%: " + JSON.stringify(res));
  expect(s(218.5)[0].place === 3 && s(218.5)[0].money_cents === "20000", "218.5 should be 3rd with 20%: " + JSON.stringify(res));
  expect(s(215)[0].place === 4 && !(Number(s(215)[0].money_cents) > 0), "215 should be 4th, unpaid: " + JSON.stringify(res));
  expect(res.find((r) => r.score === null).place === null, "no-score row placed");
  const cls = await one(`select status from horsegpt.classes where id = $1`, [ev.cls]);
  expect(cls.status === "final", "class not final");
});

await check("results privacy: youth rider page privacy, entry terms with rider opt-in, suppressions, blocked producer", async () => {
  const p = await producer(), parent = await member(), m = await member(), boss = await admin();
  const ev = await event(p);
  const kidPriv = await riderPage(parent, { minor: true, visibility: "private" });
  const kidOpen = await riderPage(parent, { minor: true, visibility: "members" });
  const e1 = await enter(parent, ev, { rider: kidPriv, riderName: "J. D." });
  const e2 = await enter(parent, ev, { rider: kidOpen, riderName: "K. L." });
  const e3 = await enter(await member(), ev, { riderName: "Adult Rider" });
  await as("authenticated", p);
  for (const [e, t] of [[e1, 15.1], [e2, 15.2], [e3, 15.3]]) await db.query(`select horsegpt.office_save_run($1, $2::numeric)`, [e, t]);
  await db.query(`select horsegpt.class_finalize($1)`, [ev.cls]);
  await as("authenticated", m);
  let names = (await q(`select rider_name from horsegpt.results where class_id = $1 order by time_seconds`, [ev.cls])).map((r) => r.rider_name);
  expect(names.join(",") === "K. L.,Adult Rider", "private youth page result visible: " + names);
  const board = await q(`select rider_name from horsegpt.live_class_board($1) where slot = 'result'`, [ev.cls]);
  expect(board.some((r) => r.rider_name === "Rider") && !board.some((r) => r.rider_name === "J. D."), "live board shows a private youth name");
  await as("authenticated", parent);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [ev.cls]) === 3, "parent cannot see child's results");
  // entry terms do not cover publishing: only opted-in riders show
  await as("authenticated", p);
  await db.query(`update horsegpt.events set terms_cover_publishing = false where id = $1`, [ev.event]);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [ev.cls]) === 0, "results show without publishing terms");
  await as("authenticated", parent);
  const rid = (await one(`select id from horsegpt.results where rider_profile_id = $1`, [kidOpen])).id;
  await as("authenticated", m);
  await mustFail(`select horsegpt.result_opt_in($1, true)`, [rid], /HG_NOT_ALLOWED/);
  await as("authenticated", parent);
  await db.query(`select horsegpt.result_opt_in($1, true)`, [rid]);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [ev.cls]) === 1, "opt-in did not show the run");
  await as("authenticated", boss);
  await db.query(`insert into horsegpt.suppressions (target_kind, value) values ('rider_profile', $1)`, [kidOpen]);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [ev.cls]) === 0, "suppressed rider still shows");
});

await check("app runs: private by default, shared to the barn team or members, verified by the show office, never self-verified", async () => {
  const p = await producer(), a = await member(), t = await member(), m = await member();
  const ev = await event(p);
  const h = await horse(a);
  await as("authenticated", a);
  const tie = (await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [h, t])).id;
  await mustFail(`insert into horsegpt.app_runs (run_on, verification) values (current_date, 'verified')`, [], /permission denied/);
  await mustFail(`insert into horsegpt.app_runs (run_on, proof_path) values (current_date, $1)`, [`${m}/sheet.jpg`], /app_runs_proof_own_folder/);
  const r1 = (await one(`insert into horsegpt.app_runs (animal_id, event_id, event_name, run_on, time_seconds, time_text, place, money_cents, entry_fee_cents, proof_path)
     values ($1, $2, 'Winter Jackpot', '2026-11-01', 15.333, '15.333', 1, 25000, 5000, $3) returning id`, [h, ev.event, `${a}/sheet.jpg`])).id;
  const r2 = (await one(`insert into horsegpt.app_runs (animal_id, event_name, run_on, time_seconds, money_cents, visibility, source, report_date)
     values ($1, 'Equi-Stat report', '2025-06-01', 14.9, 100000, 'team', 'report_equistat', '2026-10-01') returning id`, [h])).id;
  await as("authenticated", t);
  await db.query(`select horsegpt.tie_respond($1, true)`, [tie]);
  expect(await n(`select count(*) n from horsegpt.app_runs`) === 1, "barn team should see only the team run");
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.app_runs`) === 0, "member sees private runs");
  await as("authenticated", a);
  await db.query(`update horsegpt.app_runs set visibility = 'members' where id = $1`, [r1]);
  await mustFail(`update horsegpt.app_runs set verification = 'verified' where id = $1`, [r1], /permission denied/);
  await db.query(`select horsegpt.app_run_request_verify($1)`, [r1]);
  await mustFail(`select horsegpt.app_run_verify($1, true)`, [r1], /HG_NOT_ALLOWED/);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.app_runs`) === 1, "shared run not visible to members");
  await mustFail(`select horsegpt.app_run_verify($1, true)`, [r1], /HG_NOT_ALLOWED/);
  const d = await db.query(`delete from horsegpt.app_runs`);
  expect(d.rowCount === 0, "member deleted someone's run");
  await as("authenticated", p);
  await db.query(`select horsegpt.app_run_verify($1, true)`, [r1]);
  await as("authenticated", a);
  expect((await one(`select verification from horsegpt.app_runs where id = $1`, [r1])).verification === "verified", "not verified");
  void r2;
});

await check("rider claims ('these are all me'): claimer owns the page; admin approves; rows get the rider page", async () => {
  const p = await producer(), a = await member(), b = await member(), boss = await admin();
  const ev = await event(p);
  const e1 = await enter(await member(), ev, { riderName: "Pat Rider" });
  const e2 = await enter(await member(), ev, { riderName: "Pat Rider" });
  await as("authenticated", p);
  const ids = [];
  for (const e of [e1, e2]) ids.push((await one(`select horsegpt.office_save_run($1, 15.5) id`, [e])).id);
  await db.query(`select horsegpt.class_finalize($1)`, [ev.cls]);
  const page = await riderPage(a, { name: "Pat Rider" });
  const bpage = await riderPage(b);
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.rider_claims (rider_profile_id, result_ids) values ($1, $2)`, [bpage, ids], /row-level security/);
  await mustFail(`insert into horsegpt.rider_claims (rider_profile_id, result_ids, status) values ($1, $2, 'approved')`, [page, ids], /permission denied/);
  const c = (await one(`insert into horsegpt.rider_claims (rider_profile_id, result_ids, rider_name) values ($1, $2, 'Pat Rider') returning id`, [page, ids])).id;
  await mustFail(`select horsegpt.admin_decide_rider_claim($1, true)`, [c], /Only an admin/);
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.rider_claims`) === 0, "others see claims");
  await as("authenticated", boss);
  expect((await one(`select horsegpt.admin_decide_rider_claim($1, true) n`, [c])).n === 2, "claim did not tie rows");
  await as("authenticated", a);
  const rec = await q(`select * from horsegpt.competition_record(null, $1)`, [page]);
  expect(rec.some((r) => r.yr === null && r.runs === 2), "rider record missing totals row: " + JSON.stringify(rec));
});

await check("records, earnings, money lines, personal bests, leaderboards, registry earnings, AI results", async () => {
  const p = await producer(), a = await member(), m = await member();
  const ev = await event(p, { starts_on: "2026-06-01" });
  const h = await horse(a, { name: "MORNING MESA" });
  await as("authenticated", a);
  await db.query(`insert into horsegpt.horse_links (animal_id, registry_horse_id, is_primary) values ($1, 'REG-HS', true)`, [h]);
  const e = await enter(a, ev, { animal: h, horseName: "MORNING MESA", riderName: "Pat" });
  const other = await enter(await member(), ev, { horseName: "Other", riderName: "Lee" });
  await as("authenticated", p);
  await db.query(`update horsegpt.entries set status = 'paid' where id = $1`, [e]);
  await db.query(`insert into horsegpt.class_divisions (class_id, division, purse_cents, payout_pcts) values ($1, '1D', 100000, '{60,40}')`, [ev.cls]);
  const rid = (await one(`select horsegpt.office_save_run($1, 15.0) id`, [e])).id;
  await db.query(`select horsegpt.office_save_run($1, 15.2)`, [other]);
  await db.query(`select horsegpt.class_finalize($1)`, [ev.cls]);
  await as("authenticated", a);
  await db.query(`insert into horsegpt.app_runs (animal_id, event_name, run_on, time_seconds, money_cents, source, report_date, matched_result_id)
                  values ($1, 'Same run from report', '2026-06-01', 15.0, 60000, 'report_equistat', '2026-10-01', $2),
                         ($1, 'Older report row', '2024-05-01', 14.8, 20000, 'report_equistat', '2026-10-01', null)`, [h, rid]);
  const earn = await q(`select * from horsegpt.earnings_summary($1)`, [h]);
  const ours = earn.find((r) => r.kind === "results"), rep = earn.find((r) => r.kind === "added_by_rider");
  expect(ours.money_cents === "60000" && ours.since === null || ours.money_cents === "60000", "our earnings wrong: " + JSON.stringify(earn));
  expect(rep.money_cents === "20000" && rep.runs === 1, "matched report row double-counted: " + JSON.stringify(rep));
  const lines = await q(`select * from horsegpt.money_lines($1)`, [h]);
  const net = lines.reduce((s, r) => s + Number(r.amount_cents), 0);
  expect(net === 60000 - 10000 + 20000, "net wrong: " + net + " " + JSON.stringify(lines));
  const pb = await q(`select * from horsegpt.personal_bests($1)`, [h]);
  expect(pb.some((r) => r.time_seconds === "14.800"), "personal best wrong: " + JSON.stringify(pb));
  const rec = await q(`select * from horsegpt.competition_record($1)`, [h]);
  expect(rec.some((r) => r.yr === 2026 && r.source === "horsegpt" && r.wins === 1), "record wrong");
  await as("authenticated", m);
  const lb = await q(`select * from horsegpt.leaderboard('horse', 'barrels', '1D', 2026)`);
  expect(lb[0].name === "MORNING MESA" && lb[0].rank === 1 && lb[0].money_cents === "60000", "leaderboard wrong: " + JSON.stringify(lb));
  const lr = await q(`select * from horsegpt.leaderboard('rider')`);
  expect(lr.length === 2, "rider leaderboard wrong");
  const reg = await q(`select * from horsegpt.earnings_by_registry_ids(array['REG-HS'])`);
  expect(reg.length === 1 && reg[0].money_cents === "60000", "registry earnings wrong");
  expect((await q(`select * from horsegpt.ai_results_search('morning')`)).length === 1, "AI search missed");
  await as("authenticated", p);
  await db.query(`update horsegpt.classes set let_ai_use = false where id = $1`, [ev.cls]);
  await as("authenticated", m);
  expect((await q(`select * from horsegpt.ai_results_search('morning')`)).length === 0, "AI switch ignored");
  expect((await q(`select * from horsegpt.app_runs`)).length === 0, "member sees private report rows");
  const season = await q(`select * from horsegpt.producer_season_report(2026)`);
  expect(season.length === 0, "member gets someone's season report");
});

await check("event search: text, dates, state, distance and status tags; drafts never listed", async () => {
  const p = await producer(), m = await member();
  await event(p, { name: "Cowtown Classic", starts_on: "2027-03-01", close: new Date(Date.now() + 2 * 86400000).toISOString() });
  await as("authenticated", p);
  await db.query(`insert into horsegpt.events (name, slug, starts_on) values ('Cowtown Draft', 'cowtown-draft', '2027-03-02')`);
  await as("authenticated", m);
  const r = await q(`select * from horsegpt.event_search('cowtown', '2027-01-01', '2027-12-31', 'tx', 32.75, -97.33, 50)`);
  expect(r.length === 1 && /^closes_in_\dd$/.test(r[0].status_tag) && Number(r[0].distance_km) < 50, "search wrong: " + JSON.stringify(r));
  expect((await q(`select * from horsegpt.event_search('cowtown', null, null, 'OK')`)).length === 0, "state filter ignored");
});

await check("share links and public pages: server resolves tokens; public pages show released results with youth initials only", async () => {
  const p = await producer(), a = await member(), parent = await member(), m = await member();
  const ev = await event(p);
  const h = await horse(a, { name: "Public Horse" });
  const priv = await horse(a, { visibility: "private" });
  const kid = await riderPage(parent, { minor: true });
  await as("authenticated", p);
  await db.query(`update horsegpt.events set show_public = true where id = $1`, [ev.event]);
  const slug = (await one(`select slug from horsegpt.events where id = $1`, [ev.event])).slug;
  const e1 = await enter(a, ev, { animal: h, horseName: "Public Horse", riderName: "Adult" });
  const e2 = await enter(parent, ev, { rider: kid, riderName: "Jane Doe Fullname" });
  await as("authenticated", p);
  await db.query(`select horsegpt.office_save_run($1, 15.0)`, [e1]);
  await db.query(`select horsegpt.office_save_run($1, 15.4)`, [e2]);
  await db.query(`select horsegpt.class_finalize($1)`, [ev.cls]);
  await as("authenticated", a);
  const tok = (await one(`select horsegpt.share_link_create('pedigree', $1, 30) t`, [h])).t;
  await as("authenticated", m);
  await mustFail(`select horsegpt.share_link_create('horse', $1)`, [priv], /HG_NOT_ALLOWED/);
  expect(await n(`select count(*) n from horsegpt.share_links`) === 0, "member sees others' share links");
  await as("service_role", null);
  const res = await one(`select * from horsegpt.share_link_resolve($1)`, [tok]);
  expect(res.kind === "pedigree" && res.target_id === h, "token not resolved");
  const page = (await one(`select horsegpt.public_event_page($1) j`, [slug])).j;
  const rows = page.classes[0].results;
  expect(rows.length === 2 && rows.some((r) => r.rider === "J. D.") && !rows.some((r) => r.rider === "Jane Doe Fullname"), "youth name on public page: " + JSON.stringify(rows));
  const hp = (await one(`select horsegpt.public_horse_results($1) j`, [h])).j;
  expect(hp.horse.name === "Public Horse" && hp.results.length === 1, "public horse page wrong");
  expect((await one(`select horsegpt.public_horse_results($1) j`, [priv])).j === null, "private horse has a public page");
  await as("authenticated", a);
  const sid = (await one(`select id from horsegpt.share_links`)).id;
  await db.query(`select horsegpt.share_link_revoke($1)`, [sid]);
  await as("service_role", null);
  expect((await q(`select * from horsegpt.share_link_resolve($1)`, [tok])).length === 0, "revoked token still works");
  await as("authenticated", p);
  await db.query(`update horsegpt.events set show_public = false where id = $1`, [ev.event]);
  await as("service_role", null);
  expect((await one(`select horsegpt.public_event_page($1) j`, [slug])).j === null, "non-public event has a public page");
});

await check("watches and alerts: watchers_for finds followers of a rider; search and name check helpers", async () => {
  const a = await member(), b = await member();
  const page = await riderPage(a);
  await horse(a, { name: "Firewater Flash" });
  await as("authenticated", b);
  await db.query(`insert into horsegpt.watches (target_kind, profile_id, alert_kinds, channel) values ('rider_profile', $1, '{up_next,results}', 'both')`, [page]);
  const s = await q(`select * from horsegpt.animal_search('firewater')`);
  expect(s.length === 1, "animal search missed");
  const nc = await one(`select * from horsegpt.animal_name_check('Firewater Flash')`);
  expect(nc.exact_count === 1, "name check wrong");
  const nc2 = await one(`select * from horsegpt.animal_name_check('Firewater Flame')`);
  expect(nc2.exact_count === 0 && nc2.similar_names.includes("Firewater Flash"), "similar names missing");
  await as("service_role", null);
  const w = await q(`select * from horsegpt.watchers_for('rider_profile', $1, 'up_next')`, [page]);
  expect(w.length === 1 && w[0].user_id === b && w[0].channel === "both", "watchers wrong");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
