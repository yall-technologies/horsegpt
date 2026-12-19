// Chat, AI helpers, support and help: row-level security and function tests, run AS the signed-in role
// ("authenticated" with a JWT subject), as anon, and (where noted) as service_role. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_chat_support_2.mjs
// Part 2 of 3.
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { expect, one, member, admin, memberNo, chatWithAnswer } from "./harness/chat_support-helpers.mjs";

await check("AI usage: members log calls (cost capped per job), cannot read the log; admins see totals", async () => {
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", boss);
  await db.query(`update horsegpt.ai_jobs set max_cost_usd = 0.05 where job = 'quick'`);
  await as("authenticated", a);
  await db.query(`select horsegpt.ai_usage_log('quick','ollama','m1',1000,500,9.99,'ok',1200)`);
  await db.query(`select horsegpt.ai_usage_log('quick','gemini','m2',10,5,0.001,'backup')`);
  expect((await db.query(`select * from horsegpt.ai_usage`)).rowCount === 0, "member reads usage");
  await mustFail(`insert into horsegpt.ai_usage (cost_usd) values (1)`, [], /permission denied/);
  await mustFail(`select * from horsegpt.admin_ai_usage()`, [], /Only an admin/);
  await as("authenticated", b);
  await mustFail(`select horsegpt.ai_usage_log('quick','ollama','m',1,1,0,'weird')`, [], /check constraint/);
  await as("authenticated", boss);
  const rows = (await db.query(`select * from horsegpt.ai_usage order by id`)).rows;
  expect(rows.length === 2 && Number(rows[0].cost_usd) === 0.05 && rows[0].user_id === a, "cap or owner wrong");
  const sum = (await db.query(`select sum(calls)::int c, sum(cost_usd) s from horsegpt.admin_ai_usage()`)).rows[0];
  expect(sum.c === 2 && Number(sum.s) === 0.051, "admin totals wrong " + JSON.stringify(sum));
});
await check("AI usage: 120 calls a minute per member", async () => {
  const a = await member();
  await as("authenticated", a);
  await db.query(`select horsegpt.ai_usage_log('quick','ollama','m',1,1,0) from generate_series(1,120)`);
  await mustFail(`select horsegpt.ai_usage_log('quick','ollama','m',1,1,0)`, [], /HG_RATE_LIMIT/);
});
await check("feature switches: members read public ones, admins change them", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const sw = (await db.query(`select key, enabled, value from horsegpt.feature_switches`)).rows;
  expect(sw.find((r) => r.key === "image_making").enabled === false, "image making should be off");
  expect(sw.find((r) => r.key === "empty_chat_examples").value.length === 3, "example chips missing");
  const u = await db.query(`update horsegpt.feature_switches set enabled = true where key = 'image_making'`);
  expect(u.rowCount === 0, "member flipped a switch");
  await as("authenticated", boss);
  expect((await db.query(`update horsegpt.feature_switches set enabled = false where key = 'memory'`)).rowCount === 1, "admin could not flip");
});
// ---------------------------------------------------------------------------
// Answer cache
// ---------------------------------------------------------------------------
await check("answer cache: only server key or admin writes; members read through cache_get", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  await mustFail(`select horsegpt.cache_put('q','quick','en','','planted','[]')`, [], /permission denied|Only the server/);
  await as("service_role", null);
  await db.query(`select horsegpt.cache_put('Who won the 2025 NFR barrels?','quick','en','v1','Somebody [1]','[{"n":1}]')`);
  await as("authenticated", boss);
  await db.query(`select horsegpt.cache_put('Admin question here','quick','en','','A','[]')`);
  await as("authenticated", a);
  const hit = await db.query(`select * from horsegpt.cache_get('who won the 2025 NFR barrels', 'quick', 'en', 'v1')`);
  expect(hit.rowCount === 1 && hit.rows[0].answer === "Somebody [1]", "cache miss on same question");
  const stale = await db.query(`select * from horsegpt.cache_get('who won the 2025 NFR barrels', 'quick', 'en', 'v2')`);
  expect(stale.rowCount === 0, "data change should miss the cache");
  expect((await db.query(`select * from horsegpt.answer_cache`)).rowCount === 0, "member reads cache table");
  await as("authenticated", boss);
  expect((await one(`select hits from horsegpt.answer_cache where data_version = 'v1'`)).hits === 1, "hits not counted");
});
// ---------------------------------------------------------------------------
// Projects and sharing
// ---------------------------------------------------------------------------
await check("projects: owner makes, lists, archives, deletes; strangers see nothing", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const p = (await one(`select horsegpt.project_create('Pepper futurity 2027', 'Keep answers short') id`)).id;
  const c = (await one(`select horsegpt.chat_new('Entry plan', $1) id`, [p])).id;
  let pl = (await db.query(`select * from horsegpt.project_list()`)).rows;
  expect(pl.length === 1 && pl[0].role === "owner" && pl[0].chat_count === 1 && pl[0].instructions === "Keep answers short", "list wrong");
  expect((await db.query(`select id from horsegpt.chat_list(false, $1)`, [p])).rows[0].id === c, "project chat list wrong");
  await db.query(`select horsegpt.project_update($1, null, null, true)`, [p]);
  expect((await one(`select archived from horsegpt.project_list()`)).archived, "archive failed");
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.project_list()`)).rowCount === 0, "B sees A's project");
  expect((await db.query(`select * from horsegpt.chat_list(false, $1)`, [p])).rowCount === 0, "B lists A's project chats");
  await mustFail(`select horsegpt.project_update($1, 'Hacked')`, [p], /Project not found/);
  await mustFail(`select horsegpt.project_delete($1)`, [p], /Project not found/);
  await mustFail(`select horsegpt.chat_new('x', $1)`, [p], /Project not found/);
  await mustFail(`select horsegpt.chat_move($1, null)`, [c], /Chat not found/);
  await as("authenticated", a);
  await db.query(`select horsegpt.project_delete($1)`, [p]);
  expect((await db.query(`select project_id from horsegpt.chat_list()`)).rows[0].project_id === null, "chat lost on project delete");
});
await check("shared projects: viewer reads, editor adds, removed member's chats leave; blocks refused", async () => {
  const a = await member();
  const viewer = await member();
  const editor = await member();
  const blocker = await member();
  const vNo = await memberNo(viewer);
  const eNo = await memberNo(editor);
  const bNo = await memberNo(blocker);
  const { c } = await chatWithAnswer(a);
  const p = (await one(`select horsegpt.project_create('Team') id`)).id;
  await db.query(`select horsegpt.chat_move($1, $2)`, [c, p]);
  await db.query(`select horsegpt.project_share($1, $2, 'viewer')`, [p, vNo]);
  await db.query(`select horsegpt.project_share($1, $2, 'editor')`, [p, eNo]);
  await mustFail(`select horsegpt.project_share($1, $2, 'boss')`, [p, vNo], /HG_BAD_ROLE/);
  await mustFail(`select horsegpt.project_share($1, $2, 'viewer')`, [p, await memberNo(a)], /HG_SELF/);
  await as("authenticated", blocker);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [a]);
  await as("authenticated", a);
  await mustFail(`select horsegpt.project_share($1, $2, 'viewer')`, [p, bNo], /HG_BLOCKED/);
  const mem = (await db.query(`select role from horsegpt.project_members($1) order by role`, [p])).rows.map((r) => r.role).join(",");
  expect(mem === "editor,owner,viewer", "members wrong: " + mem);
  await as("authenticated", viewer);
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 2, "viewer cannot read");
  await mustFail(`select horsegpt.chat_add_message($1,'user','hi')`, [c], /HG_VIEW_ONLY/);
  await mustFail(`select horsegpt.chat_new('v', $1)`, [p], /Project not found/);
  await mustFail(`select horsegpt.project_share($1, $2, 'editor')`, [p, vNo], /Project not found/);
  await as("authenticated", editor);
  await db.query(`select horsegpt.chat_add_message($1,'user','Editor note')`, [c]);
  const ec = (await one(`select horsegpt.chat_new('Editor chat', $1) id`, [p])).id;
  await db.query(`select horsegpt.chat_add_message($1,'user','editor question')`, [ec]);
  const msgs = (await db.query(`select role, author_name from horsegpt.chat_messages($1)`, [c])).rows;
  expect(msgs.length === 3 && msgs[2].author_name === "Test R.", "author name missing");
  await db.query(`select horsegpt.chat_delete($1)`, [c]); // not the owner: deletes nothing
  await mustFail(`select horsegpt.chat_update($1, 'Mine now')`, [c], /Chat not found/);
  await mustFail(`select * from horsegpt.share_create($1)`, [c], /Chat not found/);
  await as("authenticated", a);
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 3, "editor deleted owner's chat");
  expect((await db.query(`select * from horsegpt.chat_list(false, $1)`, [p])).rowCount === 2, "owner does not see editor chat");
  await db.query(`select horsegpt.project_unshare($1, $2)`, [p, eNo]);
  expect((await db.query(`select * from horsegpt.chat_list(false, $1)`, [p])).rowCount === 1, "removed member's chat still in project");
  await as("authenticated", editor);
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 0, "removed editor still reads");
  expect((await db.query(`select * from horsegpt.chat_list()`)).rows.some((r) => r.id === ec), "removed editor lost own chat");
  await as("authenticated", viewer);
  await db.query(`select horsegpt.project_leave($1)`, [p]);
  expect((await db.query(`select * from horsegpt.project_list()`)).rowCount === 0, "leave failed");
  await mustFail(`select horsegpt.project_leave($1)`, [p], /Project not found/);
});
await check("project items: files and visible horses; viewers cannot add; hidden or private horses refused", async () => {
  const a = await member();
  const b = await member();
  const v = await member();
  await as("authenticated", b);
  const priv = (await one(`insert into horsegpt.animals (name, visibility) values ('Secret','private') returning id`)).id;
  const pub = (await one(`insert into horsegpt.animals (name) values ('Public Horse') returning id`)).id;
  await as("authenticated", a);
  const own = (await one(`insert into horsegpt.animals (name) values ('Pepper') returning id`)).id;
  const p = (await one(`select horsegpt.project_create('Items') id`)).id;
  await db.query(`select horsegpt.project_share($1, $2, 'viewer')`, [p, await memberNo(v)]);
  await as("authenticated", a);
  const file = randomUUID();
  await db.query(`select horsegpt.project_add_item($1,'file',$2)`, [p, file]);
  await db.query(`select horsegpt.project_add_item($1,'horse',$2)`, [p, own]);
  await db.query(`select horsegpt.project_add_item($1,'horse',$2)`, [p, pub]);
  await mustFail(`select horsegpt.project_add_item($1,'horse',$2)`, [p, priv], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.project_add_item($1,'car',$2)`, [p, file], /HG_BAD_KIND/);
  const items = (await db.query(`select kind, horse_name from horsegpt.project_items($1)`, [p])).rows;
  expect(items.length === 3 && items.some((i) => i.horse_name === "Pepper"), "items wrong");
  await as("authenticated", v);
  expect((await db.query(`select * from horsegpt.project_items($1)`, [p])).rowCount === 3, "viewer cannot see items");
  await mustFail(`select horsegpt.project_add_item($1,'file',$2)`, [p, randomUUID()], /Project not found/);
  await mustFail(`select horsegpt.project_remove_item($1,'file',$2)`, [p, file], /Project not found/);
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.project_items($1)`, [p])).rowCount === 0, "stranger sees items");
  await as("authenticated", a);
  await db.query(`select horsegpt.project_remove_item($1,'file',$2)`, [p, file]);
  expect((await db.query(`select * from horsegpt.project_items($1)`, [p])).rowCount === 2, "remove failed");
});
// ---------------------------------------------------------------------------
// Memory and settings
// ---------------------------------------------------------------------------
await check("memory: add, edit, delete, clear; switched off = not used and not added; private to owner", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const m1 = (await one(`select horsegpt.memory_add('Rides barrels') id`)).id;
  await db.query(`select horsegpt.memory_add('Mare named Pepper')`);
  await db.query(`select horsegpt.memory_update($1, 'Rides barrels and poles')`, [m1]);
  expect((await db.query(`select * from horsegpt.memory_context()`)).rowCount === 2, "context wrong");
  await db.query(`select horsegpt.memory_delete($1)`, [m1]);
  const ctx = (await db.query(`select body from horsegpt.memory_context()`)).rows.map((r) => r.body);
  expect(ctx.length === 1 && !ctx.some((x) => /barrels/.test(x)), "deleted note still used");
  await db.query(`select horsegpt.settings_set('{"memory_on": false}')`);
  expect((await db.query(`select * from horsegpt.memory_context()`)).rowCount === 0, "memory used while off");
  expect((await db.query(`select * from horsegpt.memory_list()`)).rowCount === 1, "list should still show notes");
  await mustFail(`select horsegpt.memory_add('x')`, [], /HG_MEMORY_OFF/);
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.memory_list()`)).rowCount === 0, "B sees A's notes");
  await mustFail(`select id from horsegpt_lockbox.memory_items limit 1`, [], /permission denied/);
  await as("authenticated", a);
  const ml = (await db.query(`select id from horsegpt.memory_list()`)).rows[0].id;
  await as("authenticated", b);
  await mustFail(`select horsegpt.memory_delete($1)`, [ml], /Note not found/);
  await mustFail(`select horsegpt.memory_update($1, 'x')`, [ml], /Note not found/);
  await as("authenticated", a);
  expect((await one(`select horsegpt.memory_clear() k`)).k === 1, "clear wrong");
});
await check("settings: defaults, partial saves, bad values refused, private per member", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const d = await one(`select * from horsegpt.settings_get()`);
  expect(d.memory_on === true && d.default_job === "quick" && d.look === "light" && d.mode === "auto" && d.sources.length === 3, "defaults wrong");
  await db.query(`select horsegpt.settings_set($1)`, [{ custom_instructions: "Short answers", look: "dark", language: "es", sources: ["web"] }]);
  await db.query(`select horsegpt.settings_set('{"mode":"horse"}')`);
  const s = await one(`select * from horsegpt.settings_get()`);
  expect(s.custom_instructions === "Short answers" && s.look === "dark" && s.mode === "horse" && s.language === "es" && s.sources.join() === "web", "save wrong");
  await mustFail(`select horsegpt.settings_set('{"look":"neon"}')`, [], /check constraint/);
  await mustFail(`select horsegpt.settings_set('{"sources":["darkweb"]}')`, [], /check constraint/);
  await as("authenticated", b);
  expect((await one(`select * from horsegpt.settings_get()`)).custom_instructions === null, "B sees A's settings");
});
// ---------------------------------------------------------------------------
// Side documents
// ---------------------------------------------------------------------------
await check("side documents: save to chat/project/own horse, edit, list, delete; others refused", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", b);
  const bh = (await one(`insert into horsegpt.animals (name) values ('B Horse') returning id`)).id;
  const { c } = await chatWithAnswer(a);
  const h = (await one(`insert into horsegpt.animals (name) values ('Pepper') returning id`)).id;
  const d = (await one(`select horsegpt.doc_save(null, 'Sale ad', 'sale_ad', 'markdown', '# Pepper for sale', $1, null, $2) id`, [c, h])).id;
  await db.query(`select horsegpt.doc_save($1, null, null, 'csv', 'a,b')`, [d]);
  const g = await one(`select * from horsegpt.doc_get($1)`, [d]);
  expect(g.format === "csv" && g.body === "a,b" && g.title === "Sale ad" && g.animal_id === h, "doc wrong");
  await mustFail(`select horsegpt.doc_save(null, 'x', 'other', 'markdown', 'y', null, null, $1)`, [bh], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.doc_save(null, 'x', 'poem')`, [], /check constraint/);
  expect((await db.query(`select * from horsegpt.doc_list(null, $1)`, [c])).rowCount === 1, "list wrong");
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.doc_get($1)`, [d])).rowCount === 0, "B read A's doc");
  await mustFail(`select horsegpt.doc_save($1, 'Hacked')`, [d], /Document not found/);
  await mustFail(`select horsegpt.doc_delete($1)`, [d], /Document not found/);
  await mustFail(`select horsegpt.doc_save(null, 'x', 'other', 'markdown', '', $1)`, [c], /Chat not found/);
  await as("authenticated", a);
  await db.query(`select horsegpt.doc_delete($1)`, [d]);
  expect((await db.query(`select * from horsegpt.doc_list()`)).rowCount === 0, "delete failed");
});
await check("side documents in a shared project: editor edits, viewer reads only", async () => {
  const a = await member();
  const ed = await member();
  const vw = await member();
  await as("authenticated", a);
  const p = (await one(`select horsegpt.project_create('Docs') id`)).id;
  await db.query(`select horsegpt.project_share($1, $2, 'editor')`, [p, await memberNo(ed)]);
  await as("authenticated", a);
  await db.query(`select horsegpt.project_share($1, $2, 'viewer')`, [p, await memberNo(vw)]);
  await as("authenticated", a);
  const d = (await one(`select horsegpt.doc_save(null, 'Feed plan', 'feed_plan', 'markdown', 'hay', null, $1) id`, [p])).id;
  await as("authenticated", ed);
  await db.query(`select horsegpt.doc_save($1, null, null, null, 'hay and oats')`, [d]);
  await as("authenticated", vw);
  expect((await one(`select body from horsegpt.doc_get($1)`, [d])).body === "hay and oats", "viewer cannot read");
  await mustFail(`select horsegpt.doc_save($1, null, null, null, 'nope')`, [d], /Document not found/);
  await mustFail(`select horsegpt.doc_save(null, 'v', 'other', 'markdown', '', null, $1)`, [p], /Project not found/);
});
// ---------------------------------------------------------------------------
// Share links
// ---------------------------------------------------------------------------
await check("share links: answer or whole chat; members open read-only copy; revoke turns it off; anon refused", async () => {
  const a = await member();
  const b = await member();
  const { c, r, u } = await chatWithAnswer(a);
  await db.query(`select horsegpt.chat_add_message($1,'user','second question')`, [c]);
  const ans = await one(`select * from horsegpt.share_create($1, $2)`, [c, r]);
  const whole = await one(`select * from horsegpt.share_create($1)`, [c]);
  expect(/^[A-Za-z0-9_-]{32}$/.test(ans.token), "token format");
  await mustFail(`select * from horsegpt.share_create($1, $2)`, [c, u], /HG_NOT_FOUND/);
  expect((await db.query(`select * from horsegpt.share_list()`)).rowCount === 2, "share list wrong");
  await as("anon", null);
  await mustFail(`select * from horsegpt.share_view($1)`, [ans.token], /permission denied/);
  await as("authenticated", b);
  await mustFail(`select * from horsegpt.share_create($1)`, [c], /Chat not found/);
  const v = await one(`select * from horsegpt.share_view($1)`, [ans.token]);
  expect(v.status === "ok" && v.kind === "answer" && v.snapshot.length === 2 && v.snapshot[1].content === "Sample Dusty Grove [1]", "answer snapshot wrong " + JSON.stringify(v));
  const w = await one(`select * from horsegpt.share_view($1)`, [whole.token]);
  expect(w.snapshot.length === 3, "chat snapshot wrong");
  const mine = (await one(`select horsegpt.share_continue($1) id`, [ans.token])).id;
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [mine])).rowCount === 2, "continue did not copy");
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 0, "share opened the original chat");
  expect((await db.query(`select * from horsegpt.share_list()`)).rowCount === 0, "B sees A's links");
  await mustFail(`select horsegpt.share_revoke($1)`, [ans.id], /Link not found/);
  expect((await one(`select status from horsegpt.share_view('nope')`)).status === "not_found", "unknown token");
  await as("authenticated", a);
  await db.query(`select horsegpt.share_revoke($1)`, [ans.id]);
  expect((await one(`select views from horsegpt.share_list() where id = $1`, [ans.id])).views === 1, "views not counted");
  await as("authenticated", b);
  const off = await one(`select * from horsegpt.share_view($1)`, [ans.token]);
  expect(off.status === "revoked" && off.snapshot === null, "revoked link still shows");
  await mustFail(`select horsegpt.share_continue($1)`, [ans.token], /HG_LINK_OFF/);
});

await finish();
