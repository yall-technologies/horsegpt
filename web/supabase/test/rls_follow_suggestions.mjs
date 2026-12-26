// Who Find people offers before a name is typed (migration 20261224199100_horsegpt_follow_suggestions.sql). Run AS the signed-in role.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_follow_suggestions.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, birthDate, page } from "./harness/profiles_social-helpers.mjs";

const follow = async (from, to, extra = {}) => {
  await asOwner();
  await db.query(`insert into horsegpt.follows (follower, target_kind, target_id, is_private) values ($1, $2, $3, $4)`,
    [from, extra.kind ?? "member", to, extra.hidden ?? false]);
};
const unfollowAll = async () => { await asOwner(); await db.query("delete from horsegpt.follows"); };
const offered = async (uid) => {
  await as("authenticated", uid);
  const { rows } = await db.query("select * from horsegpt.follow_suggestions()");
  await asOwner();
  return rows;
};
const childPage = async (owner) => {
  await asOwner();
  return (await one(`insert into horsegpt.profiles (owner_id, kind, slug, name, is_minor) values ($1, 'rider', $2, 'A. B.', true) returning id`,
    [owner, `rider-${owner.slice(0, 8)}`])).id;
};

await check("offers who follows me first, then who most of the people I follow also follow", async () => {
  const [me, a, b, fan, one1, two] = [await member(), await member(), await member(), await member(), await member(), await member()];
  await unfollowAll();
  for (const [x, y] of [[me, a], [me, b], [a, one1], [a, two], [b, two], [fan, me]]) await follow(x, y);
  const rows = await offered(me);
  assert(JSON.stringify(rows.map((r) => r.id)) === JSON.stringify([fan, two, one1]), `wrong order: ${JSON.stringify(rows)}`);
  assert(rows[0].follows_you && Number(rows[1].shared) === 2 && Number(rows[2].shared) === 1, "wrong reasons");
});

await check("offers a page that people I follow also follow, never my own or a rider page of a child", async () => {
  const [me, a, owner] = [await member(), await member(), await member()];
  await unfollowAll();
  const [good, mine, child] = [await page(owner), await page(me), await childPage(owner)];
  await follow(me, a);
  for (const p of [good, mine, child]) await follow(a, p, { kind: "profile" });
  const rows = await offered(me);
  assert(rows.length === 1 && rows[0].id === good && rows[0].slug, JSON.stringify(rows));
});

await check("a private follow is never given away", async () => {
  const [me, a, secret, shy] = [await member(), await member(), await member(), await member()];
  await unfollowAll();
  await follow(me, a);
  await follow(a, secret, { hidden: true });
  await follow(shy, me, { hidden: true });
  assert((await offered(me)).length === 0, "a private follow showed");
});

await check("leaves out blocked and muted members and people I already follow", async () => {
  const [me, a, blocked, blocker, muted] = [await member(), await member(), await member(), await member(), await member()];
  await unfollowAll();
  for (const [x, y] of [[me, a], [a, me], [a, blocked], [a, blocker], [a, muted]]) await follow(x, y);
  await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2), ($3, $1)", [me, blocked, blocker]);
  await db.query("insert into horsegpt.mutes (muter, target_kind, target_id) values ($1, 'member', $2)", [me, muted]);
  assert((await offered(me)).length === 0, "someone was offered");
});

await check("a rider under 18 is offered only to someone connected, and their follows stay out", async () => {
  const [me, a, teen, friend] = [await member(), await member(), await member({ is_18_plus: false, birth_date: birthDate(15) }), await member()];
  await unfollowAll();
  await follow(me, a);
  await follow(a, teen);
  assert((await offered(me)).length === 0, "a teen was offered to a stranger");
  await follow(me, teen);
  await follow(teen, friend);
  assert((await offered(me)).every((r) => r.id !== friend), "a teen's follows were given away");
});

await check("the Admin number sets how many, and a signed-out visitor can't ask", async () => {
  const [me, a, b] = [await member(), await member(), await member()];
  await unfollowAll();
  await follow(a, me);
  await follow(b, me);
  await db.query("update horsegpt.system_settings set value = '1'::jsonb where key = 'follow_suggestions_shown'");
  assert((await offered(me)).length === 1, "the number was ignored");
  await as("anon", null);
  await mustFail("select * from horsegpt.follow_suggestions()", [], /permission denied/);
  await asOwner();
});

await finish();
