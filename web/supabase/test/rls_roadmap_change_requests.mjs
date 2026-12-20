// Row security and admin RPCs for horsegpt.roadmap_change_requests.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_roadmap_change_requests.mjs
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
  await db.query("select set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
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

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function makeUser(isAdmin = false) {
  const email = `${randomUUID()}@example.test`;
  const inv = await db.query(
    "insert into horsegpt.invite_links (invitee_email_hash, created_by) values (horsegpt.email_hash($1), null) returning code",
    [email],
  );
  const uid = randomUUID();
  const meta = { invite_code: inv.rows[0].code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [uid, email, meta]);
  if (isAdmin) await db.query("insert into horsegpt.admins (user_id) values ($1)", [uid]);
  return uid;
}

await check("roadmap_change_requests enables and forces row security", async () => {
  const { rows } = await db.query(
    "select relrowsecurity, relforcerowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'horsegpt' and c.relname = 'roadmap_change_requests'",
  );
  assert(rows[0]?.relrowsecurity && rows[0]?.relforcerowsecurity, "table must enable and force RLS");
});

await check("anon and members cannot read or write roadmap change requests", async () => {
  const member = await makeUser(false);
  await as("anon", null);
  await mustFail("select id from horsegpt.roadmap_change_requests limit 1", [], /permission denied/i);
  await as("authenticated", member);
  const seen = await db.query("select count(*)::int as n from horsegpt.roadmap_change_requests");
  assert(seen.rows[0].n === 0, `member must see 0 rows, got ${seen.rows[0].n}`);
  await mustFail(
    "select * from horsegpt.studio_create_roadmap_change_request($1,$2,$3,$4,$5)",
    ["add", "S-0-04-05", "Member cannot log a roadmap change.", null, "Trying as a member account"],
    /Only an admin/i,
  );
  await mustFail("select * from horsegpt.studio_list_roadmap_change_requests()", [], /Only an admin/i);
});

await check("admin can create, list, accept and reject through the RPCs", async () => {
  const admin = await makeUser(true);
  await as("authenticated", admin);
  const created = await db.query(
    "select * from horsegpt.studio_create_roadmap_change_request($1,$2,$3,$4,$5)",
    ["reorder", "S-0-04-05", "Move the governance story after the order gate lands.", "https://github.com/yall-technologies/horsegpt/pull/0", "Log the RC-1 change request"],
  );
  assert(created.rows[0].approval_status === "proposed", "new request starts proposed");
  assert(created.rows[0].item_id === "S-0-04-05", "item_id stored");
  const listed = await db.query("select * from horsegpt.studio_list_roadmap_change_requests()");
  assert(listed.rows.some((r) => r.id === created.rows[0].id), "list RPC returns the new row");
  const decided = await db.query(
    "select * from horsegpt.studio_decide_roadmap_change_request($1,$2,$3)",
    [created.rows[0].id, "accepted", "Kinnon accepted the logged request"],
  );
  assert(decided.rows[0].approval_status === "accepted", "decision records accepted");
  assert(decided.rows[0].approved_by === admin, "approved_by is the deciding admin");
  await mustFail(
    "select * from horsegpt.studio_decide_roadmap_change_request($1,$2,$3)",
    [created.rows[0].id, "rejected", "Cannot decide the same request twice"],
    /already decided/i,
  );
});

await db.end();
console.log(`rls_roadmap_change_requests: ${passed} passed, ${failures.length} failed`);
if (failures.length > 0) process.exit(1);
