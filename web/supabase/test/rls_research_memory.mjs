// Research memory: row-level security and function tests, run AS the signed-in role ("authenticated" with a JWT
// subject), as anon, and as service_role for the server-only functions. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_research_memory.mjs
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
async function cacheRow() {
  await asService();
  return (await one(`select horsegpt.cache_put($1, 'quick', 'en', '', 'Answer', '[]'::jsonb) id`, ["q " + randomUUID()])).id;
}
async function cacheLive(id) {
  await asOwner();
  return (await one(`select expires_at > now() live from horsegpt.answer_cache where id = $1`, [id])).live;
}

const TABLES = ["refresh_rules", "web_sources", "web_searches", "known_facts", "known_fact_sources", "fact_change_log",
  "fact_disputes", "answer_cache_deps", "research_log"];
const SVC = [
  "horsegpt.svc_search_seen('x')",
  "horsegpt.svc_search_record('x','brave','{}')",
  "horsegpt.svc_source_upsert('https://x.test/a')",
  "horsegpt.svc_fact_record('horse','R1','sire','X',null,null,null,null,null,2::smallint,null,'admin',null)",
  "horsegpt.svc_cache_link(gen_random_uuid(),'{}','{}')",
  "horsegpt.svc_due_refresh(10)",
  "horsegpt.svc_research_log('fetch')",
];

// ---------------------------------------------------------------------------
await check("anon: no table, no function", async () => {
  await as("anon", null);
  for (const t of TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const f of [...SVC, "horsegpt.research_lookup('horse','R1')", "horsegpt.fact_dispute(gen_random_uuid(),'wrong')",
    "horsegpt.admin_research_savings()", "horsegpt.admin_fact_set_status(gen_random_uuid(),'retired','x')"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});

await check("every new table has RLS enabled and forced", async () => {
  await asOwner();
  const r = await rows(`select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c
    where c.relnamespace = 'horsegpt'::regnamespace and c.relname = any($1)`, [TABLES]);
  expect(r.length === TABLES.length, "missing tables");
  for (const x of r) expect(x.relrowsecurity && x.relforcerowsecurity, `${x.relname} not forced`);
});

await check("refresh rules seeded; members read, cannot edit; admins edit", async () => {
  const a = await member(); const ad = await admin();
  await as("authenticated", a);
  const r = await one(`select ttl from horsegpt.refresh_rules where refresh_class = 'live_event'`);
  expect(r.ttl.minutes === 10, "live_event 10 minutes");
  expect((await one(`select ttl from horsegpt.refresh_rules where refresh_class = 'final_result'`)).ttl === null, "final never");
  expect((await one(`select ttl from horsegpt.refresh_rules where refresh_class = 'pedigree'`)).ttl === null, "pedigree never");
  expect(await n(`select count(*) n from horsegpt.refresh_rules`) === 10, "10 classes");
  await db.query(`update horsegpt.refresh_rules set ttl = '1 minute' where refresh_class = 'news'`);
  await as("authenticated", ad);
  expect((await one(`select ttl from horsegpt.refresh_rules where refresh_class = 'news'`)).ttl.days === 1, "member update ignored");
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.refresh_rules (refresh_class, ttl) values ('zzz', '1 day')`, [], /row-level security/);
  await mustFail(`delete from horsegpt.refresh_rules where refresh_class = 'news'`, [], /permission denied/);
  await as("authenticated", ad);
  await db.query(`update horsegpt.refresh_rules set ttl = '2 days' where refresh_class = 'news'`);
  await db.query(`insert into horsegpt.refresh_rules (refresh_class, ttl, note) values ('sale_catalog', '3 days', 'x')`);
  expect((await one(`select ttl from horsegpt.refresh_rules where refresh_class = 'news'`)).ttl.days === 2, "admin update");
});

await check("members cannot call server functions or write tables directly", async () => {
  const a = await member(); const ad = await admin();
  for (const who of [a, ad]) {
    await as("authenticated", who);
    for (const f of SVC) await mustFail(`select * from ${f}`, [], /permission denied/);
    await mustFail(`insert into horsegpt.web_sources (url_canonical, domain) values ('https://x.test', 'x.test')`, [], /permission denied/);
    await mustFail(`insert into horsegpt.known_facts (subject_kind, subject_ref, field, value, trust_level, created_via)
      values ('horse','R','sire','X',5,'admin')`, [], /permission denied/);
    await mustFail(`update horsegpt.known_facts set status = 'official'`, [], /permission denied/);
    await mustFail(`delete from horsegpt.known_facts`, [], /permission denied/);
    await mustFail(`insert into horsegpt.fact_disputes (fact_id, reason, fact_status_before) values (gen_random_uuid(), 'xxx', 'official')`, [], /permission denied/);
    await mustFail(`insert into horsegpt.research_log (kind) values ('db_hit')`, [], /permission denied/);
    await mustFail(`select horsegpt.known_facts_log()`, [], /permission denied/);
  }
});

await check("service: page record canonicalizes the address; members read pages", async () => {
  const s = await source("HTTPS://WWW.Example.TEST/Results/?utm_source=x&b=2&a=1#top", sha("b"));
  await asService();
  const r = await one(`select url_canonical, domain, next_check_at > now() due_later from horsegpt.web_sources where id = $1`, [s]);
  expect(r.url_canonical === "https://www.example.test/Results?a=1&b=2", `canonical ${r.url_canonical}`);
  expect(r.domain === "example.test", "domain without www");
  expect(r.due_later, "next check scheduled");
  const again = await one(`select * from horsegpt.svc_source_upsert('https://www.example.test/Results?b=2&a=1&fbclid=z')`);
  expect(again.source_id === s && again.changed === false, "same page, nothing changed");
  const a = await member();
  await as("authenticated", a);
  expect(await n(`select count(*) n from horsegpt.web_sources where id = $1`, [s]) === 1, "member reads page");
  await mustFail(`update horsegpt.web_sources set title = 'x'`, [], /permission denied/);
});

await check("service: unchanged content only moves check times; changed content reports changed; snippet capped", async () => {
  const s = await source("https://nbha.test/rules", sha("c"), "rulebook");
  await asOwner();
  await db.query(`update horsegpt.web_sources set last_checked_at = now() - interval '40 days', next_check_at = now() - interval '1 day', title = 'Old' where id = $1`, [s]);
  await asService();
  const u = await one(`select * from horsegpt.svc_source_upsert('https://nbha.test/rules', 'New title', null, $1)`, [sha("c")]);
  expect(u.changed === false, "same hash = unchanged");
  let r = await one(`select title, last_checked_at = now() checked, next_check_at > now() + interval '29 days' nxt from horsegpt.web_sources where id = $1`, [s]);
  expect(r.title === "Old" && r.checked && r.nxt, "only check times moved");
  const c = await one(`select * from horsegpt.svc_source_upsert('https://nbha.test/rules', 'New title', null, $1)`, [sha("d")]);
  expect(c.changed === true, "new hash = changed");
  r = await one(`select title, content_sha256 from horsegpt.web_sources where id = $1`, [s]);
  expect(r.title === "New title" && r.content_sha256 === sha("d"), "updated");
  await mustFail(`select * from horsegpt.svc_source_upsert('ftp://x.test/a')`, [], /HG_BAD_URL/);
  const big = await one(`select * from horsegpt.svc_source_upsert('https://x.test/big', null, null, null, null, null, null, null, repeat('z', 5000))`);
  expect((await one(`select char_length(snippet) l from horsegpt.web_sources where id = $1`, [big.source_id])).l === 2000, "snippet capped");
});

await check("service: pages due for re-check; never-re-check classes never due", async () => {
  const s1 = await source("https://live.test/a", sha("1"), "live_event");
  const s2 = await source("https://registry.test/horse/1", sha("2"), "pedigree");
  await asOwner();
  await db.query(`update horsegpt.web_sources set next_check_at = now() - interval '1 minute' where id = $1`, [s1]);
  expect((await one(`select next_check_at from horsegpt.web_sources where id = $1`, [s2])).next_check_at === null, "pedigree never");
  await asService();
  const due = (await rows(`select source_id from horsegpt.svc_due_refresh(1000)`)).map((x) => x.source_id);
  expect(due.includes(s1) && !due.includes(s2), "due list");
});

await check("service: search reuse window; outside window nothing; logged", async () => {
  const s1 = await source("https://a.test/1"); const s2 = await source("https://b.test/2");
  await asService();
  expect((await rows(`select * from horsegpt.svc_search_seen('Who sired Sample Rusty Drifter?', 'brave')`)).length === 0, "nothing yet");
  await db.query(`select horsegpt.svc_search_record('Who sired Sample Rusty Drifter?', 'brave', $1, 2, '1 day', 0.004)`, [[s1, s2]]);
  const hit = (await rows(`select source_id from horsegpt.svc_search_seen('  who SIRED sample rusty drifter ', 'brave')`)).map((x) => x.source_id);
  expect(hit.length === 2 && hit[0] === s1 && hit[1] === s2, "same normalized search reused");
  expect((await rows(`select * from horsegpt.svc_search_seen('who sired sample rusty drifter', 'google')`)).length === 0, "other provider");
  await asOwner();
  await db.query(`update horsegpt.web_searches set reuse_until = now() - interval '1 second'`);
  await asService();
  expect((await rows(`select * from horsegpt.svc_search_seen('who sired sample rusty drifter', 'brave')`)).length === 0, "window over");
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.research_log where kind = 'source_reuse'`) >= 1, "reuse logged");
  expect(await n(`select count(*) n from horsegpt.research_log where kind = 'web_search' and cost_usd = 0.004`) === 1, "search logged");
  const a = await member(); const ad = await admin();
  await as("authenticated", a);
  expect(await n(`select count(*) n from horsegpt.web_searches`) === 0, "member cannot read searches");
  expect(await n(`select count(*) n from horsegpt.research_log`) === 0, "member cannot read log");
  await as("authenticated", ad);
  expect(await n(`select count(*) n from horsegpt.web_searches`) >= 1, "admin reads searches");
});

await check("service: new fact, confirm from another site lifts trust to 3, same site again just confirms", async () => {
  const s1 = await source("https://aqha.test/h/1"); const s2 = await source("https://news.test/story");
  const s3 = await source("https://aqha.test/h/1/other");
  const f1 = await fact("horse", "AQHA-5551", "sire", "Sample Rusty Drifter", s1, 2, "pedigree");
  expect(f1.outcome === "new", "new");
  await asOwner();
  let r = await one(`select status, trust_level, refresh_after, sources_count from horsegpt.known_facts where id = $1`, [f1.fact_id]);
  expect(r.status === "official" && r.trust_level === 2 && r.refresh_after === null && r.sources_count === 1, "first row");
  const f3 = await fact("horse", "AQHA-5551", "sire", "sample  rusty  drifter ", s3, 2);
  expect(f3.outcome === "confirmed" && f3.fact_id === f1.fact_id, "same site other page confirms");
  await asOwner();
  r = await one(`select trust_level, sources_count from horsegpt.known_facts where id = $1`, [f1.fact_id]);
  expect(r.trust_level === 2 && r.sources_count === 2, "same domain does not lift trust");
  const f2 = await fact("horse", "AQHA-5551", "sire", "SAMPLE RUSTY DRIFTER", s2, 2);
  expect(f2.outcome === "confirmed", "confirmed");
  await asOwner();
  r = await one(`select trust_level, sources_count from horsegpt.known_facts where id = $1`, [f1.fact_id]);
  expect(r.trust_level === 3 && r.sources_count === 3, `two sites lifts trust to 3 (${r.trust_level}/${r.sources_count})`);
  expect(await n(`select count(*) n from horsegpt.known_facts where subject_ref = 'AQHA-5551'`) === 1, "one row");
  await mustFail(`select * from horsegpt.svc_fact_record('horse','X','sire','Y')`, [], /HG_NO_SOURCE/);
});

await check("service: conflict marks both disputed and files a review proposal; trust-gap keeps new one pending", async () => {
  const s1 = await source("https://reg.test/1"); const s2 = await source("https://blog.test/2"); const s3 = await source("https://forum.test/3");
  const best = await fact("horse", "AQHA-77", "foal_year", "2015", s1, 2);
  const c = await fact("horse", "AQHA-77", "foal_year", "2016", s2, 2);
  expect(c.outcome === "conflict", "conflict");
  await asOwner();
  const r = await rows(`select id, status, proposal_id from horsegpt.known_facts where subject_ref = 'AQHA-77' order by created_at, value`);
  expect(r.every((x) => x.status === "disputed"), "both disputed");
  const p = await one(`select status, subject_ref, value, source_url, job_id from horsegpt.fact_proposals where id = $1`,
    [r.find((x) => x.id === c.fact_id).proposal_id]);
  expect(p.status === "review" && p.value === "2016" && p.source_url === "https://blog.test/2" && p.job_id === null, "review row");
  // trust gap: registry (5) vs member claim (1) -> pending, nothing else changes
  const reg = await fact("horse", "AQHA-88", "color", "Sorrel", null, 5, null, "producer");
  const low = await fact("horse", "AQHA-88", "color", "Bay", s3, 3);
  expect(low.outcome === "conflict", "conflict outcome");
  await asOwner();
  expect((await one(`select status from horsegpt.known_facts where id = $1`, [low.fact_id])).status === "pending", "new pending");
  expect((await one(`select status from horsegpt.known_facts where id = $1`, [reg.fact_id])).status === "official", "best untouched");
  expect(await n(`select count(*) n from horsegpt.fact_proposals where subject_ref = 'AQHA-88'`) === 0, "no review");
  // the existing admin review path decides the conflict
  const ad = await admin();
  await as("authenticated", ad);
  await db.query(`select horsegpt.fact_review($1, 'rejected')`, [r.find((x) => x.id === c.fact_id).proposal_id]);
  await asOwner();
  expect((await one(`select status from horsegpt.known_facts where id = $1`, [c.fact_id])).status === "retired", "rejected -> retired");
  expect(best.outcome === "new", "first was new");
});

await check("service: horse facts resolve animal through registry links; lookup by our horse id finds them", async () => {
  const u = await member();
  await as("authenticated", u);
  const horse = (await one(`insert into horsegpt.animals (name) values ('Fame Fling') returning id`)).id;
  await asOwner();
  await db.query(`insert into horsegpt.horse_links (animal_id, registry_horse_id, created_by) values ($1, 'AQHA-999', $2)`, [horse, u]);
  const s = await source("https://aqha.test/999");
  const f = await fact("horse", "AQHA-999", "dam", "Fling Me", s, 2);
  await asOwner();
  expect((await one(`select animal_id from horsegpt.known_facts where id = $1`, [f.fact_id])).animal_id === horse, "animal resolved");
  const m = await member();
  await as("authenticated", m);
  const r = await rows(`select * from horsegpt.research_lookup('horse', $1)`, [horse]);
  expect(r.length === 1 && r[0].value === "Fling Me", "lookup by our horse id");
});

await check("members read facts; research_lookup picks best value, counts others, freshness, logs a db_hit", async () => {
  const s1 = await source("https://a1.test/x"); const s2 = await source("https://a2.test/x"); const s3 = await source("https://a3.test/x");
  await fact("event", "nbha-world-2026", "added_money", "$50,000", s1, 2, "upcoming_event");
  await fact("event", "nbha-world-2026", "added_money", "$50,000", s2, 2, "upcoming_event");   // trust 3, 2 sources
  await fact("event", "nbha-world-2026", "venue", "Perry GA", s3, 4, "reference");
  await asOwner();
  await db.query(`update horsegpt.known_facts set refresh_after = now() - interval '1 hour' where field = 'venue'`);
  const a = await member();
  await as("authenticated", a);
  expect(await n(`select count(*) n from horsegpt.known_facts where subject_ref = 'nbha-world-2026'`) === 2, "member reads facts");
  expect(await n(`select count(*) n from horsegpt.known_fact_sources`) >= 3, "member reads fact sources");
  const r = await rows(`select * from horsegpt.research_lookup('event', 'nbha-world-2026')`);
  const am = r.find((x) => x.field === "added_money"); const v = r.find((x) => x.field === "venue");
  expect(am.value === "$50,000" && am.trust_level === 3 && am.sources_count === 2 && am.fresh === true && am.other_values === 0, "added money");
  expect(am.source_url === "https://a1.test/x", "source url");
  expect(v.fresh === false, "stale venue flagged");
  const only = await rows(`select * from horsegpt.research_lookup('event', 'nbha-world-2026', array['venue'])`);
  expect(only.length === 1, "field filter");
  expect((await rows(`select * from horsegpt.research_lookup('event', 'nothing-here')`)).length === 0, "miss");
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.research_log where kind = 'db_hit' and user_id = $1`, [a]) === 2, "two hits logged, miss not");
  await db.query(`insert into horsegpt.research_log (kind, user_id) select 'db_hit', $1 from generate_series(1, 200)`, [a]);
  await as("authenticated", a);
  await db.query(`select * from horsegpt.research_lookup('event', 'nbha-world-2026')`);
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.research_log where kind = 'db_hit' and user_id = $1`, [a]) === 202, "logging capped at 200 a day");
});

await check("lookup: other values counted; best = highest trust", async () => {
  const s1 = await source("https://x1.test/1"); const s2 = await source("https://x2.test/2");
  await fact("result", "run-123", "time", "15.123", s1, 2);
  await fact("result", "run-123", "time", "15.132", s2, 3);
  const a = await member();
  await as("authenticated", a);
  const r = await one(`select * from horsegpt.research_lookup('result', 'run-123')`);
  expect(r.value === "15.132" && r.other_values === 1 && r.status === "disputed", "best + other count");
});

await check("retired facts hidden from members (admins still see them); lookup skips them", async () => {
  const s = await source("https://r.test/1");
  const f = await fact("rule", "nbha-helmet", "required_for_youth", "yes", s, 4, "rulebook");
  const a = await member(); const ad = await admin();
  await as("authenticated", ad);
  await db.query(`select horsegpt.admin_fact_set_status($1, 'retired', 'old rulebook')`, [f.fact_id]);
  await as("authenticated", a);
  expect(await n(`select count(*) n from horsegpt.known_facts where id = $1`, [f.fact_id]) === 0, "member cannot see retired");
  expect((await rows(`select * from horsegpt.research_lookup('rule', 'nbha-helmet')`)).length === 0, "lookup skips retired");
  await mustFail(`select horsegpt.fact_dispute($1, 'wrong rule')`, [f.fact_id], /HG_NOT_FOUND/);
  await as("authenticated", ad);
  expect(await n(`select count(*) n from horsegpt.known_facts where id = $1`, [f.fact_id]) === 1, "admin sees retired");
  // same value from the same page again does not bring it back
  const again = await fact("rule", "nbha-helmet", "required_for_youth", "yes", s, 4);
  expect(again.outcome === "retired" && again.fact_id === f.fact_id, "stays retired");
});

await check("suppressed names and youth rider pages are hidden from members", async () => {
  const s = await source("https://p.test/1");
  const f1 = await fact("person", "jane-roper", "hometown", "Ogden UT", s, 2);
  const h = await fact("horse", "AQHA-SUP", "sire", "X", s, 2);
  const owner = await member();
  await asOwner();
  const kid = (await one(`insert into horsegpt.profiles (kind, slug, name, is_minor, owner_id) values ('rider', $1, 'J. D.', true, $2) returning id`,
    ["rider-" + randomUUID().replace(/-/g, "").slice(0, 10), owner])).id;
  const f2 = await fact("person", kid, "wins_2026", "12", s, 2);
  await asOwner();
  expect((await one(`select rider_profile_id from horsegpt.known_facts where id = $1`, [f2.fact_id])).rider_profile_id === kid, "rider page linked");
  await db.query(`insert into horsegpt.suppressions (target_kind, value) values ('rider_name', 'Jane-Roper'), ('registry_horse', 'AQHA-SUP')`);
  const a = await member(); const ad = await admin();
  await as("authenticated", a);
  for (const id of [f1.fact_id, f2.fact_id, h.fact_id]) {
    expect(await n(`select count(*) n from horsegpt.known_facts where id = $1`, [id]) === 0, `hidden ${id}`);
  }
  expect((await rows(`select * from horsegpt.research_lookup('person', $1)`, [kid])).length === 0, "youth lookup empty");
  expect((await rows(`select * from horsegpt.research_lookup('person', 'jane-roper')`)).length === 0, "suppressed lookup empty");
  await mustFail(`select horsegpt.fact_dispute($1, 'not true')`, [f1.fact_id], /HG_NOT_FOUND/);
  await as("authenticated", ad);
  expect(await n(`select count(*) n from horsegpt.known_facts where id = any($1)`, [[f1.fact_id, f2.fact_id, h.fact_id]]) === 3, "admin sees all");
});

await check("cache expiry: fact status change and source content change expire dependent answers only", async () => {
  const s1 = await source("https://c1.test/1", sha("e")); const s2 = await source("https://c2.test/2", sha("f"));
  const f = await fact("horse", "AQHA-C", "sire", "Dash", s1, 2);
  const c1 = await cacheRow(); const c2 = await cacheRow(); const c3 = await cacheRow(); const c4 = await cacheRow();
  await asService();
  expect((await one(`select horsegpt.svc_cache_link($1, $2, null) k`, [c1, [f.fact_id]])).k === 1, "linked fact");
  await db.query(`select horsegpt.svc_cache_link($1, null, $2)`, [c2, [s2]]);
  await db.query(`select horsegpt.svc_cache_link($1, null, $2)`, [c4, [s1]]);
  await mustFail(`select horsegpt.svc_cache_link(gen_random_uuid(), null, null)`, [], /HG_NOT_FOUND/);
  expect(await cacheLive(c1) && await cacheLive(c2) && await cacheLive(c3), "all live");
  // a conflict flips the fact to disputed -> c1 expires
  const s3 = await source("https://c3.test/3");
  await fact("horse", "AQHA-C", "sire", "Not Dash", s3, 2);
  expect(!(await cacheLive(c1)), "fact change expired c1");
  expect(await cacheLive(c2) && await cacheLive(c3), "others still live");
  // an unchanged re-check does nothing; a content change expires c2
  await asService();
  await db.query(`select * from horsegpt.svc_source_upsert('https://c2.test/2', null, null, $1)`, [sha("f")]);
  expect(await cacheLive(c2), "unchanged page keeps c2");
  await db.query(`select * from horsegpt.svc_source_upsert('https://c2.test/2', null, null, $1)`, [sha("9")]);
  expect(!(await cacheLive(c2)), "page change expired c2");
  expect(await cacheLive(c3), "c3 untouched");
  // member cannot see the dependency table
  const a = await member();
  await as("authenticated", a);
  expect(await n(`select count(*) n from horsegpt.answer_cache_deps`) === 0, "deps admin only");
  await asService();
  await db.query(`select * from horsegpt.svc_source_upsert('https://c1.test/1', null, null, $1)`, [sha("8")]);
  expect(!(await cacheLive(c4)), "page change expired c4");
  // cache_get no longer serves an expired answer
  await as("authenticated", a);
  const q = (await (async () => { await asOwner(); return one(`select question from horsegpt.answer_cache where id = $1`, [c1]); })()).question;
  await as("authenticated", a);
  expect((await rows(`select * from horsegpt.cache_get($1)`, [q])).length === 0, "cache_get skips expired");
});

await check("disputes: member opens, fact turns disputed, one open per member per fact, sees own only", async () => {
  const s = await source("https://d.test/1");
  const f = await fact("horse", "AQHA-D", "sire", "Sample High Drifter", s, 2);
  const a = await member(); const b = await member();
  await as("authenticated", a);
  const d = (await one(`select horsegpt.fact_dispute($1, 'Wrong sire, see papers', 'https://papers.test/1') id`, [f.fact_id])).id;
  expect((await one(`select status from horsegpt.known_facts where id = $1`, [f.fact_id])).status === "disputed", "disputed");
  await mustFail(`select horsegpt.fact_dispute($1, 'Again wrong')`, [f.fact_id], /HG_ALREADY_OPEN/);
  await mustFail(`select horsegpt.fact_dispute($1, 'x')`, [f.fact_id], /HG_REASON/);
  await mustFail(`select horsegpt.fact_dispute(gen_random_uuid(), 'nope nope')`, [], /HG_NOT_FOUND/);
  expect(await n(`select count(*) n from horsegpt.fact_disputes`) === 1, "sees own");
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.fact_disputes where id = $1`, [d]) === 0, "other member cannot see");
  await db.query(`select horsegpt.fact_dispute($1, 'Also wrong')`, [f.fact_id]);
  await mustFail(`select horsegpt.admin_fact_resolve($1, 'upheld')`, [d], /Only an admin/);
  await mustFail(`select horsegpt.admin_fact_set_status($1, 'final', 'because')`, [f.fact_id], /Only an admin/);
});

await check("disputes: 20 a day limit", async () => {
  const a = await member();
  const ids = [];
  for (let i = 0; i < 21; i++) {
    const s = await source(`https://lim.test/${i}`);
    ids.push((await fact("horse", `AQHA-L${i}`, "sire", "X", s, 2)).fact_id);
  }
  await as("authenticated", a);
  for (let i = 0; i < 20; i++) await db.query(`select horsegpt.fact_dispute($1, 'wrong one')`, [ids[i]]);
  await mustFail(`select horsegpt.fact_dispute($1, 'wrong one')`, [ids[20]], /HG_DISPUTE_LIMIT/);
});

await check("admin resolves disputes: upheld, rejected (status restored), corrected (new fact supersedes)", async () => {
  const s = await source("https://res.test/1");
  const f1 = await fact("horse", "AQHA-R1", "sire", "A", s, 2);
  const f2 = await fact("horse", "AQHA-R2", "sire", "B", s, 4);
  const f3 = await fact("horse", "AQHA-R3", "sire", "C", s, 2);
  const a = await member(); const b = await member(); const ad = await admin();
  await as("authenticated", a);
  const d1 = (await one(`select horsegpt.fact_dispute($1, 'wrong A') id`, [f1.fact_id])).id;
  const d2 = (await one(`select horsegpt.fact_dispute($1, 'wrong B') id`, [f2.fact_id])).id;
  const d3 = (await one(`select horsegpt.fact_dispute($1, 'wrong C') id`, [f3.fact_id])).id;
  await as("authenticated", b);
  const d3b = (await one(`select horsegpt.fact_dispute($1, 'also wrong C') id`, [f3.fact_id])).id;
  await as("authenticated", ad);
  await mustFail(`select horsegpt.admin_fact_resolve($1, 'maybe')`, [d1], /HG_BAD_OUTCOME/);
  expect((await one(`select horsegpt.admin_fact_resolve($1, 'upheld', null, 'papers match') id`, [d1])).id === f1.fact_id, "upheld returns fact");
  expect((await one(`select status from horsegpt.known_facts where id = $1`, [f1.fact_id])).status === "upheld", "upheld");
  await mustFail(`select horsegpt.admin_fact_resolve($1, 'upheld')`, [d1], /HG_NOT_OPEN/);
  await db.query(`select horsegpt.admin_fact_resolve($1, 'rejected', null, 'spam')`, [d2]);
  expect((await one(`select status from horsegpt.known_facts where id = $1`, [f2.fact_id])).status === "official", "restored");
  await mustFail(`select horsegpt.admin_fact_resolve($1, 'corrected')`, [d3], /HG_NEW_VALUE/);
  const nf = (await one(`select horsegpt.admin_fact_resolve($1, 'corrected', 'Sample Ember Blaze', 'registry says so') id`, [d3])).id;
  const r = await one(`select status, value, supersedes_id, created_via, trust_level from horsegpt.known_facts where id = $1`, [nf]);
  expect(r.status === "corrected" && r.value === "Sample Ember Blaze" && r.supersedes_id === f3.fact_id && r.created_via === "admin", "corrected fact");
  expect((await one(`select status from horsegpt.known_facts where id = $1`, [f3.fact_id])).status === "retired", "old retired");
  const ds = await rows(`select status, corrected_fact_id from horsegpt.fact_disputes where id = any($1)`, [[d3, d3b]]);
  expect(ds.every((x) => x.status === "corrected" && x.corrected_fact_id === nf), "all open disputes on the fact closed");
  await as("authenticated", a);
  const lk = await one(`select * from horsegpt.research_lookup('horse', 'AQHA-R3')`);
  expect(lk.value === "Sample Ember Blaze" && lk.other_values === 0, "lookup shows the correction");
  await as("authenticated", ad);
  await mustFail(`select horsegpt.admin_fact_set_status($1, 'bogus', 'because')`, [nf], /HG_BAD_STATUS/);
  await mustFail(`select horsegpt.admin_fact_set_status($1, 'final', '')`, [nf], /HG_REASON/);
  await db.query(`select horsegpt.admin_fact_set_status($1, 'final', 'final per registry')`, [nf]);
});

await check("change log: every insert and status change recorded with reason and actor; append-only; admins only", async () => {
  const s = await source("https://log.test/1");
  const f = await fact("horse", "AQHA-LOG", "sire", "A", s, 2);
  const a = await member(); const ad = await admin();
  await as("authenticated", a);
  await db.query(`select horsegpt.fact_dispute($1, 'not right')`, [f.fact_id]);
  expect(await n(`select count(*) n from horsegpt.fact_change_log`) === 0, "member cannot read log");
  await as("authenticated", ad);
  await db.query(`select horsegpt.admin_fact_set_status($1, 'final', 'checked')`, [f.fact_id]);
  const log = await rows(`select action, old_status, new_status, actor, reason, changed_by from horsegpt.fact_change_log where fact_id = $1 order by id`, [f.fact_id]);
  expect(log.length === 3, `3 log rows (${log.length})`);
  expect(log[0].action === "insert" && log[0].actor === "service" && log[0].reason === "new fact", "insert row");
  expect(log[1].new_status === "disputed" && log[1].actor === "member" && /member dispute/.test(log[1].reason) && log[1].changed_by === a, "dispute row");
  expect(log[2].old_status === "disputed" && log[2].new_status === "final" && log[2].actor === "admin" && log[2].reason === "admin: checked", "admin row");
  await mustFail(`update horsegpt.fact_change_log set reason = 'x'`, [], /permission denied/);
  await asOwner();
  await mustFail(`update horsegpt.fact_change_log set reason = 'x'`, [], /HG_APPEND_ONLY/);
  await mustFail(`delete from horsegpt.fact_change_log`, [], /HG_APPEND_ONLY/);
  await mustFail(`truncate horsegpt.fact_change_log cascade`, [], /HG_APPEND_ONLY/);
  await mustFail(`delete from horsegpt.known_facts where id = $1`, [f.fact_id], /HG_APPEND_ONLY/);
  await asService();
  await mustFail(`delete from horsegpt.known_facts`, [], /permission denied/);
  await mustFail(`update horsegpt.fact_change_log set reason = 'x'`, [], /permission denied/);
});

await check("savings report: admin only; counts per day; saved = reuses x cost per search", async () => {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '0.01'::jsonb where key = 'research_cost_per_search_usd'`);
  await db.query(`insert into horsegpt.research_log (kind, cost_usd) values ('db_hit', 0), ('db_hit', 0), ('source_reuse', 0),
    ('web_search', 0.005), ('fetch', 0.001), ('db_hit', 0)`);
  await db.query(`insert into horsegpt.research_log (kind, cost_usd, created_at) values ('web_search', 0.005, now() - interval '3 days')`);
  const a = await member(); const ad = await admin();
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.admin_research_savings()`, [], /Only an admin/);
  await as("authenticated", ad);
  const r = await rows(`select * from horsegpt.admin_research_savings(current_date - 7, current_date)`);
  const today = r[r.length - 1];
  expect(r.length === 2, `two days (${r.length})`);
  expect(today.db_hits === 3 && today.source_reuses === 1 && today.web_searches === 1 && today.fetches === 1, "counts");
  expect(Number(today.spend_usd) === 0.006 && Number(today.estimated_saved_usd) === 0.04, `money ${today.spend_usd} ${today.estimated_saved_usd}`);
  await mustFail(`select * from horsegpt.admin_research_savings(current_date, current_date - 1)`, [], /HG_RANGE/);
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.system_settings where key = 'research_cost_per_search_usd'`) === 1, "setting exists");
});

await check("service role reads tables but cannot write them directly", async () => {
  await source("https://svc.test/1");
  await asService();
  expect(await n(`select count(*) n from horsegpt.web_sources`) >= 1, "service reads");
  await mustFail(`insert into horsegpt.web_sources (url_canonical, domain) values ('https://y.test', 'y.test')`, [], /permission denied/);
  await mustFail(`update horsegpt.known_facts set status = 'final'`, [], /permission denied/);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
