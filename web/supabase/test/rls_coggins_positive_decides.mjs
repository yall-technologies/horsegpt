// Two Coggins for one horse and one test day that say different things: the positive decides whichever was saved last, and the member is told (change file 20261226169912).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_coggins_positive_decides.mjs
import { readFileSync } from "node:fs";
import { mayBePositive } from "../../lib/coggins-plain.ts";
import { isPositive } from "../../lib/vaccines.ts";
import { cogginsAnswer } from "../../src/features/uploads-documents/domain/coggins-answer.ts";
import { as, check, db, finish } from "./harness/rls-harness.mjs";
import { asOwner, assert, horse, member } from "./harness/uploads-helpers.mjs";

const rows = async (q, p = []) => (await db.query(q, p)).rows;
const [POS, NEG] = [{ result: "Positive" }, { result: "Negative" }];
/** One Coggins, `ago` days back, saved after all the others. */
let clock = 0;
async function save(uid, animal, details, ago = 5) {
  await asOwner();
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: "authenticated" })]);
  return (await rows(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_by, created_at)
    values ($1, 'travel', 'coggins', current_date - $2::int, $3, $4, now() + make_interval(secs => $5)) returning id`, [animal, ago, details, uid, ++clock]))[0].id;
}
const good = async (animal) => { await asOwner(); return (await rows("select horsegpt.coggins_standing($1) id, jsonb_array_length(horsegpt.horse_card_papers($1)) n", [animal])).every((r) => r.id && r.n === 1); };
const ready = async (uid, animal) => { await as("authenticated", uid); return (await rows("select horsegpt.lane2_coggins_ready($1) r", [animal]))[0].r; };
const told = async (uid) => { await asOwner(); return rows("select category, title, body, link from horsegpt.notifications where user_id = $1 and kind = 'coggins_disagree'", [uid]); };

await check("on one test day a positive decides, whichever was saved last, and the member is told once", async () => {
  for (const [first, second] of [[POS, NEG], [NEG, POS], [{ result: "+" }, NEG], [{ result: "Reactive" }, { result: "Non-reactive" }]]) {
    const u = await member(), a = await horse(u), what = `${first.result} then ${second.result}`;
    await save(u, a, first); await save(u, a, second);
    assert(!(await good(a)) && !(await ready(u, a)), `${what}: ready`);
    const said = await told(u);
    assert(said.length === 1 && said[0].category === "safety" && said[0].link === `/care/${a}`, `${what}: ${JSON.stringify(said)}`);
  }
});

await check("two negatives, or an empty one and a negative, stay ready and nobody is told", async () => {
  for (const first of [NEG, {}, { result: "waiting on the lab" }]) {
    const u = await member(), a = await horse(u);
    await save(u, a, first); await save(u, a, NEG);
    assert((await good(a)) && (await ready(u, a)) && !(await told(u)).length, JSON.stringify(first));
  }
});

await check("a test on a later day still replaces an older one, both ways", async () => {
  const u = await member(), [a, b] = [await horse(u, "One"), await horse(u, "Two")];
  await save(u, a, POS, 60); await save(u, a, NEG, 5);
  await save(u, b, NEG, 60); await save(u, b, POS, 5);
  assert((await good(a)) && !(await good(b)) && !(await told(u)).length, "the newest day no longer decides");
});

await check("taking the wrong one off, or putting its result right, settles it; an edit that changes no result tells nobody again", async () => {
  const u = await member(), a = await horse(u), wrong = await save(u, a, POS);
  const right = await save(u, a, NEG);
  await as("authenticated", u);
  await db.query("update horsegpt.care_records set expires_on = current_date + 100, details = details || '{\"lab\":\"Sample Lab\"}' where id = $1", [right]);
  assert((await told(u)).length === 1, "told again");
  await as("authenticated", u);
  await db.query("select horsegpt.care_record_remove($1)", [wrong]);
  assert(await good(a), "not ready after the wrong one came off");
  const b = await horse(u, "Two"), one = await save(u, b, NEG);
  await save(u, b, NEG);
  await as("authenticated", u);
  await db.query("update horsegpt.care_records set details = '{\"result\":\"positive\"}' where id = $1", [one]);
  assert(!(await good(b)) && (await told(u)).length === 2, "a result changed to positive");
});

await check("event check-in is handed the positive", async () => {
  const u = await member(), a = await horse(u);
  await save(u, a, POS); await save(u, a, NEG);
  const [{ id }] = await rows("insert into horsegpt.events (owner_id, name, slug, kind, starts_on, state) values ($1, 'Sample', 'sample-decides', 'jackpot', current_date + 9, 'TX') returning id", [u]);
  const [{ id: cls }] = await rows("insert into horsegpt.classes (event_id, name) values ($1, 'Open') returning id", [id]);
  await db.query("insert into horsegpt.entries (event_id, class_id, entrant_id, animal_id, horse_name, rider_name, status) values ($1, $2, $3, $4, 'Sample', 'Sample Rider', 'entered')", [id, cls, u, a]);
  await as("authenticated", u);
  const got = await rows("select result from horsegpt.gate_coggins($1)", [id]);
  assert(got.length === 1 && got[0].result === "Positive", JSON.stringify(got));
});

await check("a member who can't see the other paper learns nothing; the owner is told", async () => {
  const u = await member(), a = await horse(u);
  await asOwner();
  const vet = await member();
  const hidden = await save(u, a, POS);
  await asOwner();
  await db.query("update horsegpt.care_records set only_me = true where id = $1", [hidden]);
  await save(vet, a, NEG);
  assert((await told(vet)).length === 0 && (await told(u)).length === 1 && !(await good(a)), "told the wrong member");
});

await check("only the server may ask the new questions", async () => {
  const u = await member();
  for (const [role, id] of [["authenticated", u], ["anon", null]]) for (const call of ["coggins_may_be_positive('pos')", "coggins_disagree()"]) {
    await as(role, id);
    await db.query("savepoint s");
    const code = await db.query(`select horsegpt.${call}`).then(() => "answered", (e) => e.code);
    await db.query("rollback to savepoint s");
    assert(code === "42501", `${role} ${call}: ${code}`);
  }
});

await check("the screens and the database agree on what could be a positive, and nothing read as positive is left out", async () => {
  const P = ["Positive", "pos", "+", "POSITIVO", "reactive", "Non-reactive", "no reactivo", "negative", "neg", "suspect", "pending", "not", "was", "posted", "7", "( )", "\n"], all = new Set(["", ...P]);
  for (const a of P) for (const b of P) { all.add(`${a} ${b}`); for (const c of P) all.add(`${a} ${b} ${c}`); }
  for (const w of JSON.stringify(JSON.parse(readFileSync(new URL("../../tests/unit/coggins-wordings.json", import.meta.url), "utf8"))).match(/"(?:[^"\\]|\\.)*"/g)) all.add(JSON.parse(w));
  await asOwner();
  const odd = (await rows("select w, horsegpt.coggins_may_be_positive(w) db from unnest($1::text[]) w", [[...all]]))
    .filter(({ w, db: d }) => d !== mayBePositive(w) || (!d && (isPositive(w) || cogginsAnswer(w) === "positive")));
  assert(!odd.length, `${odd.length} of ${all.size}: ${JSON.stringify(odd.slice(0, 5))}`);
});

await finish();
