// Corral W23 (Phase 3 Track A), spec 9.5 and 10: Admin turn-off for streams and communities, Corral telemetry.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_admin.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";

const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Sample", last_name: "Member", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, phone, raw_user_meta_data) values ($1, $2, $3, $4)`, [id, email, "+1555" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0"), meta]);
  return id;
}
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const slug = () => "c-" + randomUUID().slice(0, 8);
const admin = async () => { const id = await member(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };

await check("Admin turns a community off with a reason: members lose it, the owner keeps it, joining stops", async () => {
  const O = await member(), M = await member(), A = await admin();
  await as("authenticated", O);
  const c = await one(`insert into horsegpt.communities (slug, name) values ($1, 'Sample Riders') returning id`, [slug()]);
  await as("authenticated", A);
  await mustFail(`select horsegpt.admin_social_item_off('community', $1, true, 'no')`, [c.id], /HG_REASON/);
  await db.query(`select horsegpt.admin_social_item_off('community', $1, true, 'Spam reports checked')`, [c.id]);
  await as("authenticated", M);
  const seen = (await one(`select count(*)::int n from horsegpt.communities where id = $1`, [c.id])).n;
  const listed = (await one(`select count(*)::int n from horsegpt.community_list(100) where id = $1`, [c.id])).n;
  expect(seen === 0 && listed === 0, `member still sees it ${seen} ${listed}`);
  await mustFail(`select horsegpt.community_join($1)`, [c.id], /HG_NOT_FOUND/);
  await as("authenticated", O);
  const own = (await one(`select count(*)::int n from horsegpt.communities where id = $1`, [c.id])).n;
  expect(own === 1, "owner lost it");
  await asOwner();
  const log = await one(`select reason from horsegpt.audit_log where action = 'social.item_off' and target_id = $1`, [c.id]);
  expect(log?.reason === "Spam reports checked", "not logged");
});

await check("only admins can turn things off or read telemetry", async () => {
  const O = await member(), M = await member();
  await as("authenticated", O);
  const s = await one(`insert into horsegpt.streams (title) values ('Sample live') returning id`);
  await as("authenticated", M);
  await mustFail(`select horsegpt.admin_social_item_off('stream', $1, true, 'not mine to do')`, [s.id], /Admins only/);
  await mustFail(`select * from horsegpt.admin_social_telemetry()`, [], /Admins only/);
});

await check("telemetry counts late scheduled posts and flags them", async () => {
  const W = await member(), A = await admin();
  await asOwner();
  await db.query(`insert into horsegpt.scheduled_posts (author, body, post_at) values ($1, 'Late one', now() - interval '2 hours')`, [W]);
  await as("authenticated", A);
  const rows = (await db.query(`select * from horsegpt.admin_social_telemetry()`)).rows;
  const late = rows.find((r) => r.measure === "scheduled_late");
  expect(late && Number(late.value) >= 1 && late.alert === true, `late ${JSON.stringify(late)}`);
  expect(rows.some((r) => r.measure === "meet_open_under_18"), "missing stop-ship measure");
});

await finish();
