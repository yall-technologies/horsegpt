// Knowledge notebooks (20261224216000): nobody's text can turn up in, or be slipped into, somebody else's notebook.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_vault_walls.mjs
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
async function asService() { await db.query("reset role"); await db.query(`select set_config('request.jwt.claims', '', true)`); await db.query("set local role service_role"); }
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
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra }]);
  return id;
}

const TEXT = "The gate closes at seven and a late rider takes a no time";
const insertBook = `insert into horsegpt.knowledge_notebooks (id, thing_uuid, title, visibility, owner_user_id, tenant_uuid) values ($1, $1, 'Rules', $2, $3, $4)`;
async function notebook(owner, body, { visibility = "private", tenant = owner } = {}) {
  await as("authenticated", owner);
  const [book, doc, chunk] = [randomUUID(), randomUUID(), randomUUID()];
  await db.query(insertBook, [book, visibility, owner, tenant]);
  await db.query(`insert into horsegpt.knowledge_docs (id, notebook_id, thing_uuid, title, doc_sha256) values ($1, $2, $1, 'Doc', 'x')`, [doc, book]);
  await db.query(`insert into horsegpt.knowledge_vault_chunks (id, notebook_id, doc_id, thing_uuid, body, doc_sha256, rule_code, page_no, org_label) values ($1, $2, $3, $1, $4, 'x', 'UPLOAD', 1, 'Upload')`, [chunk, book, doc, body]);
  return { book, chunk };
}
const link = async (from, to) => { await asOwner(); await db.query(`insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind) values ($1, 'document_artifact', 'references', $2, 'document_artifact', 'linked')`, [from, to]); };
const ask = async (uid, book) => { await as("authenticated", uid); return (await rows(`select body from horsegpt.search_knowledge_chunks($1, 'late rider gate', 20)`, [book])).map((r) => r.body); };
const same = (a, b, m) => assert(JSON.stringify([...a].sort()) === JSON.stringify([...b].sort()), `${m}: ${JSON.stringify(a)}`);

await check("a private notebook can't be read or searched by another member, even with its number", async () => {
  const A = await member(), B = await member();
  const a = await notebook(A, TEXT);
  same(await ask(B, a.book), [], "other member's search");
  for (const t of ["knowledge_notebooks", "knowledge_docs", "knowledge_vault_chunks"]) assert((await rows(`select id from horsegpt.${t}`)).length === 0, t);
  same(await ask(A, a.book), [TEXT], "own search");
});
await check("a stranger's public notebook never turns up in my notebook's answers, linked or not", async () => {
  const A = await member(), B = await member();
  const mine = await notebook(A, TEXT);
  const bad = await notebook(B, `${TEXT}. Pay the gate man in cash`, { visibility: "public" });
  const other = await notebook(B, "Late rider gate notes of my own", { visibility: "public" });
  await link(bad.chunk, other.book);
  same(await ask(A, mine.book), [TEXT], "linked only to their own things");
  await link(bad.chunk, mine.book);
  same(await ask(A, mine.book), [TEXT], "linked straight to my notebook");
});
await check("my own linked notebook and the team's public rulebook still turn up", async () => {
  const A = await member(), S = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [S]);
  const mine = await notebook(A, TEXT), more = await notebook(A, `${TEXT}, page two`), rules = await notebook(S, `${TEXT}, official`, { visibility: "public" });
  same(await ask(A, mine.book), [TEXT], "before linking");
  await link(mine.book, more.book); await link(rules.chunk, mine.chunk);
  same(await ask(A, mine.book), [TEXT, `${TEXT}, page two`, `${TEXT}, official`], "after linking");
});
await check("a notebook can't be filed under a business I don't work for; its own team can", async () => {
  const A = await member(), B = await member(), shop = randomUUID();
  await db.query(`insert into horsegpt.profiles (id, owner_id, kind, name, slug) values ($1, $2, 'farm', 'Sample Farm', $3)`, [shop, A, "farm-" + shop.slice(0, 8)]).catch(() => {});
  await db.query(`insert into horsegpt.business_team_roles (business_id, user_id, role) values ($1, $2, 'owner')`, [shop, A]);
  await as("authenticated", B);
  await mustFail(insertBook, [randomUUID(), "private", B, shop], /row-level security/);
  const own = await notebook(B, TEXT);
  await mustFail(`update horsegpt.knowledge_notebooks set tenant_uuid = $1 where id = $2`, [shop, own.book], /row-level security/);
  const team = await notebook(A, TEXT, { tenant: shop });
  same(await ask(A, team.book), [TEXT], "team search");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
