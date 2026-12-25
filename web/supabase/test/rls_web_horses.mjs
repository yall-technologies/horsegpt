// Web horses (20261224219500): a horse the AI reads about and we don't hold becomes an unclaimed record with its page.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_web_horses.mjs
import { randomUUID } from "node:crypto";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); if (process.env.DEBUG) console.log(e.stack); }
  finally { await db.query("rollback"); }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() { await db.query("reset role"); await db.query(`select set_config('request.jwt.claims', '', true)`); }
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try { await db.query(sql, params); } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const HORSE = "Zzyx Web Horse", PAGE = "https://horses.example.test/zzyx", OTHER = "https://other.example.test/zzyx";

async function page(url) {
  await asOwner();
  const [r] = await rows(`insert into horsegpt.web_sources (url_canonical, domain, title) values ($1, 'example.test', 'Test page')
    on conflict (url_canonical) do update set title = excluded.title returning id`, [url]);
  return r.id;
}
async function fact(field, value, url = PAGE, extra = {}) {
  const source = await page(url);
  const [f] = await rows(`insert into horsegpt.known_facts (subject_kind, subject_ref, field, value, trust_level, status, created_via, last_confirmed_at, source_id)
    values ('horse', $1, $2, $3, 2, $4, $5, now(), $6) returning id`, [extra.name ?? HORSE, field, value, extra.status ?? "official", extra.via ?? "research", source]);
  await db.query(`insert into horsegpt.known_fact_sources (fact_id, source_id) values ($1, $2) on conflict do nothing`, [f.id, source]);
}
async function save(name = HORSE) {
  await as("service_role", null);
  const [r] = await rows(`select horsegpt.svc_web_horse_save($1) r`, [name]);
  await asOwner();
  return r.r;
}
const horses = (what = "*") => rows(`select ${what} from horsegpt.animals where lower(name) = lower($1)`, [HORSE]);
async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`, id = randomUUID();
  const [{ code }] = await rows(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}

await check("one page with two hard facts makes one unclaimed horse with its source page", async () => {
  await fact("foaled", "Foaled April 3, 2015"); await fact("sire", "Test Sire (QH)"); await fact("dam", "Test Dam SI 98"); await fact("sex", "Bay mare"); await fact("color", "Bay");
  assert((await save()) === "made", "not made");
  const [h, ...more] = await horses();
  assert(h && !more.length, "expected one horse");
  assert(h.owner_id === null && h.claim_status === "unclaimed" && h.external_source === "web" && h.source_url === PAGE && h.fetched_at, "source or owner wrong");
  assert(h.foal_year === 2015 && h.sire === "Test Sire" && h.dam === "Test Dam" && h.sex === "mare" && h.color === "bay", JSON.stringify(h));
  assert((await rows(`select 1 from horsegpt.known_facts where animal_id = $1`, [h.id])).length === 5, "facts not linked");
  assert((await rows(`select 1 from horsegpt.animal_ties where animal_id = $1`, [h.id])).length === 0, "someone was tied to it");
});
await check("asked again, it adds the new facts to the same horse", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire"); await save();
  await fact("dam", "Test Dam", OTHER);
  assert((await save()) === "joined" && (await horses()).length === 1, "a second horse was made");
  assert((await rows(`select 1 from horsegpt.known_facts where lower(subject_ref) = lower($1) and animal_id is null`, [HORSE])).length === 0, "new fact not linked");
});
await check("too few hard facts on one page makes nothing, even when two pages add up", async () => {
  await fact("sire", "Test Sire"); await fact("color", "Bay"); await fact("dam", "Test Dam", OTHER);
  assert((await save()) === "thin" && !(await horses()).length, "a horse was made");
});
await check("pages that disagree make nothing: they may be two horses", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire"); await fact("foaled", "2009", OTHER);
  assert((await save()) === "unsure" && !(await horses()).length, "a horse was made");
});
await check("the same fact written two ways is not a disagreement", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire"); await fact("sire", "TEST SIRE (QH)", OTHER);
  assert((await save()) === "made", "refused");
});
await check("a name we already hold is never made again and never joined", async () => {
  const owner = await member();
  await db.query(`insert into horsegpt.animals (owner_id, name) values ($1, $2)`, [owner, HORSE.toUpperCase()]);
  await fact("foaled", "2015"); await fact("sire", "Test Sire");
  assert((await save()) === "held" && (await horses()).length === 1, "made or joined");
  assert((await rows(`select 1 from horsegpt.known_facts where lower(subject_ref) = lower($1) and animal_id is not null`, [HORSE])).length === 0, "facts joined by name alone");
});
await check("a horse in our own results is held too", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire"); await fact("winner_time", "14.2", PAGE, { via: "producer" });
  assert((await save()) === "held", "made");
});
await check("0 in Admin turns it off, and a higher number asks for more", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire");
  await db.query(`update horsegpt.system_settings set value = '0' where key = 'web_horse_min_facts'`);
  assert((await save()) === "off", "still on");
  await db.query(`update horsegpt.system_settings set value = '3' where key = 'web_horse_min_facts'`);
  assert((await save()) === "thin", "number not used");
});
await check("facts staff retired or hid don't count", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire", PAGE, { status: "retired" });
  assert((await save()) === "thin", "a retired fact counted");
});
await check("only the server can run it", async () => {
  const me = await member();
  for (const [role, uid] of [["authenticated", me], ["anon", null]]) { await as(role, uid); await mustFail(`select horsegpt.svc_web_horse_save('x')`, [], /permission denied/); }
});
await check("members see the horse, also after blocking someone; nobody can change it", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire"); await save();
  const me = await member(), other = await member();
  await as("authenticated", me);
  assert((await horses("id, name, owner_id, source_url, fetched_at")).length === 1, "not visible");
  await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [me, other]);
  await db.query(`insert into horsegpt.animals (owner_id, name) values ($1, 'Zzyx Blocked Horse')`, [other]);
  await as("authenticated", me);
  assert((await horses("id, name, owner_id, source_url, fetched_at")).length === 1, "hidden after a block");
  assert((await rows(`select 1 from horsegpt.animals where name = 'Zzyx Blocked Horse'`)).length === 0, "a blocked owner's horse shows");
  const r = await db.query(`update horsegpt.animals set color = 'gray' where lower(name) = lower($1)`, [HORSE]);
  assert(r.rowCount === 0, "a member changed it");
});
await check("no other horse can be without an owner", async () => {
  await mustFail(`insert into horsegpt.animals (owner_id, name) values (null, 'Zzyx Nobody')`, [], /animals_owner_or_web/);
  const me = await member();
  await as("authenticated", me);
  await mustFail(`insert into horsegpt.animals (owner_id, name, external_source, source_url, claim_status) values (null, 'Zzyx Fake', 'web', 'https://a.example.test', 'unclaimed')`, [], /row-level security|permission/);
});
await check("a member's own horse still gets its owner tie", async () => {
  const me = await member();
  const [h] = await rows(`insert into horsegpt.animals (owner_id, name) values ($1, 'Zzyx Own Horse') returning id`, [me]);
  assert((await rows(`select 1 from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2 and role = 'owner'`, [h.id, me])).length === 1, "no tie");
});

await check("a member can put only a web page as a horse's source", async () => {
  const me = await member();
  await as("authenticated", me);
  await mustFail(`insert into horsegpt.animals (owner_id, name, source_url) values ($1, 'Zzyx Link', 'javascript:alert(1)')`, [me], /animals_source_url_page/);
});
await check("a member who claims the horse becomes its owner, and it is no longer unclaimed", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire"); await save();
  const me = await member();
  const [h] = await horses();
  await as("authenticated", me);
  const [c] = await rows(`select horsegpt.lane1_claim_horse($1, null) r`, [h.id]);
  assert(c.r === "asked", `a name alone gave it away: ${c.r}`);
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: me, role: "authenticated" })]);
  await db.query(`select horsegpt.link_claim_give($1, $2, null, 'friend_invite', null)`, [me, h.id]);
  const [now] = await horses();
  assert(now.owner_id === me && now.claim_status === "claimed", JSON.stringify(now));
  assert((await rows(`select 1 from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2 and role = 'owner' and status = 'active'`, [h.id, me])).length === 1, "no owner tie");
});
await check("a member can report a wrong record, and staff can hide it", async () => {
  await fact("foaled", "2015"); await fact("sire", "Test Sire"); await save();
  const [h] = await horses();
  await as("authenticated", await member());
  await db.query(`select horsegpt.report_item('animal', $1, 'other', 'Wrong horse')`, [h.id]);
  const staff = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [staff]);
  await as("authenticated", staff);
  const [report] = await rows(`select id, target_label from horsegpt.admin_reports('open') where target_id = $1`, [h.id]);
  assert(report?.target_label === HORSE, "staff can't see the report");
  await rows(`select horsegpt.admin_resolve_report($1, 'hide', null)`, [report.id]);
  assert((await save()) === "held" && (await horses()).length === 1, "a hidden record came back");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
