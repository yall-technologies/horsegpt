// Photos: each opens for exactly the people who can open what it is on, for every kind of record that holds one.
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
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
async function photo(uid, folder = "horses") {
  await as(uid);
  const name = `${uid}/${folder}/${randomUUID()}.jpg`;
  await db.query(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [name]);
  return name;
}
const opens = async (uid, name) => { await as(uid); return (await db.query(`select 1 from storage.objects where bucket_id = 'photos' and name = $1`, [name])).rowCount === 1; };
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
const horse = (uid, path, visibility = "members") => make(uid, "animals", { name: "Sample Dusty Echo", visibility, photo_path: path });
const page = (uid, more = {}) => make(uid, "profiles", { owner_id: uid, kind: "farm", slug: `sample-${randomUUID()}`, name: "Sample Barn", ...more });
const helper = (id, uid, role = "rider") => change(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, status) values ($1, $2, $3, 'active')`, [id, uid, role]);
const block = (from, to) => change(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [from, to]);

await check("a photo that is on nothing yet opens only for the member who added it", async () => {
  const me = await member(), other = await member(), staff = await admin();
  await sees(await photo(me), { "the member": me }, { "another member": other, staff });
});

await check("a horse shown to members: every member sees it, a blocked one doesn't", async () => {
  const me = await member(), other = await member(), blocked = await member();
  const p = await photo(me); await horse(me, p); await block(me, blocked); await block(blocked, me);
  await sees(p, { owner: me, member: other }, { "blocked member": blocked });
});

await check("a private horse: its owner and people it is shared with see it, others don't", async () => {
  const me = await member(), other = await member(), care = await member(), staff = await admin();
  const p = await photo(me), id = await horse(me, p, "private");
  await change(`insert into horsegpt.horse_shares (animal_id, user_id, role, granted_by) values ($1, $2, 'vet', $3)`, [id, care, me]);
  await sees(p, { owner: me, "person it is shared with": care }, { "another member": other, staff });
});

await check("a horse for its people only: a helper sees it, others don't", async () => {
  const me = await member(), other = await member(), rider = await member();
  const p = await photo(me), id = await horse(me, p, "team"); await helper(id, rider);
  await sees(p, { owner: me, helper: rider }, { "another member": other });
});

await check("a horse hidden by staff: staff still see it, members don't", async () => {
  const me = await member(), other = await member(), staff = await admin();
  const p = await photo(me), id = await horse(me, p);
  await change(`select set_config('horsegpt.allow_hide', 'on', true)`);
  await db.query(`update horsegpt.animals set hidden_at = now() where id = $1`, [id]);
  await sees(p, { owner: me, staff }, { "another member": other });
});

await check("a gallery photo a helper added: the horse's people see it", async () => {
  const me = await member(), other = await member(), rider = await member();
  const id = await horse(me, null, "team"); await helper(id, rider);
  const p = await photo(rider); await make(rider, "animal_photos", { animal_id: id, path: p });
  await sees(p, { helper: rider, owner: me }, { "another member": other });
  await change(`update horsegpt.animals set visibility = 'members' where id = $1`, [id]);
  await sees(p, { "another member": other });
});

await check("the owner can make a helper's gallery photo the main one", async () => {
  const me = await member(), rider = await member();
  const id = await horse(me, null, "team"); await helper(id, rider);
  const p = await photo(rider); await make(rider, "animal_photos", { animal_id: id, path: p });
  await as(me);
  assert(await refusal(`update horsegpt.animal_photos set is_cover = true where animal_id = $1 and path = $2`, [id, p]) === null, "refused");
  await sees(p, { owner: me, helper: rider });
});

await check("a sold horse: the new owner sees its gallery, and the one who added a photo keeps it", async () => {
  const me = await member(), buyer = await member(), other = await member();
  const p = await photo(me), g = await photo(me), id = await horse(me, p, "private");
  await make(me, "animal_photos", { animal_id: id, path: g });
  await change(`select horsegpt._animal_do_transfer($1, $2, current_date, 'sample')`, [id, buyer]);
  await sees(g, { "new owner": buyer, "member who added it": me }, { "another member": other });
  await sees(p, { "member who added it": me }, { "another member": other });
});

await check("two copies put together: the horse keeps its photos", async () => {
  const me = await member(), other = await member();
  const p = await photo(me), g = await photo(me);
  const keep = await horse(me, null), copy = await horse(me, p); await make(me, "animal_photos", { animal_id: copy, path: g });
  await as(me); await db.query(`select horsegpt.horse_merge($1, $2)`, [keep, copy]);
  const main = (await one(`select photo_path from horsegpt.animals where id = $1`, [keep])).photo_path;
  assert((await one(`select count(*)::int n from horsegpt.animal_photos where animal_id = $1`, [keep])).n === 1, "the gallery photo didn't move");
  await sees(g, { owner: me, member: other });
  if (main) await sees(main, { owner: me, member: other });
});

await check("a private horse posted as missing: members see its photo until it is found", async () => {
  const me = await member(), other = await member();
  const p = await photo(me), id = await horse(me, p, "private");
  await sees(p, {}, { "another member": other });
  await as(me); await db.query(`select horsegpt.horse_alert_post($1, 'missing', current_date, 'Sample Creek', null)`, [id]);
  await sees(p, { member: other });
  await change(`update horsegpt.horse_alerts set found_at = now() where animal_id = $1`, [id]);
  await sees(p, {}, { "another member": other });
});

await check("a member's own picture follows their choice of who sees it", async () => {
  const me = await member(), other = await member(), staff = await admin(), blocked = await member();
  const p = await photo(me, "profile"); await as(me); await db.query(`update horsegpt.accounts set photo_path = $2 where user_id = $1`, [me, p]);
  await block(blocked, me);
  await sees(p, { member: other, me }, { "someone who blocked them": blocked });
  await as(other); assert((await one(`select photo_path from horsegpt.member_profile($1)`, [me])).photo_path === p, "the page and the photo disagree");
  await change(`insert into horsegpt.field_privacy (user_id, field, audience) values ($1, 'photo', 'only_me')`, [me]);
  await sees(p, { me, staff }, { "another member": other });
});

await check("a page: public, for members, for its team, private", async () => {
  const me = await member(), other = await member(), mate = await member();
  for (const [visibility, outside, team] of [["members", true, true], ["team", false, true], ["private", false, false]]) {
    const p = await photo(me, "page"), id = await page(me, { photo_path: p, visibility });
    await change(`insert into horsegpt.org_members (profile_id, user_id, role, status, added_by) values ($1, $2, 'staff', 'active', $3)`, [id, mate, me]);
    await sees(p, { owner: me });
    assert(await opens(other, p) === outside, `${visibility} page: wrong for another member`);
    assert(await opens(mate, p) === team, `${visibility} page: wrong for its team`);
  }
  const p = await photo(me, "page"), id = await page(me, { photo_path: p });
  await change(`update horsegpt.profiles set audience = 'public' where id = $1`, [id]);
  await sees(p, { owner: me, "another member": other });
});

await check("a fundraiser and a horse looking for a home: every member sees the photo", async () => {
  const me = await member(), other = await member(), blocked = await member(), barn = await page(me);
  const f = await photo(me, "community"), r = await photo(me, "community");
  await make(me, "fundraisers", { profile_id: barn, created_by: me, title: "Sample fund", story: "Sample", goal_cents: 1000, photo_path: f });
  await make(me, "rehoming_listings", { owner_id: me, kind: "rehoming", horse_name: "Sample Echo", story: "Sample", photo_path: r });
  await block(blocked, me);
  for (const p of [f, r]) await sees(p, { owner: me, member: other }, { "someone who blocked them": blocked });
});

await check("an event's flyer, map and sponsor logo: staff see a draft's, members see them once it is out", async () => {
  const me = await member(), other = await member();
  const flyer = await photo(me, "event-flyers"), map = await photo(me, "events"), logo = await photo(me, "events");
  const id = await make(me, "events", { name: "Sample Jackpot", slug: `sample-${randomUUID()}`, starts_on: "2027-05-01", status: "draft", flyer_path: flyer, venue_map_path: map });
  await make(me, "event_sponsors", { event_id: id, name: "Sample Feed", logo_path: logo });
  for (const p of [flyer, map, logo]) await sees(p, { owner: me }, { "another member": other });
  await change(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.events set status = 'published' where id = $1`, [id]);
  await db.query(`set local session_replication_role = origin`);
  for (const p of [flyer, map, logo]) await sees(p, { owner: me, member: other });
});

await check("a member can't list photos that aren't theirs to see", async () => {
  const me = await member(), other = await member();
  const shown = await photo(me); await horse(me, shown); await photo(me); await horse(me, await photo(me), "private");
  await as(other);
  const rows = (await db.query(`select name from storage.objects where bucket_id = 'photos' and name like $1`, [`${me}/%`])).rows;
  assert(rows.length === 1 && rows[0].name === shown, `sees ${rows.length}`);
});

await check("a member can't open a photo by naming it on a record of their own", async () => {
  const me = await member(), other = await member();
  const p = await photo(me), mine = await horse(other, null), barn = await page(other);
  await as(other);
  const tries = [
    [`insert into horsegpt.animals (name, photo_path) values ('Sample', $1)`, [p]],
    [`update horsegpt.animals set photo_path = $1 where id = $2`, [p, mine]],
    [`insert into horsegpt.animal_photos (animal_id, path) values ($2, $1)`, [p, mine]],
    [`insert into horsegpt.animal_photos (animal_id, path, uploaded_by) values ($2, $1, $3)`, [p, mine, me]],
    [`update horsegpt.profiles set photo_path = $1 where id = $2`, [p, barn]],
    [`insert into horsegpt.fundraisers (profile_id, created_by, title, story, goal_cents, photo_path) values ($2, $3, 'Sample', 'Sample', 1000, $1)`, [p, barn, other]],
    [`insert into horsegpt.rehoming_listings (owner_id, kind, horse_name, story, photo_path) values ($2, 'rehoming', 'Sample', 'Sample', $1)`, [p, other]],
    [`insert into horsegpt.events (name, slug, starts_on, flyer_path) values ('Sample', 'sample-try-one', current_date, $1)`, [p]],
    [`insert into horsegpt.events (name, slug, starts_on, venue_map_path) values ('Sample', 'sample-try-two', current_date, $1)`, [p]],
  ];
  for (const [sql, params] of tries) assert(/HG_NOT_YOURS|own_folder|permission denied/.test(await refusal(sql, params) ?? ""), `allowed: ${sql.slice(0, 60)}`);
  const g = await photo(other); await make(other, "animal_photos", { animal_id: mine, path: g });
  assert(await refusal(`update horsegpt.animal_photos set path = $1, uploaded_by = $3 where animal_id = $2`, [p, mine, me]), "a gallery line took it");
  await refusal(`update horsegpt.accounts set photo_path = $1 where user_id = $2`, [p, other]);
  await sees(p, { "member who added it": me }, { "the one who tried": other });
});

await check("a page admin can't open the owner's photo by naming it on the page; the owner can put it there", async () => {
  const me = await member(), mate = await member(), other = await member(), barn = await page(me), p = await photo(me);
  await change(`insert into horsegpt.org_members (profile_id, user_id, role, status, added_by) values ($1, $2, 'admin', 'active', $3)`, [barn, mate, me]);
  await as(mate);
  assert(/HG_NOT_YOURS/.test(await refusal(`update horsegpt.profiles set photo_path = $1 where id = $2`, [p, barn]) ?? ""), "the page took it");
  await sees(p, { owner: me }, { "page admin": mate, "another member": other });
  await as(me); await db.query(`update horsegpt.profiles set photo_path = $1 where id = $2`, [p, barn]);
  await sees(p, { owner: me, "page admin": mate, "another member": other });
  await as(mate);
  assert(await refusal(`update horsegpt.profiles set name = 'Sample Barn Two', photo_path = photo_path where id = $1`, [barn]) === null, "the page admin can't save the page");
});

await check("a photo can't be borrowed while it is on show, so it closes when its owner makes the horse private", async () => {
  const me = await member(), other = await member(), third = await member(), barn = await page(other);
  const p = await photo(me), id = await horse(me, p);
  await sees(p, { member: other });
  await as(other);
  for (const [sql, params] of [
    [`insert into horsegpt.fundraisers (profile_id, created_by, title, story, goal_cents, photo_path) values ($2, $3, 'Sample', 'Sample', 1000, $1)`, [p, barn, other]],
    [`insert into horsegpt.rehoming_listings (owner_id, kind, horse_name, story, photo_path) values ($2, 'rehoming', 'Sample', 'Sample', $1)`, [p, other]],
    [`insert into horsegpt.events (name, slug, starts_on, flyer_path) values ('Sample', 'sample-try-three', current_date, $1)`, [p]],
  ]) assert(/HG_NOT_YOURS/.test(await refusal(sql, params) ?? ""), `allowed: ${sql.slice(0, 60)}`);
  await as(me); await db.query(`update horsegpt.animals set visibility = 'private' where id = $1`, [id]);
  await sees(p, { owner: me }, { "the one who tried": other, "another member": third });
});

await check("a flyer or logo already on an event I run can go on my next one; one from an event I don't run can't", async () => {
  const me = await member(), helperId = await member(), other = await member();
  const flyer = await photo(me, "event-flyers"), logo = await photo(me, "events");
  const id = await make(me, "events", { name: "Sample Jackpot", slug: `sample-${randomUUID()}`, starts_on: "2027-05-01", flyer_path: flyer });
  await make(me, "event_sponsors", { event_id: id, name: "Sample Feed", logo_path: logo });
  await change(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, 'secretary')`, [id, helperId]);
  const next = await make(helperId, "events", { name: "Sample Two", slug: `sample-${randomUUID()}`, starts_on: "2027-06-01", flyer_path: flyer });
  await make(helperId, "event_sponsors", { event_id: next, name: "Sample Feed", logo_path: logo });
  await as(other);
  assert(/HG_NOT_YOURS/.test(await refusal(`insert into horsegpt.events (name, slug, starts_on, flyer_path) values ('Sample', 'sample-try-four', '2027-06-01', $1)`, [flyer]) ?? ""), "allowed");
});

await check("web addresses, and changes that leave the photo alone, still save", async () => {
  const me = await member(), mate = await member(), barn = await page(me), p = await photo(me, "community");
  const id = await make(me, "events", { name: "Sample", slug: `sample-${randomUUID()}`, starts_on: "2027-05-01", flyer_path: "https://example.test/flyer.jpg" });
  assert(await refusal(`update horsegpt.events set about = 'Sample' where id = $1`, [id]) === null, "the event didn't save");
  const fund = await make(me, "fundraisers", { profile_id: barn, created_by: me, title: "Sample fund", story: "Sample", goal_cents: 1000, photo_path: p });
  await change(`insert into horsegpt.org_members (profile_id, user_id, role, status, added_by) values ($1, $2, 'admin', 'active', $3)`, [barn, mate, me]);
  await as(mate);
  assert(await refusal(`update horsegpt.fundraisers set title = 'New title', photo_path = photo_path where id = $1`, [fund]) === null, "a page admin can't save the fundraiser");
});

await check("adding, replacing and deleting your own photo still works, and other stores are untouched", async () => {
  const me = await member(), p = await photo(me);
  await as(me);
  assert((await db.query(`update storage.objects set name = name where name = $1`, [p])).rowCount === 1, "can't replace");
  assert((await db.query(`delete from storage.objects where name = $1`, [p])).rowCount === 1, "can't delete");
  await db.query(`insert into storage.objects (bucket_id, name) values ('event-media', $1)`, [`${me}/a.jpg`]);
  assert((await db.query(`select 1 from storage.objects where bucket_id = 'event-media' and name = $1`, [`${me}/a.jpg`])).rowCount === 1, "another store changed");
});

await db.end();
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
