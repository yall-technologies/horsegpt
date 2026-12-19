// Corral W32 (Phase 3 Track A), S17: friends, Inner Circle, lists, and who sees friends-only and list posts.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_friends_lists.mjs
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
const feed = async (scope, ref = null) => (await db.query(`select id from horsegpt.social_posts($1, null, 100, $2)`, [scope, ref])).rows.map((r) => r.id);
const sees = async (id) => (await feed("post", id)).includes(id);
async function friends(a, b) {
  await as("authenticated", a);
  const f = await one(`insert into horsegpt.friendships (addressee) values ($1) returning id`, [b]);
  await as("authenticated", b);
  await db.query(`update horsegpt.friendships set status = 'accepted' where id = $1`, [f.id]);
}

await check("friend requests: only the other person accepts; the Admin switch stops new ones", async () => {
  const A = await member(), B = await member(), C = await member();
  await as("authenticated", A);
  const f = await one(`insert into horsegpt.friendships (addressee, status) values ($1, 'accepted') returning id, status`, [B]);
  expect(f.status === "pending", "request skipped pending");
  const n = await db.query(`update horsegpt.friendships set status = 'accepted' where id = $1`, [f.id]);
  expect(n.rowCount === 0, "requester accepted own request");
  await as("authenticated", C);
  expect((await one(`select count(*)::int n from horsegpt.friendships`)).n === 0, "stranger sees requests");
  await as("authenticated", B);
  await mustFail(`insert into horsegpt.friendships (addressee) values ($1)`, [A], /duplicate key/);
  await db.query(`update horsegpt.friendships set status = 'accepted' where id = $1`, [f.id]);
  expect((await one(`select horsegpt.are_friends($1, $2) ok`, [A, B])).ok, "not friends after accept");
  await flag("social_friends", false);
  try {
    await as("authenticated", C);
    await mustFail(`insert into horsegpt.friendships (addressee) values ($1)`, [A], /HG_OFF/);
  } finally { await flag("social_friends", true); }
});

await check("friends-only posts: the poster and friends see them; followers and strangers don't, in feed, table and comments", async () => {
  const A = await member(), F = await member(), S = await member();
  await friends(A, F);
  await as("authenticated", A);
  const p = await one(`insert into horsegpt.posts (body, friends_only) values ('Friends only ride', true) returning id`);
  expect(await sees(p.id), "poster lost own post");
  await as("authenticated", F);
  expect(await sees(p.id) && (await feed("friends")).includes(p.id), "friend can't see");
  await db.query(`insert into horsegpt.post_comments (post_id, body) values ($1, 'Nice')`, [p.id]);
  await as("authenticated", S);
  expect(!(await sees(p.id)) && !(await feed("everyone")).includes(p.id), "stranger sees friends-only post");
  expect((await one(`select count(*)::int n from horsegpt.posts where id = $1`, [p.id])).n === 0, "table read leaks it");
  await mustFail(`insert into horsegpt.post_comments (post_id, body) values ($1, 'hi')`, [p.id], /row-level security/);
});

await check("list posts: only people on the poster's list see them; lists are private; only own lists can be used", async () => {
  const A = await member(), On = await member(), Off = await member();
  await as("authenticated", A);
  const l = await one(`insert into horsegpt.member_lists (kind, name) values ('inner_circle', 'Inner Circle') returning id`);
  await mustFail(`insert into horsegpt.member_lists (kind, name) values ('inner_circle', 'Second')`, [], /duplicate key/);
  await db.query(`insert into horsegpt.list_members (list_id, member) values ($1, $2)`, [l.id, On]);
  const p = await one(`insert into horsegpt.posts (body, share_list) values ('Circle news', $1) returning id`, [l.id]);
  await as("authenticated", On);
  expect(await sees(p.id), "list member can't see");
  expect((await one(`select count(*)::int n from horsegpt.member_lists`)).n === 0, "lists leak to members on them");
  await mustFail(`insert into horsegpt.posts (body, share_list) values ('steal', $1)`, [l.id], /HG_NOT_YOURS/);
  await as("authenticated", Off);
  expect(!(await sees(p.id)), "off-list member sees list post");
});

await check("feed views: favorites and one list show only their people", async () => {
  const A = await member(), X = await member(), Y = await member();
  await as("authenticated", X);
  const px = await one(`insert into horsegpt.posts (body) values ('From X') returning id`);
  await as("authenticated", Y);
  const py = await one(`insert into horsegpt.posts (body) values ('From Y') returning id`);
  await as("authenticated", A);
  const fav = await one(`insert into horsegpt.member_lists (kind, name) values ('favorites', 'Favorites') returning id`);
  const cus = await one(`insert into horsegpt.member_lists (name) values ('Barn friends') returning id`);
  await db.query(`insert into horsegpt.list_members (list_id, member) values ($1, $2), ($3, $4)`, [fav.id, X, cus.id, Y]);
  const f = await feed("favorites"), c = await feed("list", cus.id);
  expect(f.includes(px.id) && !f.includes(py.id) && c.includes(py.id) && !c.includes(px.id), `favorites ${f} list ${c}`);
  await as("authenticated", X);
  expect((await feed("list", cus.id)).length === 0, "someone else's list works as a feed");
});

await finish();
