// Corral W19 (Phase 3 Track A), SO-26: a good review becomes a post only with the reviewer's OK.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_review_posts.mjs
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
const review = async (seller, reviewer, rating, text = "Great horse, honest seller") => {
  await asOwner();
  return (await one(`insert into horsegpt.seller_reviews (seller_id, reviewer_id, rating, body) values ($1, $2, $3, $4) returning id`, [seller, reviewer, rating, text])).id;
};
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };

await check("seller asks, reviewer says yes: the seller's post quotes the review and tags the reviewer", async () => {
  const S = await member(), R = await member();
  const id = await review(S, R, 5);
  await as("authenticated", S);
  const st = await one(`select horsegpt.review_share_request($1) s`, [id]);
  expect(st.s === "pending", `status ${st.s}`);
  await as("authenticated", R);
  const waiting = (await db.query(`select review_id from horsegpt.my_review_requests()`)).rows;
  expect(waiting.length === 1 && waiting[0].review_id === id, "reviewer does not see the request");
  const p = await one(`select horsegpt.review_share_answer($1, true) id`, [id]);
  await asOwner();
  const post = await one(`select author, body, audience from horsegpt.posts where id = $1`, [p.id]);
  expect(post.author === S && /Great horse/.test(post.body) && post.audience === "everyone", JSON.stringify(post));
  const tag = await one(`select count(*)::int n from horsegpt.post_tags where post_id = $1 and tag_kind = 'member' and tag_id = $2`, [p.id, R]);
  expect(tag.n === 1, "reviewer not tagged");
});

await check("no post without the reviewer's yes; a no leaves nothing", async () => {
  const S = await member(), R = await member();
  const id = await review(S, R, 5, "Declined sample");
  await as("authenticated", S); await db.query(`select horsegpt.review_share_request($1)`, [id]);
  await asOwner();
  let n = (await one(`select count(*)::int n from horsegpt.posts where body like '%Declined sample%'`)).n;
  expect(n === 0, "post went up before the yes");
  await as("authenticated", S);
  await mustFail(`select horsegpt.review_share_answer($1, true)`, [id], /HG_NOT_YOURS/);
  await as("authenticated", R); await db.query(`select horsegpt.review_share_answer($1, false)`, [id]);
  await asOwner();
  n = (await one(`select count(*)::int n from horsegpt.posts where body like '%Declined sample%'`)).n;
  expect(n === 0, "post went up after a no");
});

await check("only the reviewed member asks, only for a good rating, only with the switch on", async () => {
  const S = await member(), R = await member(), X = await member();
  const low = await review(S, R, 2);
  const good = await review(S, R, 5);
  await as("authenticated", X);
  await mustFail(`select horsegpt.review_share_request($1)`, [good], /HG_NOT_YOURS/);
  await as("authenticated", S);
  await mustFail(`select horsegpt.review_share_request($1)`, [low], /HG_LOW_RATING/);
  await flag("social_review_posts", false);
  try {
    await as("authenticated", S);
    await mustFail(`select horsegpt.review_share_request($1)`, [good], /HG_OFF/);
  } finally { await flag("social_review_posts", true); }
});

await finish();
