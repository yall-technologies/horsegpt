// Videos tied to results: the rider or an editor ties them, only on the same horse, and only people who may watch the video see it.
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
const clip = async (owner, id, path = `${owner}/video/${randomUUID()}.mp4`) => { await as(owner); return (await one(`insert into horsegpt.training_logs (animal_id, kind, what, video_path) values ($1, 'run', 'Sample run', $2) returning id`, [id, path])).id; };
async function result(owner, id) {
  await asOwner();
  const ev = await one(`insert into horsegpt.events (owner_id, name, slug, starts_on) values ($1, 'Sample Futurity', $2, current_date) returning id`, [owner, `sample-${randomUUID()}`]);
  const cl = await one(`insert into horsegpt.classes (event_id, name) values ($1, 'Open') returning id`, [ev.id]);
  return (await one(`insert into horsegpt.results (event_id, class_id, animal_id, horse_name, place) values ($1, $2, $3, 'Sample Dusty Echo', 1) returning id`, [ev.id, cl.id, id])).id;
}
const tie = `select horsegpt.horse_video_tie($1, $2)`;
const ties = (log) => count(`select 1 from horsegpt.horse_result_videos where training_log_id = $1`, [log]);

await check("the owner ties a video to a result, moves it, and unties it", async () => {
  const me = await member(); const id = await horse(me); const log = await clip(me, id); const [a, b] = [await result(me, id), await result(me, id)];
  await as(me); await db.query(tie, [log, a]); await db.query(tie, [log, b]);
  const { rows } = await db.query(`select result_id from horsegpt.horse_result_videos where training_log_id = $1`, [log]);
  assert(rows.length === 1 && rows[0].result_id === b, "the video isn't on the last result picked");
  await db.query(tie, [log, null]); assert(await ties(log) === 0, "it didn't untie");
});

await check("a video only goes on a result of its own horse", async () => {
  const me = await member(); const id = await horse(me); const other = await horse(me); const log = await clip(me, id); const theirs = await result(me, other);
  await as(me); assert((await refusal(tie, [log, theirs]))?.includes("HG_OTHER_HORSE"), "it went on another horse's result");
});

await check("a stranger can't tie a video, can't write the table, and sees only what they may watch", async () => {
  const me = await member(); const stranger = await member(); const id = await horse(me, "private"); const log = await clip(me, id); const res = await result(me, id);
  await as(stranger); assert((await refusal(tie, [log, res]))?.includes("Only the rider"), "a stranger tied it");
  await as(me); await db.query(tie, [log, res]); assert(await ties(log) === 1, "the owner can't see it");
  await as(stranger); assert(await ties(log) === 0, "a stranger sees a video they may not watch");
  assert((await refusal(`insert into horsegpt.horse_result_videos (training_log_id, result_id, animal_id) values ($1, $2, $3)`, [log, res, id]))?.includes("permission denied"), "the table can be written directly");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
