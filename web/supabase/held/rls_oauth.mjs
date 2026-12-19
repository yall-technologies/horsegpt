// HELD with held/20261216350000_horsegpt_oauth_invites.sql: tests a change that is not on live yet. Moves back to test/ when that change is applied.
// Google/Apple sign-in through an invite: function and row security tests, run as anon / signed-in roles.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_oauth.mjs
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

// Google/Apple sign-in through an invite (20261216350000_horsegpt_oauth_invites.sql). The insert into auth.users stands in
// for Supabase creating the account after Google/Apple, with only the provider's own metadata.
const google = (email) => db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3) returning id`,
  [randomUUID(), email, { full_name: "Sample Rider", iss: "https://accounts.google.com" }]);
const claim = (code, email, age = "18_plus") =>
  db.query(`select horsegpt.oauth_invite_claim($1, $2, 'Sample', 'Rider', 'UT', $3) as ok`, [code, email, age]).then((r) => r.rows[0].ok);

await check("Google account with no claim is refused (still invite-only)", async () => {
  await asOwner();
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'nobody@example.test', '{"iss":"google"}')`, [randomUUID()], /HG_INVITE_REQUIRED/);
});
await check("claim + same email: the Google account is made, with the join-form answers, and the invite is used", async () => {
  const email = `${randomUUID()}@example.test`;
  const code = await makeInvite(email);
  await as("anon");
  if (!(await claim(code, email))) throw new Error("claim refused");
  await asOwner();
  const id = (await google(email)).rows[0].id;
  const a = await db.query(`select first_name, last_name, residence_state, age_group from horsegpt.accounts where user_id = $1`, [id]);
  if (a.rows[0]?.first_name !== "Sample" || a.rows[0]?.age_group !== "18_plus" || a.rows[0]?.residence_state !== "UT") throw new Error(JSON.stringify(a.rows));
  const used = await db.query(`select used_by from horsegpt.invite_links where code = $1`, [code]);
  if (used.rows[0].used_by !== id) throw new Error("invite not marked used");
  const left = await db.query(`select count(*)::int n from horsegpt_lockbox.oauth_invite_claims where email_hash = horsegpt.email_hash($1)`, [email]);
  if (left.rows[0].n !== 0) throw new Error("claim not cleared");
});
await check("claim for the invite email, but Google account has another email: refused", async () => {
  const email = `${randomUUID()}@example.test`;
  const code = await makeInvite(email);
  await as("anon");
  await claim(code, email);
  await asOwner();
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'someone.else@example.test', '{}')`, [randomUUID()], /HG_INVITE_REQUIRED/);
});
await check("claim with the wrong email, a used invite, a bad age or under 13 is refused", async () => {
  const email = `${randomUUID()}@example.test`;
  const code = await makeInvite(email);
  await as("anon");
  if (await claim(code, "wrong@example.test")) throw new Error("wrong email accepted");
  if (await claim(code, email, "under_13")) throw new Error("under 13 accepted");
  if (await claim(code, email, "")) throw new Error("no age accepted");
  if (await claim("notARealCode123", email)) throw new Error("made-up code accepted");
  await asOwner();
  await signUp(code, email);
  await as("anon");
  if (await claim(code, email)) throw new Error("used invite accepted");
});
await check("expired claim does nothing", async () => {
  const email = `${randomUUID()}@example.test`;
  const code = await makeInvite(email);
  await as("anon");
  await claim(code, email);
  await asOwner();
  await db.query(`update horsegpt_lockbox.oauth_invite_claims set expires_at = now() - interval '1 minute' where email_hash = horsegpt.email_hash($1)`, [email]);
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, '{}')`, [randomUUID(), email], /HG_INVITE_REQUIRED/);
});
await check("at most 5 open claims per invite", async () => {
  const email = `${randomUUID()}@example.test`;
  const code = await makeInvite(email);
  await as("anon");
  for (let i = 0; i < 5; i++) if (!(await claim(code, email))) throw new Error(`claim ${i} refused`);
  if (await claim(code, email)) throw new Error("6th claim accepted");
});
await check("nobody signed in or out can read or write the claims, or call the trigger function", async () => {
  for (const role of ["anon", "authenticated"]) {
    await as(role, role === "authenticated" ? randomUUID() : undefined);
    await mustFail(`select * from horsegpt_lockbox.oauth_invite_claims`, [], /permission denied/);
    await mustFail(`insert into horsegpt_lockbox.oauth_invite_claims (invite_code, email_hash, first_name, last_name, age_group) values ('x','y','a','b','18_plus')`, [], /permission denied/);
    await mustFail(`select horsegpt.oauth_invite_fill()`, [], /permission denied|trigger functions can only be called as triggers/);
  }
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
