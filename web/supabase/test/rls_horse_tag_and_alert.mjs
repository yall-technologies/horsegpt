// Halter tags and missing alerts: the owner picks what a tag shows, finders' notes stay locked, limits and switches hold.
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
const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, value]); };
const asServer = async () => { await asOwner(); await db.query("set local role service_role"); };
const openTag = async (token) => { await asServer(); return (await one(`select horsegpt.horse_tag_open($1) as t`, [token])).t; };
const tell = async (token, body = "Found by the creek", visitor = randomUUID()) => {
  await asServer();
  return refusal(`select horsegpt.horse_tag_tell($1, $2, '555 0100', 'Creek road', $3)`, [token, body, visitor]);
};
const save = (id, { on = true, contacts = [], vets = [], fresh = false } = {}) => one(`select horsegpt.horse_tag_save($1, $2, 'No penicillin', $3::uuid[], $4::uuid[], $5) as token`, [id, on, contacts, vets, fresh]);
const contact = async () => (await one(`select horsegpt.emergency_contact_save('Sample Friend', '8015550100', 'friend', null) as id`)).id;

await check("a tag shows only what its owner picked, and only their own contacts", async () => {
  const me = await member(); const other = await member();
  const id = await horse(me);
  await as(other); const theirs = await contact();
  await as(me); const mine = await contact(); const unpicked = await contact();
  const { token } = await save(id, { contacts: [mine, theirs] });
  const t = await openTag(token);
  assert(t.name === "Sample Dusty Echo" && t.note === "No penicillin", "the tag didn't open");
  assert(t.contacts.length === 1 && unpicked, `the tag shows ${t.contacts.length} contacts, not the one picked`);
  assert(!("owner_id" in t), "the tag names the owner");
});

await check("only an owner makes a tag, and nobody signed out can call the tag functions", async () => {
  const me = await member(); const other = await member();
  const id = await horse(me);
  await as(me); const { token } = await save(id);
  await as(other);
  assert((await refusal(`select horsegpt.horse_tag_save($1, true, null, '{}', '{}')`, [id]))?.includes("Only an owner"), "a stranger made a tag");
  assert(await count(`select 1 from horsegpt.horse_tags where animal_id = $1`, [id]) === 0, "a stranger read the tag's row");
  assert((await refusal(`select horsegpt.horse_tag_open($1)`, [token]))?.includes("permission denied"), "a member called the server's function");
  await asOwner(); await db.query("set local role anon");
  assert((await refusal(`select horsegpt.horse_tag_open($1)`, [token]))?.includes("permission denied"), "anyone can call the server's function");
  assert((await refusal(`select 1 from horsegpt.horse_alerts`))?.includes("permission denied"), "anyone can read alerts");
});

await check("off, a new code, and Admin's switch each stop the old tag", async () => {
  const me = await member(); const id = await horse(me);
  await as(me); const { token } = await save(id);
  await as(me); await save(id, { on: false });
  assert(await openTag(token) === null, "a switched-off tag opened");
  await as(me); const again = await save(id, { fresh: true });
  assert(again.token !== token && await openTag(token) === null && await openTag(again.token), "a new code didn't replace the old one");
  await setting("horse_tags_on", "false");
  assert(await openTag(again.token) === null, "Admin's switch didn't hold");
  assert((await tell(again.token))?.includes("HG_NOT_FOUND"), "a note went to a closed tag");
});

await check("numbers drop off a tag when the horse has a new owner", async () => {
  const me = await member(); const next = await member(); const id = await horse(me);
  await as(me); const { token } = await save(id, { contacts: [await contact()] });
  await asOwner(); await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.animals set owner_id = $2 where id = $1`, [id, next]);
  await db.query(`update horsegpt.animal_ties set status = 'ended' where animal_id = $1`, [id]);
  await db.query("set local session_replication_role = origin");
  assert((await openTag(token)).contacts.length === 0, "the old owner's contact still shows");
});

async function sell(id, next) {
  await asOwner(); await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.animals set owner_id = $2 where id = $1`, [id, next]);
  await db.query(`update horsegpt.animal_ties set status = 'ended' where animal_id = $1 and party_user_id is not null`, [id]);
  await db.query("set local session_replication_role = origin");
}

await check("the note and an open alert drop off the tag with the owner who wrote them, and the new owner starts clean", async () => {
  const me = await member(); const next = await member(); const other = await member(); const id = await horse(me);
  const post = `select horsegpt.horse_alert_post($1, 'missing', current_date, $2, 'Halter on') as id`;
  await as(me); const { token } = await save(id, { contacts: [await contact()] }); const old = await one(post, [id, "My back field"]);
  const mine = async () => one(`select * from horsegpt.horse_tag_mine($1)`, [id]);
  await as(me); assert((await mine()).note === "No penicillin" && (await openTag(token)).alert.place === "My back field", "it didn't show while the horse was theirs");
  await sell(id, next);
  const seen = await openTag(token); assert(seen && seen.note === null && seen.alert === null && seen.contacts.length === 0, "the old owner's words still show on the tag");
  await as(other); assert(await count(`select 1 from horsegpt.horse_alerts_open() where animal_id = $1`, [id]) === 0, "the old alert is still on the list");
  await as(next); const form = await mine();
  assert(form.token === token && form.is_on && form.note === null && form.contact_ids.length === 0, "the new owner reads the old words, or can't see that the tag opens");
  assert(await count(`select 1 from horsegpt.horse_alerts where animal_id = $1`, [id]) === 0, "the new owner reads the old alert");
  assert((await refusal(`select note from horsegpt.horse_tags where animal_id = $1`, [id]))?.includes("permission denied"), "the note is read straight from the table");
  await as(next); const again = await one(post, [id, "Sample Creek"]);
  assert(again.id !== old.id && (await openTag(token)).alert.place === "Sample Creek", "the new owner's own alert doesn't show");
  await as(other); assert(await count(`select 1 from horsegpt.horse_alerts_open() where animal_id = $1`, [id]) === 1, "members don't see the new alert");
  assert(await mine() === undefined, "a stranger read the tag's form");
});

await check("a finder's note stays with the owner it was sent to, and the next owner gets their own", async () => {
  const me = await member(); const next = await member(); const id = await horse(me);
  await as(me); const { token } = await save(id); assert(await tell(token, "Your mare is at my gate") === null, "the first note didn't save");
  await sell(id, next);
  const inbox = async () => { await as(next); return (await db.query(`select body, reach, is_new from horsegpt.horse_tag_inbox($1)`, [id])).rows; };
  assert((await inbox()).length === 0, "the new owner reads a note sent to the last one");
  assert(await tell(token, "Found him again") === null, "the second note didn't save");
  const now = await inbox(); assert(now.length === 1 && now[0].body === "Found him again" && now[0].is_new, "the new owner's own note isn't there");
  await asOwner(); assert(await count(`select 1 from horsegpt_lockbox.horse_tag_notes where animal_id = $1 and for_owner = $2 and reach = '555 0100' and read_at is null`, [id, me]) === 1, "the first note was lost or marked read");
});

await check("an alert a helper posted stays up when the helper leaves and the owner is the same", async () => {
  const me = await member(); const helper = await member(); const id = await horse(me);
  await asOwner(); const { id: tie } = await one(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, created_by) values ($1, $2, 'care', 'edit', 'active', $3) returning id`, [id, helper, me]);
  await as(helper); await db.query(`select horsegpt.horse_alert_post($1, 'missing', current_date, 'Sample Creek', null)`, [id]);
  await asOwner(); await db.query(`update horsegpt.animal_ties set status = 'ended' where id = $1`, [tie]);
  await as(me); assert(await count(`select 1 from horsegpt.horse_alerts where animal_id = $1 and found_at is null`, [id]) === 1, "the alert went away with the helper");
});

await check("a block either way keeps a missing horse off the list", async () => {
  const me = await member(); const other = await member(); const id = await horse(me, "private");
  await as(me); await db.query(`select horsegpt.horse_alert_post($1, 'missing', current_date, 'Sample Creek', null)`, [id]);
  const listed = async () => { await as(other); return count(`select 1 from horsegpt.horse_alerts_open() where animal_id = $1`, [id]); };
  assert(await listed() === 1, "a member didn't see it");
  await as(me); await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [other]);
  assert(await listed() === 0, "someone the owner blocked sees it");
  await as(me); await db.query(`delete from horsegpt.blocks where blocked = $1`, [other]);
  await as(other); await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [me]);
  assert(await listed() === 0, "someone who blocked the owner sees it");
});

await check("a finder's note reaches the owner only, once new, and the limits hold", async () => {
  const me = await member(); const other = await member(); const id = await horse(me);
  await as(me); const { token } = await save(id);
  assert(await tell(token) === null, "the note was refused");
  await asOwner(); assert(await count(`select 1 from horsegpt.notifications where user_id = $1 and kind = 'horse_tag_note'`, [me]) === 1, "the owner wasn't told");
  await as(other); assert((await refusal(`select * from horsegpt.horse_tag_inbox($1)`, [id]))?.includes("Only owners"), "a stranger read the notes");
  assert((await refusal(`select * from horsegpt_lockbox.horse_tag_notes`)), "a member read the locked table");
  await as(me);
  assert((await one(`select * from horsegpt.horse_tag_inbox($1)`, [id])).is_new === true, "a new note isn't marked new");
  assert((await one(`select * from horsegpt.horse_tag_inbox($1)`, [id])).is_new === false, "a read note is still new");
  await setting("horse_tag_notes_per_visitor", "1");
  const visitor = randomUUID();
  assert(await tell(token, "Again", visitor) === null, "a first note was refused");
  assert((await tell(token, "And again", visitor))?.includes("HG_LIMIT"), "one visitor went over the limit");
  await setting("horse_tag_notes_per_day", "2");
  assert((await tell(token, "Another person"))?.includes("HG_LIMIT"), "the tag went over the day's limit");
});

await check("an alert shows to members with a tag to scan, once per horse, until the horse is found", async () => {
  const me = await member(); const other = await member(); const id = await horse(me, "private");
  const post = `select horsegpt.horse_alert_post($1, $2, current_date, 'Sample Creek', 'Halter on') as id`;
  await as(other); assert((await refusal(post, [id, "missing"]))?.includes("Only owners"), "a stranger posted an alert");
  await as(me); const a = await one(post, [id, "missing"]); const b = await one(post, [id, "stolen"]);
  assert(a.id === b.id, "a second alert opened for the same horse");
  assert((await refusal(`select horsegpt.horse_alert_post($1, 'missing', current_date + 5, 'Creek', null)`, [id]))?.includes("HG_DAY"), "a future day was taken");
  await as(other);
  const seen = (await db.query(`select * from horsegpt.horse_alerts_open() where animal_id = $1`, [id])).rows;
  assert(seen.length === 1 && seen[0].kind === "stolen" && seen[0].token, "members don't see it with its tag");
  assert((await openTag(seen[0].token)).alert.place === "Sample Creek", "the tag page doesn't show the alert");
  await as(other); assert((await refusal(`select horsegpt.horse_alert_found($1)`, [id]))?.includes("Only owners"), "a stranger closed it");
  await as(me); await db.query(`select horsegpt.horse_alert_found($1)`, [id]);
  await as(other); assert(await count(`select 1 from horsegpt.horse_alerts_open() where animal_id = $1`, [id]) === 0, "a found horse still shows");
});

await check("followers are told only when Admin switches it on", async () => {
  const me = await member(); const fan = await member(); const id = await horse(me); const next = await horse(me);
  await asOwner();
  for (const h of [id, next]) await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'animal', $2)`, [fan, h]);
  const told = async () => { await asOwner(); return count(`select 1 from horsegpt.notifications where user_id = $1 and kind = 'horse_alert'`, [fan]); };
  await as(me); await db.query(`select horsegpt.horse_alert_post($1, 'missing', current_date, 'Creek', null)`, [id]);
  assert(await told() === 0, "a follower was told while the switch is off");
  await setting("horse_alert_tell_followers", "true");
  await as(me); await db.query(`select horsegpt.horse_alert_post($1, 'missing', current_date, 'Creek', null)`, [next]);
  assert(await told() === 1, "a follower wasn't told once");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
