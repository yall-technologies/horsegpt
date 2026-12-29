// Short links and post tags never give away or link to a record the person can't see (migration 20261223087500).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_short_links_and_tags.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, birthDate } from "./harness/profiles_social-helpers.mjs";

const teenAccount = () => member({ is_18_plus: false, birth_date: birthDate(15) });
const thingOf = async (user) => {
  await asOwner();
  return (await one(`select thing_uuid from ident.things where owner_user_id = $1 and entity_type = 'person' limit 1`, [user])).thing_uuid;
};
async function named(user) {
  const thing = await thingOf(user);
  await db.query(`update core.slug_history set is_current = false where thing_uuid = $1`, [thing]);
  // Read back, because a teen's short name is swapped for a random one as it is saved.
  const { slug } = (await db.query(`insert into core.slug_history (thing_uuid, namespace, slug, is_current) values ($1, 'person', $2, true) returning slug`,
    [thing, `sample-${randomUUID().slice(0, 8)}`])).rows[0];
  return { thing, slug };
}
const LIST = `select count(*) n from core.slug_history where slug = $1`;
const links = async ({ thing, slug }) => [
  await count(`select count(*) n from horsegpt.resolve_uuid_permalink($1)`, [thing]),
  await count(`select count(*) n from horsegpt.resolve_canonical_slug('person', $1)`, [slug]),
].join();
const found = async (link) => [await links(link), await count(LIST, [link.slug])].join();
const post = `select horsegpt.corral_create_post_as_page('Hello', 'none', null, null, null, null, $1::uuid[]) id`;

await check("a teen's short name and ID: nothing signed out or to another member; the teen still finds their own", async () => {
  await asOwner();
  const [teen, rider] = [await teenAccount(), await member()];
  const teenLink = await named(teen);
  await as("anon", null);
  assert(await links(teenLink) === "0,0", "given away signed out");
  await mustFail(LIST, [teenLink.slug], /permission denied/); // signed out, nobody reads the list itself
  await as("authenticated", rider);
  assert(await found(teenLink) === "0,0,0", "given away to a member");
  await as("authenticated", teen);
  assert(await found(teenLink) === "1,1,1", "the teen lost their own link");
});

await check("a public record's short link still works signed out", async () => {
  await asOwner();
  const [link, rider] = [await named(await member()), await member()];
  await db.query(`update ident.things set visibility = 'public' where thing_uuid = $1`, [link.thing]);
  await as("anon", null);
  assert(await links(link) === "1,1", "a public link broke");
  await as("authenticated", rider);
  assert(await found(link) === "1,1,1", "a public link broke for a member");
});

const horseLinks = async (horse, slug) => [
  await count(`select count(*) n from horsegpt.resolve_uuid_permalink($1)`, [horse]),
  await count(`select count(*) n from horsegpt.resolve_canonical_slug('horse', $1)`, [slug]), await count(LIST, [slug])].join();
await check("a horse's short name follows who may see the horse, each time the owner changes it", async () => {
  await asOwner();
  const [owner, rider] = [await member(), await member()], slug = `sample-horse-${randomUUID().slice(0, 8)}`;
  const { id } = await one(`insert into horsegpt.animals (owner_id, name, audience) values ($1, 'Sample Follows', 'members') returning id`, [owner]);
  await db.query(`update core.slug_history set is_current = false where thing_uuid = $1`, [id]);
  await db.query(`insert into core.slug_history (thing_uuid, namespace, slug, is_current) values ($1, 'horse', $2, true)`, [id, slug]);
  for (const [audience, theirs] of [["members", "1,1,1"], ["owner", "0,0,0"], ["members", "1,1,1"], ["team", "0,0,0"]]) {
    await as("authenticated", owner);
    await db.query(`update horsegpt.animals set audience = $2 where id = $1`, [id, audience]);
    assert(await horseLinks(id, slug) === "1,1,1", `the owner lost it at ${audience}`);
    await as("authenticated", rider);
    assert(await horseLinks(id, slug) === theirs, `wrong for a member at ${audience}`);
  }
});

await check("tags: a visible record works; a teen's, a made-up one and a blocked member's are refused", async () => {
  await asOwner();
  const [rider, friend, teen] = [await member(), await member(), await teenAccount()];
  const [friendThing, teenThing] = [await thingOf(friend), await thingOf(teen)];
  await db.query(`update ident.things set visibility = 'members' where thing_uuid = $1`, [friendThing]);
  await as("authenticated", rider);
  const { id } = await one(post, [[friendThing, friendThing]]);
  await mustFail(post, [[teenThing]], /HG_TAG_NOT_ALLOWED/);
  await mustFail(post, [[randomUUID()]], /HG_TAG_NOT_ALLOWED/);
  await as("authenticated", friend);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [rider]);
  await as("authenticated", rider);
  await mustFail(post, [[friendThing]], /HG_TAG_NOT_ALLOWED/);
  await asOwner();
  assert(await count(`select count(*) n from core.graph_edges where from_uuid = $1 and relation_type = 'tagged_in'`, [id]) === 1, "wrong number of links");
});

await check("tags stop at the Admin number", async () => {
  await asOwner();
  const rider = await member();
  await db.query(`update horsegpt.system_settings set value = '1'::jsonb where key = 'post_tags_max'`);
  await as("authenticated", rider);
  await mustFail(post, [[randomUUID(), randomUUID()]], /HG_TOO_MANY_TAGS/);
});

await finish();
