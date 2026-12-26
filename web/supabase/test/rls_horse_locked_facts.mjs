// Facts that lock once a horse is tied to its registry record: only what the Owner lists, only with a record, and a decided claim puts them right.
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
const lock = async (list) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'horse_locked_facts'`, [list]); };
const papered = async (me) => { const id = await horse(me); await db.query(`update horsegpt.animals set registry_ref = 'SAMPLE-1', sire = 'Sample Sire', foal_year = 2019 where id = $1`, [id]); return id; };
const set = (col) => `update horsegpt.animals set ${col} = $2 where id = $1`;
const now = async (id) => { await asOwner(); return one(`select * from horsegpt.animals where id = $1`, [id]); };
async function claim(me, id, field, value, status) {
  await as(me);
  const { id: fix } = await one(`insert into horsegpt.data_fixes (target_kind, target_id, kind, field, suggested_value) values ('animal', $1, 'fix', $2, $3) returning id`, [id, field, value]);
  const staff = await member(); await db.query(`insert into horsegpt.admins (user_id, role) values ($1, 'owner')`, [staff]);
  await as(staff); return refusal(`select horsegpt.admin_review_fix($1, $2, 'Sample')`, [fix, status]);
}

await check("nothing locks until the Owner lists a fact", async () => {
  await asOwner(); assert((await one(`select value #>> '{}' as v from horsegpt.system_settings where key = 'horse_locked_facts'`)).v === "", "the list doesn't start empty");
  const me = await member(); const id = await papered(me); assert(await refusal(set("sire"), [id, "Sample Other"]) === null, "an unlisted fact was locked");
});

await check("a listed fact locks only with a registry record, and a blank can still be filled", async () => {
  const me = await member(); await lock("Sire, dam , Registry record"); const plain = await horse(me);
  await as(me); assert(await refusal(set("sire"), [plain, "Sample Other"]) === null, "a horse with no record was locked");
  await lock(""); const id = await papered(me); await lock("Sire, dam , Registry record"); await as(me);
  assert((await refusal(set("sire"), [id, "Sample Other"]))?.includes("HG_LOCKED: sire"), "the sire changed");
  assert((await refusal(set("registry_ref"), [id, null]))?.includes("HG_LOCKED: registry_ref"), "the record came off");
  assert(await refusal(set("dam"), [id, "Sample Dam"]) === null, "a blank couldn't be filled");
  assert(await refusal(set("color"), [id, "Bay"]) === null, "an unlisted fact was locked");
});

await check("the registry record locks along with any listed fact", async () => {
  const me = await member(); const id = await papered(me); await lock("Sire"); await as(me);
  assert((await refusal(set("registry_ref"), [id, null]))?.includes("HG_LOCKED: registry_ref"), "the record came off");
  assert((await refusal(set("registry_ref"), [id, "SAMPLE-2"]))?.includes("HG_LOCKED: registry_ref"), "the record was swapped");
  assert((await one(`select horsegpt.horse_locked($1) as l`, [id])).l.join() === "registry_ref,sire", "the page isn't told both are locked");
  assert(await claim(me, id, "record", "Not this record", "done") === null && (await now(id)).registry_ref === null, "an agreed claim didn't take the record off");
  const other = await papered(me); await lock("Something else"); await as(me);
  assert(await refusal(set("registry_ref"), [other, null]) === null, "a word that isn't a fact locked the record");
});

await check("the pedigree can't say a different sire, but the same name can be tied to its record", async () => {
  const me = await member(); const id = await papered(me); await lock("Sire"); await as(me);
  const add = `insert into horsegpt.animal_parentage (animal_id, side, parent_name, source) values ($1, 'sire', $2, 'user')`;
  assert((await refusal(add, [id, "Sample Other"]))?.includes("HG_LOCKED: sire"), "the pedigree said another sire");
  assert(await refusal(add, [id, "sample sire"]) === null, "the same sire was refused");
  assert((await refusal(`delete from horsegpt.animal_parentage where animal_id = $1`, [id]))?.includes("HG_LOCKED"), "the sire came off the pedigree");
});

await check("a claim staff agree with changes the horse; a refused one and a bad day don't", async () => {
  const me = await member(); const id = await papered(me); await lock("Sire, Foaling date");
  assert(await claim(me, id, "sire", "Sample Real Sire", "rejected") === null && (await now(id)).sire === "Sample Sire", "a refused claim changed it");
  assert(await claim(me, id, "sire", "Sample Real Sire", "done") === null && (await now(id)).sire === "Sample Real Sire", "the agreed claim changed nothing");
  assert((await claim(me, id, "foaled", "spring", "done"))?.includes("HG_BAD_VALUE"), "a day that isn't one was taken");
  assert(await claim(me, id, "foaled", "2018-04-02", "done") === null && (await now(id)).foal_year === 2018, "the foaling day didn't change");
  await as(me); assert((await refusal(set("sire"), [id, "Sample Other"]))?.includes("HG_LOCKED"), "it stayed open after the claim");
});

await check("a claim about a fact that isn't locked leaves the horse alone, as before", async () => {
  const me = await member(); const id = await papered(me); await lock("Dam");
  assert(await claim(me, id, "sire", "Sample Real Sire", "done") === null && (await now(id)).sire === "Sample Sire", "it changed");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
