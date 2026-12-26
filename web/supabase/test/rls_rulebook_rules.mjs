// The associations' rule lines and the Admin door that edits one.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_rulebook_rules.mjs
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

await check("every rule line this change adds names its rulebook and links a source", async () => {
  const { rows } = await db.query("select title, detail, source_url, org_id from horsegpt.rulebook_rules where id::text like '55555555-%'");
  assert(rows.length === 35, `expected 35 rule lines, got ${rows.length}`);
  for (const r of rows) assert(r.org_id && r.detail && /^https:/.test(r.source_url), `${r.title} has no source`);
});

const EDIT = "select * from horsegpt.rulebook_set_rule($1, $2, $3, $4, $5)";
const ruleId = async () => (await db.query("select id from horsegpt.rulebook_rules where title = 'WPRA barrel knocked over' and valid_to is null")).rows[0].id;

await check("a member cannot edit a rule", async () => {
  const [uid, id] = [await makeUser(false), await ruleId()];
  await as("authenticated", uid);
  let code = "";
  await db.query(EDIT, [id, "4 seconds", "Changed", "https://example.test/rules", "Trying to change a rule"]).catch((e) => { code = e.code; });
  assert(code === "42501", `expected a refusal, got "${code}"`);
});

await check("an admin's edit is the next version and the old line is kept", async () => {
  const [uid, id] = [await makeUser(true), await ruleId()];
  await as("authenticated", uid);
  const { rows } = await db.query(EDIT, [id, "6 seconds", "The new edition says 6.", "https://example.test/rules", "New edition of the rulebook"]);
  assert(rows[0].version === 2 && rows[0].amount_text === "6 seconds" && rows[0].valid_to === null, "the new version is wrong");
  const old = await db.query("select amount_text, valid_to from horsegpt.rulebook_rules where id = $1", [id]);
  assert(old.rows[0].amount_text === "5 seconds" && old.rows[0].valid_to, "the old line was not kept");
});

for (const [name, detail, source] of [["no source", "Something", ""], ["a source that is no https link", "Something", "javascript:alert(1)"], ["a source with no site in it", "Something", "https:///"],
  ["nothing in it", " ", "https://example.test/rules"], ["far too much text", "x".repeat(1001), "https://example.test/rules"]]) {
  await check(`a rule with ${name} is refused`, async () => {
    const [uid, id] = [await makeUser(true), await ruleId()];
    await as("authenticated", uid);
    let code = "";
    await db.query(EDIT, [id, "", detail, source, "Testing the refusal"]).catch((e) => { code = e.code; });
    assert(code === "22023", `expected a refusal, got "${code}"`);
  });
}

await check("a line someone else just changed is refused by name", async () => {
  const [uid, id] = [await makeUser(true), await ruleId()];
  await as("authenticated", uid);
  const edit = [id, "6 seconds", "The new edition says 6.", "https://example.test/rules", "New edition of the rulebook"];
  await db.query(EDIT, edit);
  let message = "";
  await db.query(EDIT, edit).catch((e) => { message = e.message; });
  assert(message.includes("HG_NOT_FOUND"), `expected a refusal, got "${message}"`);
});

await db.end();
if (failures.length) {
  console.error(`${failures.length} failed, ${passed} passed`);
  process.exit(1);
}
console.log(`${passed} passed`);
