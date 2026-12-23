// The graph walk and "Ask This Stallion" need a signed-in member and respect who can see what (migration 20261223082000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_signed_out_functions.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, admin } from "./harness/profiles_social-helpers.mjs";

const walk = `select * from horsegpt.graph_traverse($1, null, null, 20)`;
const edge = (from, to, scope) => db.query(
  `insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
   values ($1, 'animal', 'owned_by', $2, 'person', 'verified', $3)`, [from, to, scope]);

await check("graph walk: signed out is refused; a member sees members links only; hidden links end the walk; admin sees all", async () => {
  await asOwner();
  const [rider, boss, a, b, c, d] = [await member(), await admin(), ...Array.from({ length: 4 }, () => randomUUID())];
  await edge(a, b, "members");
  await edge(b, c, "owner_only");
  await edge(c, d, "members");
  await as("anon", null);
  await mustFail(walk, [a], /permission denied/);
  await as("authenticated", rider);
  const seen = (await db.query(walk, [a])).rows;
  assert(seen.length === 1 && seen[0].to_uuid === b, `member walked ${seen.length} links`);
  await as("authenticated", boss);
  assert((await db.query(walk, [a])).rowCount === 3, "admin can't see the whole path");
});

await check("Ask This Stallion: signed out refused; members ask published sites only; a blocked member can't ask", async () => {
  await asOwner();
  const [owner, rider] = [await member(), await member()];
  const site = async (published) => (await one(
    `insert into horsegpt.yallsify_sites (owner_id, slug, title, published) values ($1, $2, 'Sample Ranch', $3) returning id`,
    [owner, `s-${randomUUID().slice(0, 8)}`, published])).id;
  const [open, draft] = [await site(true), await site(false)];
  const ask = `select horsegpt.yallsify_ask($1, 'What is the stud fee?')`;
  await as("anon", null);
  await mustFail(ask, [open], /permission denied/);
  await as("authenticated", rider);
  await db.query(ask, [open]);
  await mustFail(ask, [draft], /HG_NOT_FOUND/);
  await as("authenticated", owner);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [rider]);
  await as("authenticated", rider);
  await mustFail(ask, [open], /HG_NOT_FOUND/);
  await asOwner();
  assert(await count(`select count(*) n from horsegpt.yallsify_questions where site_id = any($1)`, [[open, draft]]) === 1, "wrong number of questions saved");
});

await finish();
