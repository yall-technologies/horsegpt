// One set of records: every record gets an ID, saved ties become links, and privacy follows the record.
import pg from "pg";
import { readFileSync } from "node:fs";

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

// The same reads the chat makes as the signed-in member, with the columns taken from its own file.
await check("AI lookups: another member's private, team or blocked records never come back", async () => {
  const cols = /COLS = "([a-z_,]+)"/.exec(readFileSync(new URL("../../src/features/uploads-documents/domain/app-records-shared.ts", import.meta.url), "utf8"))[1];
  const [a, b, c] = [await member("Ann"), await member("Ben"), await member("Cam")];
  const page = async (visibility) => (await one(
    "insert into horsegpt.profiles (owner_id, kind, name, slug, visibility) values ($1, 'farm', 'Sample Farm', 'sample-' || substr(md5(random()::text), 1, 8), $2) returning id", [a, visibility])).id;
  const [open, quiet, ids] = [await page("members"), await page("private"), [await horse(a), await horse(a, "team"), await horse(a, "private")]];
  await asSystem(a);
  await db.query("update horsegpt.animals set farm_id = $2 where id = any($1)", [ids, open]);
  await db.query("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_by) values ($1, 'travel', 'coggins', current_date, '{}', $2)", [ids[0], a]);
  await db.query("insert into horsegpt.horse_shares (animal_id, user_id, role, granted_by) values ($1, $2, 'vet', $3)", [ids[2], c, a]);
  const found = async (uid) => {
    await as("authenticated", uid);
    const count = async (q, p) => (await db.query(q, p)).rowCount, got = [
      await count(`select ${cols} from horsegpt.animals where hidden_at is null and name ilike '%Sample Horse%' and id = any($1)`, [ids]),
      await count(`select ${cols} from horsegpt.animals where farm_id = $1 and hidden_at is null`, [open]),
      await count("select id, slug, kind, name, city, state, about from horsegpt.profiles where name ilike '%Sample Farm%' and id = any($1)", [[open, quiet]]),
      await count("select animal_id, role from horsegpt.horse_shares where animal_id = any($1)", [ids]),
      await count("select id from horsegpt.care_records where animal_id = any($1)", [ids]),
    ];
    await db.query("reset role");
    return got.join();
  };
  same(await found(a), "3,3,2,1,1", "the owner finds everything");
  same(await found(b), "1,1,1,0,0", "another member finds only what is shared with members");
  await asSystem(a);
  await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [b, a]);
  same(await found(b), "0,0,0,0,0", "after a block");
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

await check("every table is a home, a link or a node source, wired with a trigger and a UUID on each row", async () => {
  const homes = ["animals", "accounts", "profiles", "events", "lane2_entries"];
  const ties = ["animal_ties", "animal_parentage", "barn_horses", "barn_members", "follows"];
  const rows = async (q, p = []) => (await db.query(q, p)).rows.map((r) => r.x).join(", ");
  same(await rows(`select c.relname x from pg_class c where c.relnamespace = 'horsegpt'::regnamespace and c.relkind in ('r', 'p')
    and c.relname <> all ($1) and not exists (select 1 from core.node_sources n where n.home_table = c.relname) order by 1`, [[...homes, ...ties]]), "", "tables with no node");
  same(await rows(`select c.relname x from pg_class c where c.relnamespace = 'horsegpt'::regnamespace and c.relkind in ('r', 'p')
    and not exists (select 1 from pg_trigger t join pg_proc f on f.oid = t.tgfoid where t.tgrelid = c.oid and f.proname in ('sync_node_trigger', 'register_home_trigger')) order by 1`), "", "tables with no trigger");
  same(await rows(`select n.home_table x from core.node_sources n where not exists (
    select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
     where i.indrelid = ('horsegpt.' || n.home_table)::regclass and i.indisunique and i.indnatts = 1 and a.attname = n.id_column and a.atttypid = 'uuid'::regtype)`), "", "tables with no single row ID");
  same(await rows(`select n.home_table || '.' || k x from core.node_sources n
    cross join lateral unnest(n.key_columns || array_remove(array[n.kind_column, n.label_column, n.owner_column, n.visibility_column], null)) k
    where not exists (select 1 from pg_attribute a where a.attrelid = ('horsegpt.' || n.home_table)::regclass and a.attname = k and not a.attisdropped)`), "", "node columns that do not exist");
  same(await rows(`select p.pathway_key || '.' || k x from core.graph_pathways p cross join lateral unnest(p.key_columns || p.to_columns || p.from_column) k
    where p.source_table is not null and k <> 'typed_name_uuid' and not exists (
      select 1 from pg_attribute a where a.attrelid = ('horsegpt.' || p.source_table)::regclass and a.attname = k and not a.attisdropped)`), "", "pathway columns that do not exist");
});

await check("a block is a node, and the person it is about never sees the link", async () => {
  const [a, b, boss] = [await member("Ann"), await member("Ben"), await admin()];
  await asSystem(a);
  const { row_uuid: id } = await one("insert into horsegpt.blocks (blocker, blocked) values ($1, $2) returning row_uuid", [a, b]);
  same((await node(id)).visibility, "private", "node");
  same(await links(id, "involves"), b, "link to the person");
  const seen = async (role, uid) => {
    await as(role, uid);
    return (await one("select count(*)::int n from horsegpt.graph_edges where from_uuid = $1 and relation_type = 'involves'", [id])).n;
  };
  same(await seen("authenticated", a), 1, "the member who blocked");
  same(await seen("authenticated", boss), 1, "admin");
  same(await seen("authenticated", b), 0, "the person blocked");
  same((await one("select count(*)::int n from horsegpt.things where thing_uuid = $1", [id])).n, 0, "their view of the node");
  await asSystem(a);
  await db.query("delete from horsegpt.blocks where row_uuid = $1", [id]);
  same(await node(id), undefined, "a deleted block leaves the register");
  await noErrors();
});

await check("a trainer typed as a name gets one private node, and the link moves when they join", async () => {
  const [a, t] = [await member("Ann"), await member("Tess")];
  const [h1, h2] = [await horse(a), await horse(a)];
  await asSystem(a);
  const named = async (h, name) => (await one(
    "insert into horsegpt.animal_ties (animal_id, party_name, role, permission, status, source) values ($1, $2, 'trainer', 'view', 'active', 'user') returning id", [h, name])).id;
  const first = await named(h1, "Sample Trainer");
  await named(h2, " sample  trainer ");
  const id = await links(h1, "trained_by");
  same(await links(h2, "trained_by"), id, "one person for both horses");
  const n = await node(id);
  same(`${n.entity_type} ${n.kind} ${n.visibility}`, "person typed_name private", "node");
  await db.query("update horsegpt.animal_ties set party_user_id = $1, party_name = null where id = $2", [t, first]);
  same(await links(h1, "trained_by"), t, "after they join");
  await noErrors();
});

await check("records that point to each other by a word are linked too", async () => {
  const a = await member("Ann");
  await asSystem(a);
  const q = await one("select id question_id, row_uuid from horsegpt.setup_questions order by id limit 1");
  const ans = await one("insert into horsegpt.setup_answers (user_id, question_id, skipped, session_id) values ($1, $2, true, gen_random_uuid()) returning row_uuid", [a, q.question_id]);
  same(await links(ans.row_uuid, "part_of"), q.row_uuid, "answer to question");
  await noErrors();
});

await check("giant lists: a row becomes a node when an admin looks it up, and only for an admin", async () => {
  const [a, boss] = [await member("Ann"), await admin()];
  await asSystem(null);
  const { row_uuid: id } = await one("insert into horsegpt.ai_usage (user_id) values ($1) returning row_uuid", [a]);
  same(await node(id), undefined, "no node yet");
  await as("authenticated", a);
  await db.query("savepoint s");
  same(await db.query("select * from horsegpt.admin_find_nodes($1, 5)", [id]).then(() => "ran", (e) => e.code), "42501", "member");
  await db.query("rollback to savepoint s");
  await as("authenticated", boss);
  const found = await one("select home_table from horsegpt.admin_find_nodes($1, 5)", [id]);
  same(found?.home_table, "horsegpt.ai_usage", "admin finds it");
  same((await one("select other_uuid from horsegpt.admin_node_links($1, 5)", [id])).other_uuid, a, "and its member");
  await noErrors();
});

console.log(`${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
