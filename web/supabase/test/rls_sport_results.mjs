// Member-added results for sports with no published results (20261217270000_horsegpt_sport_result_uploads.sql):
// row-level security and function tests, run AS the signed-in role ("authenticated" with a JWT subject) and as anon.
// Each check is rolled back. Usage: DATABASE_URL=postgres://... node supabase/test/rls_sport_results.mjs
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
const SUBMIT = `select horsegpt.sport_result_submit($1,$2,$3::date,null,$4,1,$5,'Rider One',null,'8.512',null,$6,$7) id`;
async function submit(uid, { sport = "vaulting", event = "2025 Nationals", date = "2025-07-12", cls = "Individual", horse = "Duke " + randomUUID().slice(0, 6), url = "https://example.test/results.pdf", note = null } = {}) {
  await as("authenticated", uid);
  return (await one(SUBMIT, [sport, event, date, cls, horse, url, note])).id;
}

await check("member adds a result with a link: pending, trust 4, logged, not counted as reviewed", async () => {
  const m = await member();
  const id = await submit(m);
  const r = await one(`select status, trust_level, submitted_by from horsegpt.sport_result_uploads where id = $1`, [id]);
  expect(r.status === "pending" && r.trust_level === 4 && r.submitted_by === m, JSON.stringify(r));
  expect((await n(`select count(*) n from horsegpt.sport_result_upload_log where upload_id = $1 and action = 'submitted'`, [id])) === 1, "log");
  const c = await one(`select reviewed, waiting from horsegpt.sport_result_counts() where discipline_id = 'vaulting'`);
  expect(Number(c.reviewed) === 0 && Number(c.waiting) === 1, JSON.stringify(c));
});

await check("a written citation only = trust 5; no source at all is refused", async () => {
  const m = await member();
  const id = await submit(m, { url: null, note: "Printed program, page 4" });
  expect((await one(`select trust_level from horsegpt.sport_result_uploads where id = $1`, [id])).trust_level === 5, "trust 5");
  await mustFail(SUBMIT, ["vaulting", "E", "2025-07-12", "C", "NoSource", null, null], /HG_NEED_SOURCE/);
  await mustFail(SUBMIT, ["vaulting", "E", "2025-07-12", "C", "NoSource", null, "pgm"], /HG_NEED_SOURCE/);
});

await check("only sports in the Admin list (upload_sports); bad link and future date are refused", async () => {
  const m = await member();
  await as("authenticated", m);
  await mustFail(SUBMIT, ["barrel_racing", "E", "2025-07-12", "C", "H", "https://x.test/a", null], /not taking results/);
  await mustFail(SUBMIT, ["vaulting", "E", "2025-07-12", "C", "H", "ftp://x.test/a", null], /check constraint/);
  await mustFail(SUBMIT, ["vaulting", "E", "2099-01-01", "C", "H", "https://x.test/a", null], /check constraint/);
});

await check("anon and non-members can't add; nobody writes the table directly", async () => {
  await as("anon", null);
  await mustFail(SUBMIT, ["vaulting", "E", "2025-07-12", "C", "H", "https://x.test/a", null], /permission denied/);
  const m = await member();
  await as("authenticated", m);
  await mustFail(`insert into horsegpt.sport_result_uploads (discipline_id, event_name, event_date, horse_name, source_url, trust_level, submitted_by, status)
                  values ('vaulting','E','2025-01-01','H','https://x.test/a',1,$1,'approved')`, [m], /permission denied/);
  const id = await submit(m);
  await as("authenticated", m);
  await mustFail(`update horsegpt.sport_result_uploads set status = 'approved' where id = $1`, [id], /permission denied/);
  await as("authenticated", randomUUID());
  await mustFail(SUBMIT, ["vaulting", "E", "2025-07-12", "C", "H", "https://x.test/a", null], /HG_NOT_MEMBER/);
});

await check("duplicate horse/class/event/date is refused", async () => {
  const m = await member();
  await submit(m, { horse: "Same Horse" });
  await as("authenticated", m);
  await mustFail(SUBMIT, ["vaulting", "2025 nationals", "2025-07-12", "individual", "same horse", "https://x.test/b", null], /HG_DUPLICATE/);
});

await check("pending rows are hidden from other members; members can't review; the submitter can't review own row", async () => {
  const m = await member(); const other = await member(); const adm = await admin();
  const id = await submit(m);
  await as("authenticated", other);
  expect((await n(`select count(*) n from horsegpt.sport_result_uploads where id = $1`, [id])) === 0, "other sees pending");
  await mustFail(`select horsegpt.admin_sport_result_decide($1, 'approved', null)`, [id], /HG_NOT_ADMIN/);
  const own = await submit(adm);
  await as("authenticated", adm);
  await mustFail(`select horsegpt.admin_sport_result_decide($1, 'approved', null)`, [own], /HG_RECUSED/);
});

await check("admin approves: counts as reviewed, visible to all members, submitter notified, log kept", async () => {
  const m = await member(); const other = await member(); const adm = await admin();
  const id = await submit(m);
  await as("authenticated", adm);
  await db.query(`select horsegpt.admin_sport_result_decide($1, 'approved', 'Matches the posted PDF')`, [id]);
  await as("authenticated", other);
  expect((await one(`select status from horsegpt.sport_result_uploads where id = $1`, [id])).status === "approved", "other sees approved");
  const c = await one(`select reviewed, waiting from horsegpt.sport_result_counts() where discipline_id = 'vaulting'`);
  expect(Number(c.reviewed) === 1 && Number(c.waiting) === 0, JSON.stringify(c));
  await asOwner();
  expect((await n(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'sport_result_approved'`, [m])) === 1, "notified");
  await as("authenticated", adm);
  await mustFail(`select horsegpt.admin_sport_result_decide($1, 'rejected', 'x')`, [id], /HG_NOT_OPEN/);
});

await check("dispute sends an approved row back to review; own row and pending rows can't be disputed", async () => {
  const m = await member(); const other = await member(); const adm = await admin();
  const id = await submit(m);
  await as("authenticated", other);
  await mustFail(`select horsegpt.sport_result_dispute($1, 'Wrong horse', null)`, [id], /HG_NOT_OPEN/);
  await as("authenticated", adm);
  await db.query(`select horsegpt.admin_sport_result_decide($1, 'approved', null)`, [id]);
  await as("authenticated", m);
  await mustFail(`select horsegpt.sport_result_dispute($1, 'Wrong horse', null)`, [id], /HG_OWN_ROW/);
  await as("authenticated", other);
  await db.query(`select horsegpt.sport_result_dispute($1, 'Wrong horse, it was Blue', 'https://x.test/proof')`, [id]);
  expect((await one(`select status from horsegpt.sport_result_uploads where id = $1`, [id])).status === "disputed", "disputed");
  const c = await one(`select reviewed, waiting from horsegpt.sport_result_counts() where discipline_id = 'vaulting'`);
  expect(Number(c.reviewed) === 0 && Number(c.waiting) === 1, "disputed doesn't count " + JSON.stringify(c));
});

await check("reject needs a reason; one appeal within 10 days puts it back to pending; second appeal refused", async () => {
  const m = await member(); const adm = await admin();
  const id = await submit(m);
  await as("authenticated", adm);
  await mustFail(`select horsegpt.admin_sport_result_decide($1, 'rejected', null)`, [id], /HG_NEED_REASON/);
  await db.query(`select horsegpt.admin_sport_result_decide($1, 'rejected', 'Link shows a different show')`, [id]);
  await as("authenticated", m);
  await db.query(`select horsegpt.sport_result_appeal($1, 'Page 2 of the PDF has it')`, [id]);
  expect((await one(`select status from horsegpt.sport_result_uploads where id = $1`, [id])).status === "pending", "pending again");
  await as("authenticated", adm);
  await db.query(`select horsegpt.admin_sport_result_decide($1, 'rejected', 'Still not there')`, [id]);
  await as("authenticated", m);
  await mustFail(`select horsegpt.sport_result_appeal($1, 'Please look again')`, [id], /HG_ONE_APPEAL/);
});

await check("the review log is append-only, even for the table owner", async () => {
  const m = await member();
  const id = await submit(m);
  await asOwner();
  await mustFail(`update horsegpt.sport_result_upload_log set note = 'x' where upload_id = $1`, [id], /HG_APPEND_ONLY/);
  await mustFail(`delete from horsegpt.sport_result_upload_log where upload_id = $1`, [id], /HG_APPEND_ONLY/);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
