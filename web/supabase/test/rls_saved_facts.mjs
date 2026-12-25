// Saved facts lookup (20261223087700): the AI finds what we already saved, by name first, and stays inside its limit.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_saved_facts.mjs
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
const HORSE = "Zzyx For Cash", SQL = `select subject_ref, field, value from horsegpt.saved_facts_for($1, $2, $3)`;
async function fact(subject, field, value, extra = {}) {
  await asOwner();
  await db.query(`insert into horsegpt.known_facts (subject_kind, subject_ref, field, value, trust_level, status, created_via, last_confirmed_at)
    values ('horse', $1, $2, $3, $4, $5, 'research', $6)`, [subject, field, value, extra.trust ?? 2, extra.status ?? "official", extra.at ?? "2026-12-01"]);
}
async function ask(question, words, limit = 400) {
  await as("service_role", null);
  return rows(SQL, [question, words, limit]);
}

await check("the horse the question names comes before newer facts that share its words", async () => {
  await fact(HORSE, "sire", "Rocket Wrangler", { trust: 3 });
  for (let i = 0; i < 30; i++) await fact(`Zzyx Foal ${i}`, "sire", "Easy Zzyx Cash", { at: "2026-12-20" });
  const [first] = await ask(`Who is the sire of ${HORSE}?`, ["sire", "zzyx", "cash"]);
  assert(first?.subject_ref === HORSE && first.value === "Rocket Wrangler", `got ${JSON.stringify(first)}`);
});
await check("a name is found even when the question's other words match nothing", async () => {
  await fact(HORSE, "color", "Sorrel");
  assert((await ask(`Has anyone photographed ${HORSE} lately`, ["anyone", "photographed", "zzyx", "cash"])).some((r) => r.value === "Sorrel"), "not found");
});
await check("the best match is kept when only a few may come back", async () => {
  for (let i = 0; i < 20; i++) await fact(`Zzyx Filler ${i}`, "note", "Zzyx derby story", { at: "2026-12-20" });
  await fact("2026 Zzyx Derby", "winner", "Quorra");
  const got = await ask("Who won the 2026 Zzyx Derby?", ["2026", "zzyx", "derby"], 1);
  assert(got.length === 1 && got[0].value === "Quorra", `got ${JSON.stringify(got)}`);
});
await check("retired facts stay out, and a question with no usable words finds nothing", async () => {
  await fact(HORSE, "sire", "Wrong Horse", { status: "retired" });
  assert((await ask(HORSE, ["zzyx", "cash"])).length === 0, "a retired fact came back");
  assert((await ask("?!", [])).length === 0, "something came back");
});
await check("the Admin limit holds the lookup back", async () => {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '100' where key = 'saved_facts_reach'`);
  for (let i = 0; i < 130; i++) await fact(`Qqal ${i}`, "note", "Qqal story");
  assert((await ask("qqal", ["qqal"])).length === 100, "the limit did not hold");
});
await check("members can't call the lookup themselves", async () => {
  await as("authenticated", "00000000-0000-4000-8000-000000000001");
  await mustFail(SQL, [HORSE, ["zzyx"], 5], /permission denied/);
  await as("anon", null);
  await mustFail(SQL, [HORSE, ["zzyx"], 5], /permission denied/);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
