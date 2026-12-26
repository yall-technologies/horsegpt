// Videos kept on YouTube or Vimeo: editors add them, everyone who may open the horse sees them, and a result must be the same horse's.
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
const count = async (sql, p = []) => (await db.query(sql, p)).rowCount;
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
async function horse(owner, visibility = "members") {
  await as(owner);
  return (await one(`insert into horsegpt.animals (name, visibility) values ('Sample Dusty Echo', $1) returning id`, [visibility])).id;
}
async function result(owner, id) {
  await asOwner();
  const ev = await one(`insert into horsegpt.events (owner_id, name, slug, starts_on) values ($1, 'Sample Futurity', $2, current_date) returning id`, [owner, `sample-${randomUUID()}`]);
  const cl = await one(`insert into horsegpt.classes (event_id, name) values ($1, 'Open') returning id`, [ev.id]);
  return (await one(`insert into horsegpt.results (event_id, class_id, animal_id, horse_name, place) values ($1, $2, $3, 'Sample Dusty Echo', 1) returning id`, [ev.id, cl.id, id])).id;
}
const add = `insert into horsegpt.horse_video_links (animal_id, provider, video_key, what, filmed_on, result_id) values ($1, 'youtube', $2, 'Sample run', current_date, $3) returning id`;
const seen = (id) => count(`select 1 from horsegpt.horse_video_links where animal_id = $1`, [id]);

await check("the owner links a video, ties it to a result, and removes it", async () => {
  const me = await member(); const id = await horse(me); const run = await result(me, id);
  await as(me); const link = (await one(add, [id, "abcdefghijk", null])).id;
  await db.query(`update horsegpt.horse_video_links set result_id = $2 where id = $1`, [link, run]);
  assert((await one(`select result_id from horsegpt.horse_video_links where id = $1`, [link])).result_id === run, "the result wasn't kept");
  assert((await refusal(add, [id, "abcdefghijk", null]))?.includes("duplicate"), "the same video went on twice");
  assert(await count(`delete from horsegpt.horse_video_links where id = $1`, [link]) === 1, "it wasn't removed");
});

await check("a link only goes on a result of its own horse, and can't move to another horse", async () => {
  const me = await member(); const id = await horse(me); const other = await horse(me); const theirs = await result(me, other);
  await as(me); assert((await refusal(add, [id, "abcdefghijk", theirs]))?.includes("HG_OTHER_HORSE"), "it went on another horse's result");
  const link = (await one(add, [id, "abcdefghijk", null])).id;
  assert((await refusal(`update horsegpt.horse_video_links set animal_id = $2 where id = $1`, [link, other]))?.includes("permission denied"), "it moved");
});

await check("a stranger sees a public horse's links, not a private one's, and can't add or remove any", async () => {
  const me = await member(); const stranger = await member(); const open = await horse(me, "public"); const shut = await horse(me, "private");
  await as(me); await one(add, [open, "abcdefghijk", null]); await one(add, [shut, "abcdefghijk", null]);
  await as(stranger); assert(await seen(open) === 1 && await seen(shut) === 0, "the wrong links show");
  assert((await refusal(add, [open, "abcdefghijl", null]))?.includes("row-level security"), "a stranger added one");
  assert(await count(`delete from horsegpt.horse_video_links where animal_id = $1`, [open]) === 0, "a stranger removed one");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
