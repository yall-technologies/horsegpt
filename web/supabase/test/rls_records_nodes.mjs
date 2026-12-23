// One set of records: every record gets an ID, saved ties become links, and privacy follows the record.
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

async function asSystem(uid) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid, role: "authenticated" }) : ""]);
}
const links = async (from, relation) => (await db.query(
  "select to_uuid from core.graph_edges where from_uuid = $1 and relation_type = $2 and is_active and (valid_to is null or valid_to > now()) order by to_uuid", [from, relation],
)).rows.map((r) => r.to_uuid).join();
const node = (id) => one("select entity_type, kind, label, visibility from ident.things where thing_uuid = $1", [id]);
const noErrors = async () => same((await one("select count(*)::int n from core.event_dlq where dedupe_key ~ '^(node|producer|register)-'")).n, 0, "sync errors");
const tie = async (horseId, who, role, extra = "members") => (await one(
  "insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, source, visibility) values ($1, $2, $3, 'view', 'active', 'user', $4) returning id", [horseId, who, role, extra])).id;
const show = async (owner) => (await one(
  "insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ($1, 'Sample Show', 'sample-show-' || substr(md5(random()::text), 1, 8), current_date, 'draft') returning id", [owner])).id;

await check("producer: gets an ID when they apply, their shows link to it, and a page takes over", async () => {
  const a = await member("Ann");
  await asSystem(a);
  const e = await show(a);
  same(await links(e, "produced_by"), "", "no producer yet");
  const app = (await one("insert into horsegpt.producer_applications (user_id, org_name) values ($1, 'Sample Arena') returning id", [a])).id;
  same(JSON.stringify(await node(app)), JSON.stringify({ entity_type: "organization", kind: "producer", label: "Sample Arena", visibility: "private" }), "producer node");
  same(await links(e, "produced_by"), "", "an application nobody approved does not count");
  await db.query("update horsegpt.producer_applications set status = 'approved' where id = $1", [app]);
  same((await node(app)).visibility, "members", "approved producer shows to members");
  same(await links(e, "produced_by"), app, "show linked to the approved producer");
  const page = (await one("insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'producer', 'Sample Arena', 'sample-arena-page') returning id", [a])).id;
  await db.query("update horsegpt.producer_applications set profile_id = $2 where id = $1", [app, page]);
  same(await links(e, "produced_by"), page, "show moved to the producer's page");
  same(await links(app, "same_as"), page, "application and page are one producer");
  await noErrors();
});

await check("ties: two trainers and a co-owner all show, and an ended tie closes only its own link", async () => {
  const [a, b, c] = [await member("Ann"), await member("Ben"), await member("Cam")];
  const h = await horse(a);
  const [t1] = [await tie(h, b, "trainer"), await tie(h, c, "trainer")];
  await tie(h, c, "co_owner");
  same(await links(h, "trained_by"), [b, c].sort().join(), "both trainers");
  same(await links(h, "owned_by"), [a, c].sort().join(), "owner and co-owner");
  await db.query("update horsegpt.animals set name = 'Renamed Horse' where id = $1", [h]);
  same(await links(h, "owned_by"), [a, c].sort().join(), "co-owner kept after the horse is edited");
  await db.query("update horsegpt.animal_ties set status = 'ended', end_date = current_date where id = $1", [t1]);
  same(await links(h, "trained_by"), c, "one trainer left");
  await noErrors();
});

await check("privacy: a private tie or horse shows its links only to the people on them", async () => {
  const [a, b, c] = [await member("Ann"), await member("Ben"), await member("Cam")];
  const [h, quiet] = [await horse(a), await horse(a)];
  await tie(h, b, "trainer");
  await tie(quiet, b, "trainer", "private");
  const seen = async (uid, id) => {
    await as("authenticated", uid);
    const n = (await one("select count(*)::int n from horsegpt.graph_edges where from_uuid = $1 and relation_type = 'trained_by'", [id])).n;
    await db.query("reset role");
    return n;
  };
  same([await seen(c, h), await seen(c, quiet), await seen(b, quiet)].join(), "1,0,1", "member, member on private tie, the trainer");
  await asSystem(a);
  await db.query("update horsegpt.animals set visibility = 'private' where id = $1", [h]);
  same([await seen(c, h), await seen(a, h)].join(), "0,1", "after the horse goes private");
});

await check("Coggins: only a current one that isn't positive counts, and other members can't see care records", async () => {
  const [a, b] = [await member("Ann"), await member("Ben")];
  await asSystem(a);
  const care = async (h, on, result) => (await one(
    "insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_by) values ($1, 'travel', 'coggins', $2::date, $3, $4) returning id",
    [h, on, JSON.stringify(result ? { result } : {}), a])).id;
  const ready = async (h) => { await as("authenticated", a); const r = (await one("select horsegpt.lane2_coggins_ready($1) r", [h])).r; await asSystem(a); return r; };
  const today = (await one("select current_date::text d")).d;
  const old = (await one("select (current_date - interval '13 months')::date::text d")).d;
  const [current, expired, positive, pending] = [await horse(a), await horse(a), await horse(a), await horse(a)];
  await asSystem(a);
  const rec = await care(current, today, "Negative");
  const past = await care(expired, old);
  await care(positive, today, "Positive");
  await care(pending, today, "Pending");
  same([await ready(current), await ready(expired), await ready(positive), await ready(pending)].join(), "true,false,false,false", "current, expired, positive, pending");
  same(await links(past, "about"), expired, "an expired Coggins stays on the horse's record");
  same((await node(rec)).kind, "coggins", "care record has its own ID");
  await as("authenticated", b);
  same((await one("select count(*)::int n from horsegpt.registered_things where thing_uuid = $1", [rec])).n, 0, "another member sees the care record");
  same((await one("select count(*)::int n from horsegpt.graph_edges where from_uuid = $1", [rec])).n, 0, "another member sees its links");
  await db.query("reset role");
  await noErrors();
});

await check("entries: linked to show, class, horse and member; Admin's switch closes and restores the links", async () => {
  const [a, boss] = [await member("Ann"), await admin()];
  const h = await horse(a);
  await asSystem(a);
  const e = await show(a);
  const cls = (await one("insert into horsegpt.classes (event_id, name) values ($1, 'Open 4D') returning id", [e])).id;
  const entry = (await one("insert into horsegpt.entries (event_id, class_id, entrant_id, animal_id) values ($1, $2, $3, $4) returning id", [e, cls, a, h])).id;
  same(await links(entry, "entered_in"), [e, cls].sort().join(), "show and class");
  same(await links(entry, "ran_as"), h, "horse");
  same(await links(entry, "entered_by"), a, "member");
  await as("authenticated", boss);
  await db.query("select horsegpt.graph_toggle_pathway('entry_horse', false, 'test')");
  await db.query("reset role");
  same(await links(entry, "ran_as"), "", "switched off");
  await as("authenticated", boss);
  await db.query("select horsegpt.graph_toggle_pathway('entry_horse', true, 'test')");
  await asSystem(a);
  same(await links(entry, "ran_as"), h, "switched back on");
  await db.query("delete from horsegpt.entries where id = $1", [entry]);
  same(await node(entry), undefined, "deleted entry leaves the register");
  await noErrors();
});

await check("barn invites: no role link until accepted, and it closes when the person is removed", async () => {
  const [a, b] = [await member("Ann"), await member("Ben")];
  await asSystem(a);
  const barn = (await one("insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Barn', 'sample-barn-page') returning id", [a])).id;
  const m = (await one("insert into horsegpt.barn_members (barn_id, user_id, role) values ($1, $2, 'staff') returning id", [barn, b])).id;
  same(await links(b, "holds_role"), "", "invite not accepted");
  await db.query("update horsegpt.barn_members set accepted_at = now() where id = $1", [m]);
  same(await links(b, "holds_role"), barn, "accepted");
  await db.query("update horsegpt.barn_members set removed_at = now() where id = $1", [m]);
  same(await links(b, "holds_role"), "", "removed");
  await noErrors();
});

await check("the node list is for admins only", async () => {
  const a = await member("Ann");
  const count = "select count(*)::int n from core.node_sources";
  await as("authenticated", a);
  await db.query("savepoint s");
  const seen = await db.query(count).then((r) => r.rows[0].n, () => 0);
  await db.query("rollback to savepoint s");
  same(seen, 0, "member");
});

console.log(`${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
