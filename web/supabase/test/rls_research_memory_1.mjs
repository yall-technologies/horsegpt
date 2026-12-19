// Research memory: row-level security and function tests, run AS the signed-in role ("authenticated" with a JWT
// subject), as anon, and as service_role for the server-only functions. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_research_memory_1.mjs
// Part 1 of 2.
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { asService, expect, one, rows, n, member, admin, sha, source, fact, TABLES, SVC } from "./harness/research_memory-helpers.mjs";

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

await finish();
