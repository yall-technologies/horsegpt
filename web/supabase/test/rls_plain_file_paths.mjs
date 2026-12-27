// A saved file address is a plain one, in every table that names a stored file, by any way in.
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function as(uid) {
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
  await db.query("set local role authenticated");
}
async function refusal(sql, params) {
  await db.query("savepoint s");
  try { await db.query(sql, params); await db.query("release savepoint s"); return null; }
  catch (e) { await db.query("rollback to savepoint s"); return e.message; }
}
async function member() {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
const make = async (uid, table, row) => {
  await as(uid);
  const cols = Object.keys(row);
  return (await one(`insert into horsegpt.${table} (${cols}) values (${cols.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(row))).id;
};
const change = async (sql, params) => { await asOwner(); await db.query(sql, params); };
const BAD = (me, other) => [`${me}/../${other}/a.jpg`, `${me}/x/../../${other}/a.jpg`, `${me}/%2e%2e/${other}/a.jpg`, `${me}/.%2E/${other}/a.jpg`, `${me}/./a.jpg`, `${me}/x\\..\\..\\${other}\\a.jpg`, `${me}/.\t./${other}/a.jpg`];
const PLAIN = /_plain_paths?"/;

await check("every table a member's file address is saved in has the check", async () => {
  const has = new Set((await db.query(`select conrelid::regclass::text t from pg_constraint where contype = 'c' and conname ~ '_plain_paths?$' and convalidated`)).rows.map((r) => r.t));
  const own = (await db.query(`select distinct conrelid::regclass::text t from pg_constraint where contype = 'c' and connamespace = 'horsegpt'::regnamespace and position('_id)::text || ' in pg_get_constraintdef(oid)) + position('_by)::text || ' in pg_get_constraintdef(oid)) > 0`)).rows.map((r) => r.t);
  assert(own.length >= 9, `only ${own.length} own-folder tables found`);
  const left = own.filter((t) => !has.has(t));
  assert(left.length === 0, `no check on ${left.join(", ")}`);
});

await check("a member can't save an address with a step up a folder, by any way in", async () => {
  const me = await member(), other = await member();
  const horse = await make(me, "animals", { name: "Sample Dusty Echo" }), page = await make(me, "profiles", { owner_id: me, kind: "farm", slug: `sample-${randomUUID()}`, name: "Sample Barn" });
  const event = await make(me, "events", { name: "Sample", slug: `sample-${randomUUID()}`, starts_on: "2027-05-01" });
  const sha = "a".repeat(64);
  for (const p of BAD(me, other)) {
    await as(me);
    for (const [what, sql, params] of [
      ["upload", `select horsegpt.upload_create($1, 'image/jpeg', 10, $2)`, [p, sha]],
      ["horse", `update horsegpt.animals set photo_path = $1 where id = $2`, [p, horse]],
      ["gallery", `insert into horsegpt.animal_photos (animal_id, path) values ($2, $1)`, [p, horse]],
      ["member", `update horsegpt.accounts set photo_path = $1 where user_id = $2`, [p, me]],
      ["page", `update horsegpt.profiles set photo_path = $1 where id = $2`, [p, page]],
      ["ride", `insert into horsegpt.training_logs (rider_id, video_path) values ($2, $1)`, [p, me]],
      ["fundraiser", `insert into horsegpt.fundraisers (profile_id, created_by, title, story, goal_cents, photo_path) values ($2, $3, 'Sample', 'Sample', 1000, $1)`, [p, page, me]],
      ["rehoming", `insert into horsegpt.rehoming_listings (owner_id, kind, horse_name, story, photo_path) values ($2, 'rehoming', 'Sample', 'Sample', $1)`, [p, me]],
      ["flyer", `update horsegpt.events set flyer_path = $1 where id = $2`, [p, event]],
      ["map", `update horsegpt.events set venue_map_path = $1 where id = $2`, [p, event]],
      ["logo", `insert into horsegpt.event_sponsors (event_id, name, logo_path) values ($2, 'Sample', $1)`, [p, event]],
      ["sanction", `insert into horsegpt.event_sanctions (event_id, association, document_path) values ($2, 'Sample', $1)`, [p, event]],
      ["ad", `insert into horsegpt.listings (kind, status, title, price_cents, animal_id, photos) values ('horse_sale', 'draft', 'Sample', 100, $2, jsonb_build_array(jsonb_build_object('path', $1::text)))`, [p, horse]],
    ]) {
      const why = await refusal(sql, params);
      assert(why, `${what} took ${JSON.stringify(p)}`);
      assert(PLAIN.test(why), `${what} refused for another reason: ${why}`);
    }
  }
});

await check("the server's own writes are checked too", async () => {
  const me = await member(), other = await member(), [bad] = BAD(me, other);
  await asOwner();
  await db.query(`set local session_replication_role = replica`);
  assert(PLAIN.test(await refusal(`insert into horsegpt.posts (author, body, media) values ($1, 'Sample', array[$2])`, [me, bad]) ?? ""), "a post took it");
  assert(PLAIN.test(await refusal(`insert into horsegpt.uploads (owner_id, file_path, mime_type, size_bytes, file_sha256) values ($1, $2, 'image/jpeg', 10, $3)`, [me, bad, "b".repeat(64)]) ?? ""), "an upload took it");
});

await check("ordinary names and web addresses still save", async () => {
  const me = await member();
  const horse = await make(me, "animals", { name: "Sample Dusty Echo" });
  await as(me);
  for (const name of ["a.jpg", "a..b.jpg", ".note.jpg", "run 1 (2).jpg", "ünï.jpg"]) {
    const why = await refusal(`update horsegpt.animals set photo_path = $1 where id = $2`, [`${me}/horses/${name}`, horse]);
    assert(why === null, `${name} refused: ${why}`);
  }
  const why = await refusal(`insert into horsegpt.events (name, slug, starts_on, flyer_path) values ('Sample', $1, '2027-05-01', 'https://example.test/my%20flyer.jpg')`, [`sample-${randomUUID()}`]);
  assert(why === null, `a web address was refused: ${why}`);
});

await db.end();
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
