// Row security for Admin Studio rulebook tables and review RPCs.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_rulebook.mjs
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

await check("a member cannot read rulebook orgs", async () => {
  const uid = await makeUser(false);
  await as("authenticated", uid);
  const { rows } = await db.query("select id from horsegpt.rulebook_orgs");
  assert(rows.length === 0, "member saw rulebook orgs");
});

await check("an admin can read seeded associations", async () => {
  const uid = await makeUser(true);
  await as("authenticated", uid);
  const { rows } = await db.query("select abbrev from horsegpt.rulebook_orgs where abbrev in ('WPRA','PRCA','BFA','BBR','USTRC','WSTR')");
  assert(rows.length === 6, `expected 6 added associations, got ${rows.length}`);
});

await check("an admin can confirm a suggested org", async () => {
  const uid = await makeUser(true);
  await as("authenticated", uid);
  const found = await db.query("select id from horsegpt.rulebook_orgs where name = 'Cedar Draw Productions'");
  const { rows } = await db.query(
    "select status from horsegpt.rulebook_decide_org($1, 'confirmed', 'producer', 'Confirm the suggested producer from the event.')",
    [found.rows[0].id],
  );
  assert(rows[0].status === "confirmed", "org was not confirmed");
});

await db.end();
if (failures.length) {
  console.error(`${failures.length} failed, ${passed} passed`);
  process.exit(1);
}
console.log(`${passed} passed`);
