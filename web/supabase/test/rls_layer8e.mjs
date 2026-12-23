// Layer 8E: public edges are readable, lockbox edges stay hidden, members cannot toggle pathways.
import pg from "pg";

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
  await db.query("select set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}

await check("graph_pathways seeded", async () => {
  const { rows } = await db.query("select count(*)::int as n from core.graph_pathways");
  if (rows[0].n < 1) throw new Error("expected seeded pathways");
});

await check("anon can read public graph_edges view grant", async () => {
  await as("anon", null);
  await db.query("select edge_uuid from horsegpt.graph_edges limit 1");
});

await check("member cannot toggle a pathway", async () => {
  await as("authenticated", "00000000-0000-4000-8000-000000000099");
  try {
    await db.query("select horsegpt.graph_toggle_pathway('my_horses_owned_by', false, 'nope')");
    throw new Error("expected toggle to fail");
  } catch (e) {
    if (!String(e.message).includes("admin") && e.code !== "42501") throw e;
  }
});

async function member(first) {
  await db.query("reset role");
  const email = `${first}-${Math.random().toString(36).slice(2)}@example.test`;
  const { rows: [inv] } = await db.query("insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code", [email]);
  const meta = { invite_code: inv.code, first_name: first, last_name: "Sample", residence_state: "TX", is_18_plus: true };
  const { rows: [u] } = await db.query("insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), $1, $2) returning id", [email, meta]);
  return u.id;
}
async function admin() {
  const id = await member("Boss");
  await db.query("insert into horsegpt.admins (user_id) values ($1)", [id]);
  return id;
}
async function horse(owner, visibility = "members") {
  await db.query("reset role");
  const { rows: [a] } = await db.query("insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Sample Horse', $2) returning id", [owner, visibility]);
  return a.id;
}
const one = async (q, p = []) => (await db.query(q, p)).rows[0];
const same = (got, want, what) => { if (got !== want) throw new Error(`${what}: got ${got}, wanted ${want}`); };
async function refused(q, p, pattern) {
  await db.query("savepoint s");
  try { await db.query(q, p); } catch (e) {
    await db.query("rollback to savepoint s");
    if (!pattern.test(e.message)) throw new Error(`wrong refusal: ${e.message}`);
    return;
  }
  throw new Error(`not refused: ${q}`);
}
const EDGE = "select horsegpt.graph_upsert_temporal_edge($1, 'animal', $2, $3, 'person', 'verified', 'members', 1)";

await check("register: a new horse gets its own UUID row and owner link; a transfer and a delete keep them right", async () => {
  const [a, b] = [await member("Ann"), await member("Ben")];
  const h = await horse(a);
  same((await one("select owner_user_id o from ident.things where thing_uuid = $1", [h])).o, a, "registered owner");
  same((await one("select owner_user_id o from ident.things where thing_uuid = $1", [a])).o, a, "member registered");
  await db.query("select set_config('horsegpt.allow_transfer', 'on', true)");
  await db.query("update horsegpt.animals set owner_id = $2 where id = $1", [h, b]);
  const { rows } = await db.query("select to_uuid from core.graph_edges where from_uuid = $1 and relation_type = 'owned_by' and is_active", [h]);
  same(rows.length === 1 && rows[0].to_uuid, b, "one active owner link");
  await db.query("delete from horsegpt.animals where id = $1", [h]);
  same((await one("select count(*)::int n from ident.things where thing_uuid = $1", [h])).n, 0, "register row after delete");
  same((await one("select count(*)::int n from core.event_dlq where dedupe_key like 'register-%'")).n, 0, "register errors");
});

await check("register privacy: a private horse and its owner link are hidden from others, on every graph door", async () => {
  const [a, b] = [await member("Ann"), await member("Ben")];
  const [open, hidden] = [await horse(a), await horse(a, "private")];
  const sees = async (h) => [
    (await one("select count(*)::int n from horsegpt.things where thing_uuid = $1", [h])).n,
    (await one("select count(*)::int n from horsegpt.graph_edges where from_uuid = $1", [h])).n,
    (await one("select count(*)::int n from horsegpt.graph_traverse($1, null, null, null)", [h])).n,
  ].join();
  await as("authenticated", b);
  same(await sees(open), "1,1,1", "member sees a members horse");
  same(await sees(hidden), "0,0,0", "member sees a private horse");
  await as("authenticated", a);
  same(await sees(hidden), "1,1,1", "owner sees own private horse");
  await as("anon", null);
  // Signed-out visitors read the views only; whether they may call graph_traverse at all is a separate grant.
  same((await one("select count(*)::int n from horsegpt.things where thing_uuid = $1", [open])).n, 0, "signed-out visitor, members horse");
  same((await one("select count(*)::int n from horsegpt.graph_edges where from_uuid = $1", [open])).n, 0, "signed-out visitor, members horse links");
  await db.query("select count(*) from horsegpt.field_values");
  await db.query("select count(*) from core.slug_history");
  await db.query("reset role");
  const { id: page } = await one("insert into horsegpt.profiles (owner_id, kind, slug, name, audience) values ($1, 'farm', 'sample-reg-farm', 'Sample Farm', 'public') returning id", [a]);
  await as("anon", null);
  same((await one("select count(*)::int n from horsegpt.things where thing_uuid = $1", [page])).n, 1, "signed-out visitor, public page");
});

await check("links: only the owner or an admin can write one, and nobody can take ownership with it", async () => {
  const [a, b, boss] = [await member("Ann"), await member("Ben"), await admin()];
  const h = await horse(a);
  await as("authenticated", b);
  await refused(EDGE, [h, "owned_by", b], /owner or an admin/);
  await as("authenticated", a);
  await refused(EDGE, [h, "owned_by", b], /ownership transfer/);
  await db.query(EDGE, [h, "trained_by", b]);
  await as("authenticated", boss);
  await db.query(EDGE, [h, "ridden_by", b]);
  await db.query("reset role");
  same((await one("select provenance_kind p from core.graph_edges where from_uuid = $1 and relation_type = 'trained_by'", [h])).p, "given", "owner can't self-verify");
});

await check("dynamic fields: admin adds one, the owner fills it in, strangers and wrong answers are refused", async () => {
  const [a, b, boss] = [await member("Ann"), await member("Ben"), await admin()];
  const h = await horse(a);
  const def = "select horsegpt.field_definition_upsert($1, 'animal', $2, 'Sample field', $3, $4, $5, $6, false, 1, null, true, 'test field') id";
  await as("authenticated", b);
  await refused(def, [null, "temper", "text", "public", null, null], /Only an admin/);
  await refused(def, [null, "temper", "text", "public", h, null], /Only an admin/);
  await as("authenticated", boss);
  await refused(def, [null, "temper", "select", "public", null, ["calm"]], /at least 2/);
  const pick = (await one(def, [null, "temper", "select", "public", null, ["hot", "calm\r", "hot", ""]])).id;
  same((await one("select options_json::text o from horsegpt.field_definitions where id = $1", [pick])).o, '["hot", "calm"]', "choices in typed order");
  const chip = (await one(def, [null, "chip_no", "id_number", "owner_only", null, null])).id;
  const save = "select horsegpt.field_value_save($1, $2, $3, 'test value')";
  await as("authenticated", b);
  await refused(save, [h, pick, "calm"], /Only the owner/);
  await as("authenticated", a);
  await refused(save, [h, pick, "purple"], /check the answer/);
  await refused(save, [a, pick, "calm"], /another kind/);
  await db.query(save, [h, pick, "calm"]);
  await db.query(save, [h, chip, "111"]);
  await db.query(save, [h, chip, "222"]);
  const seen = "select count(*)::int n from horsegpt.field_values where entity_uuid = $1";
  same((await one(seen, [h])).n, 2, "owner sees both");
  await as("authenticated", b);
  same((await one(seen, [h])).n, 1, "others see the public one");
  await as("authenticated", boss);
  await refused(def, [pick, "temper", "text", "public", null, null], /type is fixed/);
  await db.query("reset role");
  same((await one("select string_agg(source_key, ',') k from ident.source_ids where thing_uuid = $1", [h])).k, "222", "old ID number replaced");
  await as("authenticated", a);
  await db.query(save, [h, chip, ""]);
  await db.query("reset role");
  same((await one("select count(*)::int n from ident.source_ids where thing_uuid = $1", [h])).n, 0, "cleared ID number");
});

await check("health check: every table has a UUID and nothing is unregistered", async () => {
  const a = await member("Ann");
  await horse(a);
  await as("authenticated", await admin());
  const r = await one("select * from horsegpt.graph_health_check()");
  same(r.tables_missing_uuid, 0, "tables without a UUID");
  same(r.stale_tables, 0, "records not registered");
});

await db.end();
if (failures.length) {
  console.log(`${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`${passed} passed`);
