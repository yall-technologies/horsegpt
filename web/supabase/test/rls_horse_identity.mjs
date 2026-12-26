// Heights, ID photos and chip lookup: editors write, viewers read, only the horse's own photos count, and a chip opens only a tag that is on.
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
const photo = async (owner, animal) => { await as(owner); return (await one(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2) returning id`, [animal, `${owner}/${randomUUID()}.jpg`])).id; };
const HEIGHT = `insert into horsegpt.horse_heights (animal_id, inches, measured_on) values ($1, 62, '2026-05-01') returning id`;
const SIDE = `insert into horsegpt.horse_id_photos (animal_id, side, photo_id, marks) values ($1, 'left', $2, $3) returning id`;

await check("an editor saves a height and an ID photo; another member reads them but can't change them", async () => {
  const me = await member(); const other = await member(); const id = await horse(me); const p = await photo(me, id);
  await as(me); await db.query(HEIGHT, [id]); const s = await one(SIDE, [id, p, "[]"]);
  await as(other);
  assert(await count(`select 1 from horsegpt.horse_heights where animal_id = $1`, [id]) === 1, "a member can't read a shared horse's height");
  assert(await count(`update horsegpt.horse_id_photos set marks = '[]' where id = $1`, [s.id]) === 0, "a stranger changed an ID photo");
  assert((await refusal(HEIGHT.replace("05-01", "05-02"), [id]))?.includes("row-level security"), "a stranger added a height");
});

await check("a private horse's heights and ID photos stay hidden", async () => {
  const me = await member(); const other = await member(); const id = await horse(me, "private"); const p = await photo(me, id);
  await as(me); await db.query(HEIGHT, [id]); await db.query(SIDE, [id, p, "[]"]);
  await as(other);
  for (const t of ["horse_heights", "horse_id_photos"]) assert(await count(`select 1 from horsegpt.${t} where animal_id = $1`, [id]) === 0, `a stranger read ${t}`);
});

await check("only this horse's own photo counts, and Admin's mark limit holds", async () => {
  const me = await member(); const id = await horse(me);
  await as(me); const second = (await one(`insert into horsegpt.animals (name) values ('Sample Second') returning id`)).id;
  const wrong = await photo(me, second); const right = await photo(me, id);
  await as(me);
  assert((await refusal(SIDE, [id, wrong, "[]"]))?.includes("HG_NOT_FOUND"), "another horse's photo was taken");
  await setting("horse_id_marks_max", "1"); await as(me);
  assert((await refusal(SIDE, [id, right, "[{},{}]"]))?.includes("HG_LIMIT"), "more marks than Admin allows");
  await db.query(SIDE, [id, right, "[{}]"]);
  await db.query(`delete from horsegpt.animal_photos where id = $1`, [right]);
  assert(await count(`select 1 from horsegpt.horse_id_photos where animal_id = $1`, [id]) === 0, "the ID photo outlived its photo");
});

await check("a chip number opens a horse's tag only when the owner has one on, and lookups are counted", async () => {
  const me = await member(); const other = await member(); const id = await horse(me);
  const chip = `985${String(Math.floor(Math.random() * 1e12)).padStart(12, "0")}`;
  await as(me); await db.query(`select horsegpt.animal_identifier_add($1, 'microchip', $2)`, [id, chip]);
  const look = async (n) => { await as(other); return (await one(`select horsegpt.horse_by_chip($1) as t`, [n])).t; };
  assert(await look(chip) === null, "a horse without a tag was given away");
  await as(me); const { token } = await one(`select horsegpt.horse_tag_save($1, true, null, '{}', '{}') as token`, [id]);
  assert(await look(` ${chip.slice(0, 3)}-${chip.slice(3)} `) === token, "the chip didn't open the tag");
  assert(await look(chip.slice(0, 14)) === null, "part of a number matched");
  assert(await look("") === null, "an empty number matched");
  await setting("horse_chip_lookups_per_day", "1"); await as(other);
  assert((await refusal(`select horsegpt.horse_by_chip($1)`, [chip]))?.includes("HG_LIMIT"), "lookups aren't counted");
  await asOwner(); await db.query("set local role anon");
  assert((await refusal(`select horsegpt.horse_by_chip($1)`, [chip]))?.includes("permission denied"), "anyone can look up chips");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
