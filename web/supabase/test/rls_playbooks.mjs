// Row security and refuse-to-load for playbooks, proof, edits and the builder.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_playbooks.mjs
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

await check("playbooks table has row security", async () => {
  const { rows } = await db.query(
    "select relrowsecurity, relforcerowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'horsegpt' and c.relname = 'playbooks'",
  );
  assert(rows[0]?.relrowsecurity && rows[0]?.relforcerowsecurity, "playbooks must enable and force RLS");
});

await check("a member cannot read playbooks", async () => {
  const uid = await makeUser(false);
  await as("authenticated", uid);
  const { rows } = await db.query("select * from horsegpt.playbooks");
  assert(rows.length === 0, "members must see no playbook rows");
});

await check("playbook_load refuses a body that misses the template", async () => {
  await db.query("reset role");
  let failed = false;
  try {
    await db.query("select horsegpt.playbook_load($1::jsonb, $2, $3, 1)",
      [JSON.stringify({ id: "not-a-playbook" }), "a".repeat(64), "cmsg_testapproval"]);
  } catch (e) {
    failed = /refused|template/i.test(e.message);
  }
  assert(failed, "a body that misses the template must be refused");
});

await check("direct insert into playbooks is locked", async () => {
  await db.query("reset role");
  let failed = false;
  try {
    await db.query(`insert into horsegpt.playbooks (playbook_id, version, hash, body, approval_ref)
      values ('mini-app', 1, $1, '{}'::jsonb, 'cmsg_locktest')`, ["b".repeat(64)]);
  } catch (e) {
    failed = /locked/i.test(e.message);
  }
  assert(failed, "playbooks must refuse writes outside playbook_load");
});

console.log(`rls playbooks: ${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
