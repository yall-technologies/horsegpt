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
const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const shown = async (note) => (await one(`select horsegpt.note_shown($1) ok`, [note])).ok;
async function rate(note, users, helpful = true) { for (const u of users) { await as("authenticated", u); await db.query(`insert into horsegpt.note_ratings (note_id, helpful) values ($1, $2)`, [note, helpful]); } }

await check("context notes show only when both sides rate them helpful; admins can remove", async () => {
  const A = await member(), N = await member(), F1 = await member(), F2 = await member(), O1 = await member(), O2 = await member(), Ad = await admin();
  await as("authenticated", A);
  const p = await one(`insert into horsegpt.posts (body) values ('This horse won the futurity') returning id`);
  const m = await one(`insert into horsegpt.posts (body, audience) values ('Followers post', 'followers') returning id`);
  await mustFail(`insert into horsegpt.context_notes (post_id, body) values ($1, 'mine')`, [p.id], /HG_OWN_POST/);
  for (const u of [F1, F2]) { await as("authenticated", u); await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [A]); }
  await as("authenticated", N);
  await mustFail(`insert into horsegpt.context_notes (post_id, body) values ($1, 'x')`, [m.id], /HG_NOT_PUBLIC/);
  const n = await one(`insert into horsegpt.context_notes (post_id, body) values ($1, 'It placed second; the official report says so.') returning id`, [p.id]);
  await mustFail(`insert into horsegpt.note_ratings (note_id, helpful) values ($1, true)`, [n.id], /HG_OWN_NOTE/);
  await rate(n.id, [F1, F2]);
  expect(!(await shown(n.id)), "note shown with one side only");
  await rate(n.id, [O1, O2]);
  expect(await shown(n.id), "note hidden after both sides rated it helpful");
  expect((await db.query(`select * from horsegpt.post_context_notes($1)`, [[p.id]])).rowCount === 1, "post_context_notes");
  await as("authenticated", Ad);
  await db.query(`update horsegpt.context_notes set removed_at = now(), removed_by = $2 where id = $1`, [n.id, Ad]);
  expect(!(await shown(n.id)), "removed note still shown");
});

await check("saves and shared collections; nothing you can't see gets in", async () => {
  const O = await member(), M = await member(), S = await member(), X = await member();
  await as("authenticated", X);
  const hidden = await one(`insert into horsegpt.posts (body, friends_only) values ('Friends only', true) returning id`);
  const open = await one(`insert into horsegpt.posts (body) values ('Sale horse') returning id`);
  await as("authenticated", O);
  await db.query(`insert into horsegpt.saves (post_id) values ($1)`, [open.id]);
  const c = await one(`insert into horsegpt.collections (name) values ('Sale horses') returning id`);
  await db.query(`insert into horsegpt.collection_members (collection_id, member) values ($1, $2)`, [c.id, M]);
  await mustFail(`insert into horsegpt.collection_items (collection_id, post_id) values ($1, $2)`, [c.id, hidden.id], /row-level security/);
  await as("authenticated", M);
  await db.query(`insert into horsegpt.collection_items (collection_id, post_id) values ($1, $2)`, [c.id, open.id]);
  await as("authenticated", S);
  expect((await one(`select count(*)::int n from horsegpt.collection_items where collection_id = $1`, [c.id])).n === 0, "stranger sees the collection");
  expect((await one(`select count(*)::int n from horsegpt.saves where post_id = $1`, [open.id])).n === 0, "stranger sees saves");
});

await check("bells notify on new posts the person can see; quiet hours and breaks are the member's own", async () => {
  const A = await member(), B = await member();
  await as("authenticated", B);
  await db.query(`insert into horsegpt.notify_bells (target) values ($1)`, [A]);
  await db.query(`insert into horsegpt.quiet_hours (starts, ends, time_zone) values ('22:00', '06:00', 'America/Chicago')`);
  await db.query(`insert into horsegpt.break_prefs (break_after_minutes) values (30)`);
  await as("authenticated", A);
  const p = await one(`insert into horsegpt.posts (body) values ('Bell me') returning id`);
  await db.query(`insert into horsegpt.posts (body, friends_only) values ('Not for bells', true)`);
  await mustFail(`insert into horsegpt.quiet_hours (member, starts, ends, time_zone) values ($1, '1:00', '2:00', 'UTC')`, [B], /row-level security/);
  await asOwner();
  const n = (await db.query(`select ref_id from horsegpt.notifications where user_id = $1 and kind = 'bell_post'`, [B])).rows;
  expect(n.length === 1 && n[0].ref_id === p.id, `bell notifications ${JSON.stringify(n)}`);
});

await check("memories, activity log, time ticks and AI labels", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const p = await one(`insert into horsegpt.posts (body) values ('Last year today') returning id`);
  await db.query(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'like')`, [p.id]);
  await asOwner();
  await db.query(`update horsegpt.posts set created_at = now() - interval '1 year' where id = $1`, [p.id]);
  await as("authenticated", A);
  const mem = await one(`select * from horsegpt.memories where id = $1`, [p.id]);
  expect(mem?.years_ago === 1, `memories ${JSON.stringify(mem)}`);
  expect((await one(`select count(*)::int n from horsegpt.activity_log where post_id = $1`, [p.id])).n >= 1, "activity log");
  const t1 = (await one(`select horsegpt.activity_tick() n`)).n, t2 = (await one(`select horsegpt.activity_tick() n`)).n;
  expect(t1 === 0 && t2 === 0, `ticks ${t1} ${t2}`);
  await db.query(`insert into horsegpt.ai_labels (post_id) values ($1)`, [p.id]);
  await as("authenticated", B);
  await mustFail(`insert into horsegpt.ai_labels (post_id) values ($1) on conflict (post_id) do update set label = 'ai_edited'`, [p.id], /row-level security/);
  await flag("social_ai_labels", false);
  await as("authenticated", A);
  await mustFail(`update horsegpt.ai_labels set label = 'ai_edited' where post_id = $1`, [p.id], /HG_OFF/);
  await flag("social_ai_labels", true);
});

await finish();
