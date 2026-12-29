// Horse cards by link, contacts for people with no account, followers and page visits: who may do what, and what stays hidden.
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
async function member(age = { is_18_plus: true }) {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", ...age }]);
  return id;
}
async function horse(owner, visibility = "members") {
  await as(owner);
  return (await one(`insert into horsegpt.animals (name, visibility) values ('Sample Dusty Echo', $1) returning id`, [visibility])).id;
}
const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, value]); };
const openCard = async (token) => { await asOwner(); await db.query("set local role service_role"); return (await one(`select horsegpt.horse_card_open($1) as c`, [token])).c; };
const make = async (id, { parts = [], contacts = [], days = 7 } = {}) => (await one(`select horsegpt.horse_card_make($1, 'Hauler', $2::text[], $3::uuid[], 'Ties fine', current_date + $4::int) as t`, [id, parts, contacts, days])).t;
const contact = async () => (await one(`select horsegpt.emergency_contact_save('Sample Friend', '8015550100', 'friend', null) as id`)).id;

/** Links a new under-18 member to a new parent. */
async function teenAndParent() {
  const teen = await member({ age_group: "13_17" }); const parent = await member();
  await asOwner();
  for (const u of [parent, teen]) await db.query(`insert into horsegpt_lockbox.links (user_id) values ($1) on conflict do nothing`, [u]);
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select p.link_id, t.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links t where p.user_id = $1 and t.user_id = $2`, [parent, teen]);
  return { teen, parent };
}
const told = async (who) => { await asOwner(); return (await db.query(`select title, body, link from horsegpt.notifications where user_id = $1 and kind = 'child_shared_numbers'`, [who])).rows; };

await check("the papers on a card: a Coggins only while the newest one is negative, and the newest certificate", async () => {
  const me = await member(); const id = await horse(me); await as(me); const token = await make(id, { parts: ["papers"] });
  const paper = async (kind, ago, result) => { await as(me); return (await one(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details) values ($1, 'travel', $2, current_date - $3::int, $4) returning id`, [id, kind, ago, result === undefined ? {} : { result }])).id; };
  const shows = async (want, why) => { const got = (await openCard(token)).papers.map((p) => p.kind).join(); assert(got === want, `${why}: ${got}`); };
  await shows("", "none"); await paper("coggins", 60, "Negative"); await shows("coggins", "good");
  await paper("health_certificate", 20); await shows("coggins,health_certificate", "both");
  await paper("coggins", 9, "Waiting on the lab"); await shows("health_certificate", "at the lab: the older negative doesn't stand in for it, as at check-in");
  for (const r of [undefined, "Positive", "Reactive", "Not negative", "Non negative", "Suspect", "Rejected", "Negative, reactive", "Negative ELISA; AGID positive"]) { const bad = await paper("coggins", 3, r); await shows("health_certificate", String(r)); await as(me); await db.query(`delete from horsegpt.care_records where id = $1`, [bad]); }
  for (const r of ["Non-reactive", "Non reactive", "Unreactive", "neg", "NEGATIVE (AGID)"]) { await paper("coggins", 2, r); await shows("coggins,health_certificate", r); }
});

await check("a parent is told when their teen makes a card with phone numbers on it, and not without them", async () => {
  const { teen, parent } = await teenAndParent(); const id = await horse(teen);
  await as(teen); await make(id); assert((await told(parent)).length === 0, "told about a card with no numbers");
  await as(teen); const token = await make(id, { contacts: [await contact()] }); const n = await told(parent);
  assert(n.length === 1 && n[0].link === `/card/${token}`, `the parent got ${JSON.stringify(n)}`);
  const me = await member(); const mine = await horse(me); await as(me); await make(mine, { contacts: [await contact()] });
  await asOwner(); assert((await count(`select 1 from horsegpt.notifications where kind = 'child_shared_numbers' and actor = $1`, [me])) === 0, "an adult's card told someone");
});

await check("a card shows only the ticked parts and the maker's own contacts, and counts its opens", async () => {
  const me = await member(); const other = await member(); const id = await horse(me, "private");
  await as(other); const theirs = await contact();
  await as(me); await db.query(`update horsegpt.animals set sire = 'Sample Sire' where id = $1`, [id]);
  const token = await make(id, { contacts: [await contact(), theirs] });
  const c = await openCard(token);
  assert(c.name === "Sample Dusty Echo" && c.note === "Ties fine" && c.contacts.length === 1, "the card is wrong");
  assert(c.sire === null && c.results === null && c.papers === null && !("owner_id" in c), "an unticked part shows");
  await as(me); const full = await openCard(await make(id, { parts: ["pedigree", "results", "papers", "numbers", "milestones"] }));
  assert(full.sire === "Sample Sire" && Array.isArray(full.results) && Array.isArray(full.papers), "a ticked part is missing");
  await as(me); assert((await one(`select opens from horsegpt.horse_cards where token = $1`, [token])).opens === 1, "the open wasn't counted");
});

await check("a closed, ended or switched-off card, and one whose maker left, opens nothing", async () => {
  const me = await member(); const next = await member(); const id = await horse(me);
  await as(me); const a = await make(id); const b = await make(id); const c = await make(id);
  await db.query(`select horsegpt.horse_card_stop((select id from horsegpt.horse_cards where token = $1))`, [a]);
  assert(await openCard(a) === null && await openCard(b), "a stopped card opened");
  await asOwner(); await db.query(`update horsegpt.horse_cards set ends_on = current_date - 1 where token = $1`, [b]);
  assert(await openCard(b) === null, "an ended card opened");
  await setting("horse_cards_on", "false"); assert(await openCard(c) === null, "the switch didn't hold"); await setting("horse_cards_on", "true");
  await asOwner(); await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.animals set owner_id = $2 where id = $1`, [id, next]);
  await db.query(`update horsegpt.animal_ties set status = 'ended' where animal_id = $1`, [id]);
  await db.query("set local session_replication_role = origin");
  assert(await openCard(c) === null, "the old owner's card still opens");
});

await check("only an owner makes or stops a card, inside Admin's limits", async () => {
  const me = await member(); const other = await member(); const id = await horse(me);
  const sql = `select horsegpt.horse_card_make($1, 'Hauler', '{}', '{}', null, current_date + $2::int)`;
  await as(me); const token = await make(id);
  assert((await refusal(sql, [id, 400]))?.includes("HG_DAY"), "a card outlived the most days");
  await as(other);
  assert((await refusal(sql, [id, 1]))?.includes("Only an owner"), "a stranger made a card");
  assert(await count(`select 1 from horsegpt.horse_cards where animal_id = $1`, [id]) === 0, "a stranger read the card");
  assert((await refusal(`select horsegpt.horse_card_open($1)`, [token]))?.includes("permission denied"), "a member called the server's function");
  await setting("horse_cards_max", "1"); await as(me);
  assert((await refusal(sql, [id, 1]))?.includes("HG_LIMIT"), "the limit didn't hold");
});

await check("visits count for others only, and only the horse's people read the count", async () => {
  const me = await member(); const other = await member(); const id = await horse(me);
  for (const who of [me, other, other]) { await as(who); await db.query(`select horsegpt.horse_viewed($1)`, [id]); }
  assert(await count(`select 1 from horsegpt.horse_views where animal_id = $1`, [id]) === 0, "a visitor read the count");
  await as(me); assert((await one(`select opens from horsegpt.horse_views where animal_id = $1`, [id])).opens === 2, "the count is wrong");
  await asOwner(); assert(await count(`select 1 from core.graph_edges e join horsegpt.horse_views r on r.id = e.from_uuid where r.animal_id = $1 and e.to_uuid = $1 and e.relation_type = 'about' and e.is_active`, [id]) === 1, "the visit count isn't linked to the horse");
});

await check("an owner sees followers and can take one off; nobody else can", async () => {
  const me = await member(); const fan = await member(); const id = await horse(me);
  await asOwner(); await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'animal', $2)`, [fan, id]);
  await as(fan); assert(await count(`select * from horsegpt.horse_followers($1)`, [id]) === 0, "a follower read the list");
  assert((await refusal(`select horsegpt.horse_follower_remove($1, $2)`, [id, fan]))?.includes("Only an owner"), "a stranger took a follower off");
  await as(me); assert(await count(`select * from horsegpt.horse_followers($1)`, [id]) === 1, "the owner sees no follower");
  await db.query(`select horsegpt.horse_follower_remove($1, $2)`, [id, fan]);
  assert(await count(`select * from horsegpt.horse_followers($1)`, [id]) === 0, "the follower is still there");
});

await check("a phone for someone without an account is read and saved by the horse's people only", async () => {
  const me = await member(); const other = await member(); const id = await horse(me);
  await asOwner(); const { id: tie } = await one(`insert into horsegpt.animal_ties (animal_id, party_name, role, permission, status, created_by) values ($1, 'Sample Uncle', 'co_owner', 'view', 'pending', $2) returning id`, [id, me]);
  await as(other);
  assert((await refusal(`select horsegpt.horse_person_contact_save($1, '555', null)`, [tie]))?.includes("Only owners"), "a stranger saved a number");
  await as(me); await db.query(`select horsegpt.horse_person_contact_save($1, '8015550100', '')`, [tie]);
  const [row] = (await db.query(`select * from horsegpt.horse_person_contacts($1)`, [id])).rows;
  assert(row?.phone === "8015550100" && row.email === null && row.name === "Sample Uncle", "the number didn't come back");
  await as(other); assert(await count(`select * from horsegpt.horse_person_contacts($1)`, [id]) === 0, "a stranger read the number");
  assert((await refusal(`select 1 from horsegpt_lockbox.horse_person_contacts`))?.includes("permission denied"), "the locked table opened");
});

async function sell(id, next) {
  await asOwner(); await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.animals set owner_id = $2 where id = $1`, [id, next]);
  await db.query(`update horsegpt.animal_ties set status = 'ended' where animal_id = $1 and party_user_id is not null`, [id]);
  await db.query("set local session_replication_role = origin");
}

await check("numbers an earlier owner saved are kept and not shown to the next one", async () => {
  const me = await member(); const next = await member(); const id = await horse(me);
  await asOwner(); const { id: tie } = await one(`insert into horsegpt.animal_ties (animal_id, party_name, role, permission, status, created_by) values ($1, 'Sample Uncle', 'co_owner', 'view', 'pending', $2) returning id`, [id, me]);
  const save = `select horsegpt.horse_person_contact_save($1, $2, '')`; const read = async () => one(`select * from horsegpt.horse_person_contacts($1)`, [id]);
  await as(me); await db.query(save, [tie, "8015550100"]); await sell(id, next);
  await as(next); const row = await read(); assert(row?.name === "Sample Uncle" && row.phone === null, "the new owner reads the old owner's number");
  await db.query(save, [tie, "8015550199"]); assert((await read()).phone === "8015550199", "the new owner's own number didn't save");
  await db.query(save, [tie, ""]); assert((await read()).phone === null, "the new owner couldn't clear their own");
  await asOwner(); assert(await count(`select 1 from horsegpt_lockbox.horse_person_contacts where tie_id = $1 and phone = '8015550100' and saved_by = $2`, [tie, me]) === 1, "the first number was lost");
});

await check("a card and its name stay with the owner who made it, and don't use up the next owner's cards", async () => {
  const me = await member(); const next = await member(); const id = await horse(me);
  await setting("horse_cards_max", "1"); await as(me); const token = await make(id);
  const listed = () => count(`select label from horsegpt.horse_cards where animal_id = $1`, [id]);
  assert(await listed() === 1, "the maker doesn't see their card"); await sell(id, next);
  await as(next); assert(await listed() === 0, "the new owner reads the last owner's card");
  const mine = await make(id); await as(next); assert(await listed() === 1 && (await openCard(mine)).label === "Hauler", "the new owner's own card doesn't work");
  assert(await openCard(token) === null, "the last owner's card opened");
  await asOwner(); assert(await count(`select 1 from horsegpt.horse_cards where token = $1`, [token]) === 1, "the first card was lost");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
