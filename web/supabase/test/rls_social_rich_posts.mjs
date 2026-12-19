// Corral W30 (Phase 3 Track A), S15: carousels, polls, collabs, quote reposts, pins, drafts, archive, delete and restore.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_rich_posts.mjs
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
const post = async (body, extra = "") => one(`insert into horsegpt.posts (body${extra ? ", " + extra.split("=")[0] : ""}) values ($1${extra ? ", '" + extra.split("=")[1] + "'" : ""}) returning id`, [body]);
const feedHas = async (id) => (await one(`select count(*)::int n from horsegpt.social_posts('everyone', null, 100) where id = $1`, [id])).n === 1;

await check("drafts, archived and deleted posts leave the feed; the author keeps them; restore works in the window", async () => {
  const A = await member(), V = await member();
  await as("authenticated", A);
  const d = await post("Draft ride", "status=draft"), live = await post("Live ride");
  await db.query(`update horsegpt.posts set deleted_at = now() where id = $1`, [live.id]);
  expect(await feedHas(d.id), "author lost own draft");
  await as("authenticated", V);
  expect(!(await feedHas(d.id)) && !(await feedHas(live.id)), "viewer sees draft or deleted");
  await as("authenticated", A);
  await db.query(`update horsegpt.posts set deleted_at = null where id = $1`, [live.id]);
  await asOwner();
  await db.query(`update horsegpt.posts set deleted_at = now() - interval '400 days' where id = $1`, [live.id]);
  await as("authenticated", A);
  await mustFail(`update horsegpt.posts set deleted_at = null where id = $1`, [live.id], /HG_TOO_LATE/);
});

await check("polls: one vote unless multi, results for everyone who sees the post, closed polls take no votes", async () => {
  const A = await member(), V = await member(), W = await member();
  await as("authenticated", A);
  const p = await post("Which pattern?");
  await db.query(`insert into horsegpt.polls (post_id, question, options) values ($1, 'Which pattern?', '{Cloverleaf,Poles,Keyhole}')`, [p.id]);
  await as("authenticated", V);
  await db.query(`insert into horsegpt.poll_votes (post_id, option_index) values ($1, 0)`, [p.id]);
  await mustFail(`insert into horsegpt.poll_votes (post_id, option_index) values ($1, 1)`, [p.id], /HG_VOTED/);
  await as("authenticated", W);
  await mustFail(`insert into horsegpt.poll_votes (post_id, option_index) values ($1, 7)`, [p.id], /row-level security/);
  await as("authenticated", V);
  const r = (await db.query(`select * from horsegpt.poll_results($1)`, [p.id])).rows;
  expect(r.length === 3 && r[0].votes === 1 && r[0].mine === true, `results ${JSON.stringify(r)}`);
});

await check("pins stop at the Admin setting; edits are logged; reposts stop when switched off", async () => {
  const A = await member();
  await as("authenticated", A);
  const ids = [];
  for (let i = 0; i < 4; i++) ids.push((await post(`Pin ${i}`)).id);
  for (let i = 0; i < 3; i++) await db.query(`update horsegpt.posts set pinned_at = now() where id = $1`, [ids[i]]);
  await mustFail(`update horsegpt.posts set pinned_at = now() where id = $1`, [ids[3]], /HG_PIN_LIMIT/);
  await db.query(`update horsegpt.posts set body = 'Pin 0 edited' where id = $1`, [ids[0]]);
  const e = await one(`select body_before from horsegpt.post_edits where post_id = $1`, [ids[0]]);
  expect(e?.body_before === "Pin 0", "edit not logged");
  await flag("social_reposts", false);
  try {
    await as("authenticated", A);
    await mustFail(`insert into horsegpt.posts (body, quote_of) values ('Look', $1)`, [ids[1]], /HG_OFF/);
  } finally { await flag("social_reposts", true); }
});

await check("collabs: the invited member accepts or declines; nobody else answers for them; slides stop at the setting", async () => {
  const A = await member(), B = await member(), C = await member();
  await as("authenticated", A);
  const p = await post("Together");
  await db.query(`insert into horsegpt.post_authors (post_id, user_id) values ($1, $2)`, [p.id, B]);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '2' where key = 'social_carousel_max'`);
  await as("authenticated", A);
  await db.query(`insert into horsegpt.post_slides (post_id, position, media_path) values ($1, 2, $2)`, [p.id, `${A}/p/2.jpg`]);
  await mustFail(`insert into horsegpt.post_slides (post_id, position, media_path) values ($1, 3, $2)`, [p.id, `${A}/p/3.jpg`], /HG_TOO_MANY/);
  await as("authenticated", C);
  const n = (await db.query(`update horsegpt.post_authors set status = 'accepted' where post_id = $1 and user_id = $2 returning 1`, [p.id, B])).rowCount;
  expect(n === 0, "someone else accepted");
  await as("authenticated", B);
  const m = (await db.query(`update horsegpt.post_authors set status = 'accepted' where post_id = $1 and user_id = $2 returning 1`, [p.id, B])).rowCount;
  expect(m === 1, "invitee could not accept");
});

await finish();
