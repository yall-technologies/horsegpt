// Horse wiki browse page: member browse, votes, corrections, admin queue and database facts. Run AS the signed-in
// role ("authenticated" with a JWT subject), as anon, and as service_role. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_wiki.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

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
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function asService() {
  await as("service_role", null);
}
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function rows(sql, params = []) {
  return (await db.query(sql, params)).rows;
}
async function n(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
const sha = (c) => c.repeat(64).slice(0, 64);
// service: record a page, return its id
async function source(u, hash = sha("a"), cls = "other") {
  await asService();
  return (await one(`select source_id from horsegpt.svc_source_upsert($1, 'Title', 'Pub', $2, null, null, 200::smallint, $3, 'short extract', null)`,
    [u, hash, cls])).source_id;
}
async function fact(kind, ref, field, value, src, trust = 2, cls = null, via = "research") {
  await asService();
  return one(`select fact_id, outcome from horsegpt.svc_fact_record($1, $2, $3, $4, null, null, $5, 'quote', 0.9, $6::smallint, $7, $8, null)`,
    [kind, ref, field, value, src, trust, cls, via]);
}

const MEMBER_FNS = ["horsegpt.wiki_subjects()", "horsegpt.wiki_stats()", "horsegpt.wiki_subject('horse','X')",
  "horsegpt.wiki_vote(gen_random_uuid(), 1::smallint)", "horsegpt.wiki_challenge(gen_random_uuid(), 'wrong')",
  "horsegpt.admin_wiki_queue()"];
const DB_FACT = (ref, field, value, url = null, trust = 4, path = null) => [
  `select * from horsegpt.svc_fact_record_db($1, $2, $3, $4, null, null, $5, 'from results', $6::smallint, 'final_result', $7, 'Results page')`,
  ["horse", ref, field, value, url, trust, path]];

// ---------------------------------------------------------------------------
await check("anon: no wiki function, no votes table", async () => {
  await as("anon", null);
  for (const f of [...MEMBER_FNS, "horsegpt.svc_fact_record_db('horse','X','sire','Y')"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
  await mustFail(`select 1 from horsegpt.fact_votes`, [], /permission denied/);
});

await check("members cannot call the server-only database-fact door; votes table RLS forced", async () => {
  const a = await member();
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.svc_fact_record_db('horse','X','sire','Y')`, [], /permission denied/);
  await mustFail(`insert into horsegpt.fact_votes (fact_id, voter, vote) values (gen_random_uuid(), $1, 1)`, [a], /permission denied/);
  await asOwner();
  const r = await one(`select relrowsecurity r, relforcerowsecurity f from pg_class where oid = 'horsegpt.fact_votes'::regclass`);
  expect(r.r && r.f, "fact_votes RLS forced");
});

await check("browse: subjects by kind and search; result facts count as events; retired hidden", async () => {
  const s = await source("https://news.test/derby");
  await fact("horse", "Wiki Test Horse", "sire", "Sample Iron Blaze", s);
  await fact("event", "2099 Wiki Test Derby", "winner", "Wiki Test Horse", s);
  await fact("result", "2099 Wiki Test Derby barrels", "place_1", "Wiki Test Horse", s);
  const gone = await fact("person", "Wiki Test Rider", "hometown", "Nowhere", s);
  await asOwner();
  await db.query(`update horsegpt.known_facts set status = 'retired' where id = $1`, [gone.fact_id]);
  // The /wiki list reads wiki_subject_index (refreshed every 10 min by pg_cron); refresh it now like the cron does.
  await db.query(`select horsegpt.wiki_index_refresh()`);
  const a = await member();
  await as("authenticated", a);
  const horses = await rows(`select * from horsegpt.wiki_subjects('horse', 'wiki test')`);
  expect(horses.length === 1 && horses[0].subject_ref === "Wiki Test Horse" && horses[0].facts === 1, "one horse");
  const events = await rows(`select * from horsegpt.wiki_subjects('event', 'wiki test')`);
  expect(events.length === 2 && events.every((e) => e.subject_kind === "event"), "event + result listed as events");
  expect((await rows(`select * from horsegpt.wiki_subjects('person', 'wiki test')`)).length === 0, "retired person hidden");
  const all = await rows(`select * from horsegpt.wiki_subjects(null, 'wiki test horse')`);
  expect(all.length >= 2, "search finds subject and value matches");
  await mustFail(`select * from horsegpt.wiki_subjects('farm')`, [], /HG_BAD_KIND/);
  const st = await one(`select * from horsegpt.wiki_stats()`);
  expect(Number(st.facts) >= 3, "stats count");
});

await check("subject page: best value, other values, sources, history; no member ids", async () => {
  const s1 = await source("https://a.test/1"); const s2 = await source("https://b.test/2");
  await fact("horse", "Wiki Two", "sire", "Sire A", s1, 3);
  await fact("horse", "Wiki Two", "sire", "Sire B", s2, 2);
  const a = await member();
  await as("authenticated", a);
  const page = (await one(`select horsegpt.wiki_subject('horse', 'wiki two') j`)).j;
  expect(page.length === 2, "two values");
  const best = page.find((f) => f.best);
  expect(best.value === "Sire A" && best.source.url.includes("a.test"), "trust 3 value stands, with its page");
  expect(page.every((f) => Array.isArray(f.history) && f.history.length >= 1), "history");
  const txt = JSON.stringify(page);
  expect(!txt.includes(a) && !/opened_by|changed_by|voter/.test(txt), "no member ids in the page");
});

await check("votes are counted and never change the fact", async () => {
  const s = await source("https://c.test/3");
  const f = await fact("horse", "Wiki Vote", "foaled", "2015", s, 3);
  const ids = [await member(), await member(), await member()];
  for (const id of ids) { await as("authenticated", id); await db.query(`select horsegpt.wiki_vote($1, -1::smallint)`, [f.fact_id]); }
  await as("authenticated", ids[0]);
  await db.query(`select horsegpt.wiki_vote($1, 1::smallint)`, [f.fact_id]);
  const page = (await one(`select horsegpt.wiki_subject('horse', 'Wiki Vote') j`)).j;
  expect(page[0].up === 1 && page[0].down === 2 && page[0].my_vote === 1, "counts + my vote");
  expect(page[0].value === "2015" && page[0].status === "official", "100 'looks wrong' votes would still not change it");
  await db.query(`select horsegpt.wiki_vote($1, 0::smallint)`, [f.fact_id]);
  expect(await n(`select count(*) n from horsegpt.fact_votes`) === 0, "vote taken back (own rows only visible)");
  await mustFail(`select horsegpt.wiki_vote($1, 2::smallint)`, [f.fact_id], /HG_BAD_VOTE/);
});

await check("correction: queued for admins, value unchanged; one open per member; checks", async () => {
  const s = await source("https://d.test/4");
  const f = await fact("horse", "Wiki Fix", "sire", "Wrong Sire", s, 2);
  const a = await member();
  await as("authenticated", a);
  await mustFail(`select horsegpt.wiki_challenge($1, 'no')`, [f.fact_id], /HG_REASON/);
  await mustFail(`select horsegpt.wiki_challenge($1, 'same thing', 'wrong sire')`, [f.fact_id], /HG_SAME_VALUE/);
  await mustFail(`select horsegpt.wiki_challenge($1, 'reason', 'Right', 'javascript:x')`, [f.fact_id], /HG_BAD_URL/);
  await db.query(`select horsegpt.wiki_challenge($1, 'Registry says otherwise', 'Right Sire', 'https://registry.test/x')`, [f.fact_id]);
  await mustFail(`select horsegpt.wiki_challenge($1, 'again please')`, [f.fact_id], /HG_ALREADY_OPEN/);
  const page = (await one(`select horsegpt.wiki_subject('horse', 'Wiki Fix') j`)).j;
  expect(page[0].value === "Wrong Sire" && page[0].status === "disputed", "value stays, shown disputed");
  expect(page[0].suggestions[0].value === "Right Sire" && page[0].suggestions[0].mine === true, "suggestion shown");
  await mustFail(`select * from horsegpt.admin_wiki_queue()`, [], /Only an admin/);
});

await check("a member's word alone does not mark a higher-level source disputed; proof link does", async () => {
  await asService();
  const hi = await one(...DB_FACT("Wiki High", "sire", "Big Sire", "https://www.aqha.com/x", 4, "/results/find?q=Wiki%20High"));
  const a = await member(); const b = await member();
  await as("authenticated", a);
  await db.query(`select horsegpt.wiki_challenge($1, 'I think it is wrong', 'Other Sire')`, [hi.fact_id]);
  let st = (await one(`select horsegpt.wiki_subject('horse', 'Wiki High') j`)).j[0];
  expect(st.status === "official" && st.value === "Big Sire", "trust 4 stays official without proof");
  await as("authenticated", b);
  await db.query(`select horsegpt.wiki_challenge($1, 'Here is the papers', 'Other Sire', 'https://proof.test/papers')`, [hi.fact_id]);
  st = (await one(`select horsegpt.wiki_subject('horse', 'Wiki High') j`)).j[0];
  expect(st.status === "disputed" && st.value === "Big Sire", "with proof: disputed, value still stands");
});

await check("admin: queue, use suggested value (old retired + linked, never deleted), history kept", async () => {
  const s = await source("https://e.test/5");
  const f = await fact("horse", "Wiki Admin", "dam", "Bad Dam", s, 2);
  const a = await member(); const ad = await admin();
  await as("authenticated", a);
  await db.query(`select horsegpt.wiki_challenge($1, 'Papers show another dam', 'Good Dam', 'https://p.test/1')`, [f.fact_id]);
  await as("authenticated", ad);
  const q = await rows(`select * from horsegpt.admin_wiki_queue() where fact_id = $1`, [f.fact_id]);
  expect(q.length === 1 && q[0].proposed_value === "Good Dam", "queued");
  const newId = (await one(`select horsegpt.admin_fact_resolve($1, 'corrected', $2, 'papers checked') id`,
    [q[0].dispute_id, q[0].proposed_value])).id;
  await as("authenticated", a);
  const page = (await one(`select horsegpt.wiki_subject('horse', 'Wiki Admin') j`)).j;
  expect(page.length === 1 && page[0].value === "Good Dam" && page[0].status === "corrected" && page[0].id === newId, "new value stands");
  expect(page[0].replaces.value === "Bad Dam" && page[0].replaces.status === "retired", "old kept, retired");
  expect(page[0].history.some((h) => h.old_value === null && h.new_value === "Bad Dam") || page[0].history.length >= 2, "history spans both");
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.known_facts where id = $1`, [f.fact_id]) === 1, "never deleted");
  await mustFail(`delete from horsegpt.known_facts where id = $1`, [f.fact_id], /HG_APPEND_ONLY/);
});

await check("database facts: producer + trust 3-4 + page link + our page; repeat confirms; bad trust refused", async () => {
  await asService();
  const r1 = await one(...DB_FACT("Wiki Db Horse", "sale_price_2024", "$42,000", "https://sales.test/2024", 3, "/sales?q=Wiki%20Db%20Horse"));
  expect(r1.outcome === "new", "new");
  const r2 = await one(...DB_FACT("Wiki Db Horse", "sale_price_2024", "$42,000", "https://sales.test/2024", 3));
  expect(r2.outcome === "confirmed" && r2.fact_id === r1.fact_id, "confirmed, same fact");
  const nofetch = await n(`select count(*) n from horsegpt.research_log where kind = 'fetch'`);
  await one(...DB_FACT("Wiki Db Horse", "sale_price_2024", "$42,000", "https://sales.test/2024", 3));
  expect(await n(`select count(*) n from horsegpt.research_log where kind = 'fetch'`) === nofetch, "known page not re-fetched");
  await mustFail(DB_FACT("Wiki Db Horse", "x", "y", null, 5)[0], DB_FACT("Wiki Db Horse", "x", "y", null, 5)[1], /HG_BAD_TRUST/);
  const row = await one(`select created_via, trust_level, app_path, source_id from horsegpt.known_facts where id = $1`, [r1.fact_id]);
  expect(row.created_via === "producer" && row.trust_level === 3 && row.app_path === "/sales?q=Wiki%20Db%20Horse" && row.source_id, "saved right");
  const noUrl = await one(...DB_FACT("Wiki Db Two", "offspring_in_results", "12", null, 3, "/results/find?q=Wiki"));
  expect(noUrl.outcome === "new", "a fact with only our own page is fine");
  await mustFail(DB_FACT("Wiki Db Three", "x", "y", null, 3, "javascript:alert(1)")[0], DB_FACT("Wiki Db Three", "x", "y", null, 3, "javascript:alert(1)")[1], /check constraint/);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
