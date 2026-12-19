// Research memory: row-level security and function tests, run AS the signed-in role ("authenticated" with a JWT
// subject), as anon, and as service_role for the server-only functions. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_research_memory_2.mjs
// Part 2 of 2.
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { asService, expect, one, rows, n, member, admin, sha, source, fact, cacheRow, cacheLive } from "./harness/research_memory-helpers.mjs";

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

await finish();
