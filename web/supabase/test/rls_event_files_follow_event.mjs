// Event files open for the people who can open what they are on, and a ride log takes only the member's own video.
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
async function file(uid, bucket = "event-media", name = `${uid}/maps/${randomUUID()}/map.jpg`) {
  await as(uid);
  await db.query(`insert into storage.objects (bucket_id, name) values ($1, $2)`, [bucket, name]);
  return name;
}
const opens = async (uid, name) => { await as(uid); return (await db.query(`select 1 from storage.objects where name = $1`, [name])).rowCount === 1; };
async function sees(name, yes, no = {}) {
  for (const [who, uid] of Object.entries(yes)) assert(await opens(uid, name), `${who} lost the photo`);
  for (const [who, uid] of Object.entries(no)) assert(!await opens(uid, name), `${who} can open the photo`);
}
const make = async (uid, table, row) => {
  await as(uid);
  const cols = Object.keys(row);
  return (await one(`insert into horsegpt.${table} (${cols}) values (${cols.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(row))).id;
};
const change = async (sql, params) => { await asOwner(); await db.query(sql, params); };
const event = (uid, more = {}) => make(uid, "events", { name: "Sample Jackpot", slug: `sample-${randomUUID()}`, starts_on: "2027-05-01", ...more });
const status = async (id, to) => {
  await change(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.events set status = $2 where id = $1`, [id, to]);
  await db.query(`set local session_replication_role = origin`);
};
const staff = (id, uid) => change(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, 'secretary')`, [id, uid]);
const NAMED = /HG_NOT_YOURS/;

await check("a file on no event opens only for the member who added it", async () => {
  const me = await member(), other = await member();
  await sees(await file(me), { me }, { "another member": other });
});

await check("a draft's map: its staff see it; members do once the event is out; not after it is hidden or they blocked its owner", async () => {
  const me = await member(), other = await member(), helper = await member(), blocker = await member();
  const map = await file(me), flyer = await file(me), logo = await file(me), id = await event(me, { venue_map_path: map, flyer_path: flyer });
  await make(me, "event_sponsors", { event_id: id, name: "Sample Feed", logo_path: logo });
  await staff(id, helper); await change(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [blocker, me]);
  for (const p of [map, flyer, logo]) await sees(p, { me, helper }, { "another member": other });
  await status(id, "published");
  for (const p of [map, flyer, logo]) await sees(p, { me, helper, member: other }, { "someone who blocked them": blocker });
  await status(id, "cancelled");
  await sees(map, { me, member: other });
  await change(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.events set hidden_at = now() where id = $1`, [id]);
  await sees(map, { me }, { "another member": other });
});

await check("a sanction paper opens for the people who run the event, never for other members", async () => {
  const me = await member(), other = await member(), helper = await member();
  const paper = await file(me), id = await event(me);
  await staff(id, helper);
  await make(me, "event_sanctions", { event_id: id, association: "Sample Association", document_path: paper });
  await status(id, "published");
  await sees(paper, { me, helper }, { "another member": other });
});

await check("a member can't open a file by naming it on an event of their own", async () => {
  const me = await member(), other = await member(), p = await file(me), id = await event(other);
  await as(other);
  for (const [sql, params] of [
    [`update horsegpt.events set venue_map_path = $1 where id = $2`, [p, id]],
    [`insert into horsegpt.event_sponsors (event_id, name, logo_path) values ($2, 'Sample', $1)`, [p, id]],
    [`insert into horsegpt.event_sanctions (event_id, association, document_path) values ($2, 'Sample Association', $1)`, [p, id]],
  ]) assert(NAMED.test(await refusal(sql, params) ?? ""), `allowed: ${sql.slice(0, 60)}`);
  await sees(p, { me }, { "the one who tried": other });
});

await check("a member can't open someone's papers by naming them as a ride's video", async () => {
  const me = await member(), other = await member();
  const paper = await file(me, "records"), care = await file(me, "care-files", `user/${me}/care/${randomUUID()}.pdf`), log = await make(other, "training_logs", { what: "Sample ride" });
  for (const p of [paper, care]) {
    await as(other);
    assert(NAMED.test(await refusal(`insert into horsegpt.training_logs (rider_id, video_path) values ($1, $2)`, [other, p]) ?? ""), "a new ride took it");
    assert(NAMED.test(await refusal(`update horsegpt.training_logs set video_path = $2 where id = $1`, [log, p]) ?? ""), "a saved ride took it");
    await sees(p, { me }, { "the one who tried": other });
  }
});

await check("a member's own ride video saves, from either store, and the horse's people see it", async () => {
  const me = await member(), other = await member(), helper = await member();
  const id = await make(me, "animals", { name: "Sample Dusty Echo", visibility: "private" });
  await change(`insert into horsegpt.horse_shares (animal_id, user_id, role, granted_by) values ($1, $2, 'trainer', $3)`, [id, helper, me]);
  const ride = await file(me, "records"), care = await file(me, "care-files", `horse/${id}/training/${randomUUID()}.mp4`);
  const log = await make(me, "training_logs", { animal_id: id, video_path: ride });
  await make(me, "training_logs", { animal_id: id, video_path: care });
  await sees(ride, { me, helper }, { "another member": other });
  await as(me); assert(await refusal(`update horsegpt.training_logs set notes = 'Sample', video_path = video_path where id = $1`, [log]) === null, "a saved ride can't be changed");
  assert(await refusal(`update horsegpt.training_logs set video_path = null where id = $1`, [log]) === null, "a video can't be taken off");
});

await check("a member can't list event files that aren't theirs to see, and can still delete their own", async () => {
  const me = await member(), other = await member(), shown = await file(me), mine = await file(me);
  await status(await event(me, { venue_map_path: shown }), "published"); await event(me, { venue_map_path: await file(me) });
  await as(other);
  const rows = (await db.query(`select name from storage.objects where bucket_id = 'event-media' and name like $1`, [`${me}/%`])).rows;
  assert(rows.length === 1 && rows[0].name === shown, `sees ${rows.length}`);
  await as(me); assert((await db.query(`delete from storage.objects where name = $1`, [mine])).rowCount === 1, "can't delete");
});

await db.end();
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
