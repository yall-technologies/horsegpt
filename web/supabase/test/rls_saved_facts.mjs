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
await check("what members can't see, the AI isn't given: hidden people, horses, events and results", async () => {
  const hide = [["person", "rider_name"], ["horse", "horse_name"], ["horse", "registry_horse"], ["horse", "animal"], ["event", "event"], ["result", "result"]];
  for (const [kind, target] of hide) {
    const ref = `Zzhid ${kind} ${target}`;
    await asOwner();
    await db.query(`insert into horsegpt.known_facts (subject_kind, subject_ref, field, value, trust_level, created_via) values ($1, $2, 'note', 'Zzhid story', 2, 'research')`, [kind, ref]);
    assert((await ask(ref, ["zzhid", "story"])).some((r) => r.subject_ref === ref), `${ref} should be found before it is hidden`);
    await asOwner();
    await db.query(`insert into horsegpt.suppressions (target_kind, value) values ($1, upper($2))`, [target, ref]);
    assert(!(await ask(ref, ["zzhid", "story"])).some((r) => r.subject_ref === ref), `${ref} came back after it was hidden`);
  }
});
await check("facts tied to a hidden record or a minor's rider profile stay out", async () => {
  await asOwner();
  const animal = "00000000-0000-4000-8000-0000000000aa", event = "00000000-0000-4000-8000-0000000000bb";
  const shown = async (args) => (await rows(`select horsegpt.known_fact_showable('official', 'other', 'Zzlink', $1, $2, $3) as ok`, args))[0].ok;
  assert(await shown([animal, event, null]), "a linked fact should show");
  await db.query(`insert into horsegpt.suppressions (target_kind, value) values ('animal', $1)`, [animal]);
  assert(!(await shown([animal, null, null])) && (await shown([null, event, null])), "a hidden horse's fact showed");
  await db.query(`insert into horsegpt.suppressions (target_kind, value) values ('event', $1)`, [event]);
  assert(!(await shown([null, event, null])), "a hidden event's fact showed");
  const owner = "00000000-0000-4000-8000-0000000000cc";
  const [{ code }] = await rows(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash('zz.young@example.test')) returning code`);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'zz.young@example.test', $2)`,
    [owner, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  const [{ id }] = await rows(`insert into horsegpt.profiles (owner_id, kind, slug, name, is_minor) values ($1, 'rider', 'rider-ab12cd', 'Z.Y.', true) returning id`, [owner]);
  assert(!(await shown([null, null, id])), "a minor's fact showed");
  await db.query(`update horsegpt.profiles set is_minor = false where id = $1`, [id]);
  assert(await shown([null, null, id]), "a grown rider's fact should show");
});
await check("a very long question is still quick", async () => {
  const t = Date.now();
  await ask(Array.from({ length: 10000 }, (_, i) => String.fromCharCode(97 + (i % 26))).join(" "), Array.from({ length: 300 }, (_, i) => `zz${i}`));
  assert(Date.now() - t < 2000, `took ${Date.now() - t} ms`);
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
