// Corral W17 (Phase 3 Track A), SO-10: For you is ordered by the Admin's weights inside the ranking window;
// Nearby shows members in my state. Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_ranking.mjs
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
const post = (body, at = null) => one(`insert into horsegpt.posts (body, audience) values ($1, 'everyone') returning id`, [body]).then(async (p) => {
  if (at) { await asOwner(); await db.query(`update horsegpt.posts set created_at = now() - $2::interval where id = $1`, [p.id, at]); }
  return p;
});
const feed = (scope) => db.query(`select id from horsegpt.social_posts($1, null, 100, null, null)`, [scope]).then((r) => r.rows.map((x) => x.id));
const setting = async (key, v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, String(v)]); };

await check("For you: a followed author's post outranks a newer stranger's post; weight 0 flips it", async () => {
  const F = await member(), S = await member(), Me = await member();
  await as("authenticated", F);
  const pf = await post("From someone I follow", "2 hours");
  await as("authenticated", S);
  const ps = await post("From a stranger");
  await as("authenticated", Me);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [F]);
  let ids = (await feed("for_you")).filter((x) => x === pf.id || x === ps.id);
  expect(ids[0] === pf.id && ids[1] === ps.id, "followed post did not rank first");
  await setting("social_rank_followed", 0);
  try {
    await as("authenticated", Me);
    ids = (await feed("for_you")).filter((x) => x === pf.id || x === ps.id);
    expect(ids[0] === ps.id, "weight 0 did not change the order");
  } finally { await setting("social_rank_followed", 40); }
});

await check("For you only looks back as far as the ranking window", async () => {
  const A = await member(), Me = await member();
  await as("authenticated", A);
  const old = await post("Older than the window", "3 hours");
  await setting("social_rank_window_hours", 1);
  try {
    await as("authenticated", Me);
    expect(!(await feed("for_you")).includes(old.id), "post outside the window showed");
  } finally { await setting("social_rank_window_hours", 72); }
  await as("authenticated", Me);
  expect((await feed("for_you")).includes(old.id), "post inside the window missing");
});

await check("Nearby: members in my state show; other states and my own posts don't", async () => {
  const Near = await member({ residence_state: "UT" }), Far = await member({ residence_state: "TX" }), Me = await member({ residence_state: "UT" });
  await as("authenticated", Near); const pn = await post("Near me");
  await as("authenticated", Far); const pfar = await post("Far away");
  await as("authenticated", Me); const mine = await post("My own");
  const ids = await feed("nearby");
  expect(ids.includes(pn.id) && !ids.includes(pfar.id) && !ids.includes(mine.id), "nearby picked the wrong posts");
});

await check("ranking weights are settings with ranges (admins change them on the panel)", async () => {
  await asOwner();
  const n = (await db.query(`select count(*)::int n from horsegpt.system_settings where key like 'social_rank_%' and min_value is not null and max_value is not null`)).rows[0].n;
  expect(n >= 9, `only ${n} ranking settings`);
});

await finish();
