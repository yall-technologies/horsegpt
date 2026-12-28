// A horse's Coggins readiness needs a plain negative result, in date, on its newest Coggins. Anything else is not ready.
import pg from "pg";
import { cogginsAnswer } from "../../src/features/uploads-documents/domain/coggins-answer.ts";
import { COGGINS_PLAIN_PATTERN } from "../../src/features/uploads-documents/domain/coggins-plain.ts";
import { gateCoggins } from "../../src/features/uploads-documents/domain/coggins-scan.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];

async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}

const one = async (q, p = []) => (await db.query(q, p)).rows[0];
const same = (got, want, what) => { if (got !== want) throw new Error(`${what}: got ${got}, wanted ${want}`); };

async function as(role, uid) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asSystem(uid) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: "authenticated" })]);
}
async function member(first) {
  await db.query("reset role");
  const email = `${first}-${Math.random().toString(36).slice(2)}@example.test`;
  const inv = await one("insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code", [email]);
  const meta = { invite_code: inv.code, first_name: first, last_name: "Sample", residence_state: "TX", is_18_plus: true };
  return (await one("insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), $1, $2) returning id", [email, meta])).id;
}
async function horse(owner) {
  await asSystem(owner);
  return (await one("insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Sample Horse', 'members') returning id", [owner])).id;
}
/** One saved Coggins, taken `ago` days back. `details` is what the record keeps; `until` is its printed end, in days from today. */
async function coggins(owner, animal, details, ago = 5, until = null) {
  await asSystem(owner);
  return (await one(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, expires_on, details, created_by)
    values ($1, 'travel', 'coggins', current_date - $2::int, current_date + $3::int, $4, $5) returning id`, [animal, ago, until, JSON.stringify(details), owner])).id;
}
async function ready(uid, animal) {
  await as("authenticated", uid);
  const { r } = await one("select horsegpt.lane2_coggins_ready($1) r", [animal]);
  await db.query("reset role");
  return r;
}
const openLinks = async (animal) => (await one(
  "select count(*)::int n from core.graph_edges where to_uuid = $1 and relation_type = 'certifies' and is_active and (valid_to is null or valid_to > now())", [animal])).n;

/** Each list is one paper on its own horse. Every horse in it has to give the same answer. */
async function each(papers, want) {
  const a = await member("Ann"), wrong = [];
  for (const details of papers) {
    const h = await horse(a);
    await coggins(a, h, details);
    if (await ready(a, h) !== want) wrong.push(JSON.stringify(details));
    if ((await openLinks(h) > 0) !== want) wrong.push(`${JSON.stringify(details)} (its link)`);
  }
  same(wrong.join(", "), "", `should ${want ? "" : "not "}be ready`);
}
const said = (...words) => words.map((result) => ({ result }));

await check("a plain negative is ready", () => each(said("Negative", "negative", " NEGATIVE ", "Neg"), true));
await check("no result is not ready", () => each([{}, { from: "coggins_scan" }, ...said(null, "", "  ")], false));
await check("a result nobody knows, or one still waiting, is not ready", () =>
  each(said("Unknown", "Pending"), false));
await check("a positive is not ready", () => each(said("Positive", "positive"), false));

await check("only a paper in date is ready", async () => {
  const a = await member("Ann");
  const at = async (ago, until) => { const h = await horse(a); await coggins(a, h, { result: "Negative" }, ago, until); return ready(a, h); };
  same(await at(300, null), true, "10 months old, no printed end");
  same(await at(400, null), false, "13 months old, no printed end");
  same(await at(30, -1), false, "printed end was yesterday");
  same(await at(30, 1), true, "printed end is tomorrow");
  same(await at(-5, null), false, "taken five days from now");
});

await check("the newest paper decides", async () => {
  const a = await member("Ann");
  const two = async (older, newer) => {
    const h = await horse(a);
    await coggins(a, h, older, 60); await coggins(a, h, newer, 5);
    return ready(a, h);
  };
  const [neg, posit, blank] = [{ result: "Negative" }, { result: "Positive" }, {}];
  same(await two(posit, blank), false, "positive, then no result");
  same(await two(neg, blank), false, "negative, then no result");
  same(await two(neg, posit), false, "negative, then positive");
  same(await two(posit, neg), true, "positive, then negative");
  same(await two(blank, neg), true, "no result, then negative");
});

await check("a paper typed in late does not outrank a newer one, and fixing or deleting a paper changes the answer", async () => {
  const a = await member("Ann"), h = await horse(a);
  const newest = await coggins(a, h, {}, 5);
  await coggins(a, h, { result: "Negative" }, 60);
  same(await ready(a, h), false, "the older negative was typed in last");
  await asSystem(a);
  await db.query(`update horsegpt.care_records set details = '{"result":"Negative"}' where id = $1`, [newest]);
  same(await ready(a, h), true, "after the result is filled in");
  await asSystem(a);
  await db.query(`update horsegpt.care_records set details = '{}' where id = $1`, [newest]);
  same(await ready(a, h), false, "after the result is cleared");
  await asSystem(a);
  await db.query("delete from horsegpt.care_records where id = $1", [newest]);
  same(await ready(a, h), true, "after the newest paper is deleted");
});

await check("links written under the old rule follow the new one when they are gone over again", async () => {
  const a = await member("Ann"), [blank, good] = [await horse(a), await horse(a)];
  const { rule } = await one("select skip_result rule from core.graph_pathways where pathway_key = 'vetvault_certifies'");
  const setRule = (r) => db.query("update core.graph_pathways set skip_result = $1 where pathway_key = 'vetvault_certifies'", [r]);
  await setRule("positive|pending|suspect|inconclusive");
  await coggins(a, blank, {}); await coggins(a, good, { result: "Negative" });
  same([await openLinks(blank), await openLinks(good)].join(), "1,1", "links under the old rule");
  same(await ready(a, blank), false, "ready while the old link is still there");
  await setRule(rule);
  await db.query("select core.sync_links('care_records', to_jsonb(r), false) from horsegpt.care_records r where r.kind = 'coggins'");
  same([await openLinks(blank), await openLinks(good)].join(), "0,1", "links after they are gone over");
  same([await ready(a, blank), await ready(a, good)].join(), "false,true", "ready after they are gone over");
});

// Every one, two and three word result these pieces make: the screens, event check-in and the shared card must judge each as the database does.
const PIECES = ["Negative", "neg", "NEGATIVO", "Non-reactive", "nonreactive", "unreactive", "Positive", "Coggins", "EIA:", "(AGID)", "test", "result", "for", "antibodies", "sample", "7", "( )", "\t", "\n", "\u2003"];
const madeUp = () => {
  const out = new Set(["", ...PIECES]);
  for (const a of PIECES) for (const b of PIECES) { out.add(`${a} ${b}`); for (const c of PIECES) out.add(`${a} ${b} ${c}`); }
  return [...out];
};
await check("the screens and event check-in read a result as the database does", async () => {
  same(COGGINS_PLAIN_PATTERN, (await one("select horsegpt.coggins_plain_pattern() p")).p, "the list on the screens");
  const { rows } = await db.query("select w, horsegpt.coggins_plain_negative(w) plain from unnest($1::text[]) w", [madeUp()]);
  const day = "2026-01-01", odd = [];
  for (const { w, plain } of rows) {
    if ((cogginsAnswer(w) === "negative") !== plain) odd.push(`screens: ${JSON.stringify(w)}`);
    if (gateCoggins({ testedOn: day, expiresOn: day, result: w }, day).good && !plain) odd.push(`check-in: ${JSON.stringify(w)}`);
  }
  same(odd.slice(0, 5).join(", "), "", `${odd.length} of ${rows.length} read differently`);
  if (rows.filter((r) => r.plain).length < PIECES.length) throw new Error("too few plain wordings to prove anything");
});

await check("a shared horse card shows a Coggins only when it is a plain negative", async () => {
  const a = await member("Ann"), h = await horse(a);
  const id = await coggins(a, h, {}), wrong = [];
  const words = madeUp().filter((w) => w.split(" ").length < 3);
  await db.query("reset role");
  for (const w of words) {
    await db.query("update horsegpt.care_records set details = $2 where id = $1", [id, JSON.stringify({ result: w })]);
    const { shown, plain } = await one("select jsonb_array_length(horsegpt.horse_card_papers($1)) > 0 shown, horsegpt.coggins_plain_negative($2) plain", [h, w]);
    if (shown !== plain) wrong.push(JSON.stringify(w));
  }
  same(wrong.slice(0, 5).join(", "), "", `${wrong.length} of ${words.length} shown wrongly`);
});

await check("another member, and someone signed out, learn nothing", async () => {
  const [a, b] = [await member("Ann"), await member("Ben")], h = await horse(a);
  await coggins(a, h, { result: "Negative" });
  same(await ready(a, h), true, "the owner");
  same(await ready(b, h), false, "another member");
  for (const [role, uid] of [["authenticated", b], ["anon", null]]) {
    for (const call of ["horsegpt.coggins_standing($1::uuid)", "horsegpt.coggins_plain_negative($1::text)"]) {
      await as(role, uid);
      await db.query("savepoint s");
      const code = await db.query(`select ${call}`, [h]).then(() => "answered", (e) => e.code);
      await db.query("rollback to savepoint s");
      same(code, "42501", `${role} calling ${call}`);
    }
  }
});

await db.end();
console.log(`${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
