// The graph walk and "Ask This Stallion" need a signed-in member (migration 20261223082000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_signed_out_functions.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member } from "./harness/profiles_social-helpers.mjs";

await check("graph walk: signed out is refused, a member can call it", async () => {
  await asOwner();
  const rider = await member();
  const walk = `select * from horsegpt.graph_traverse($1, null, null, 20)`;
  await as("anon", null);
  await mustFail(walk, [rider], /permission denied/);
  await as("authenticated", rider);
  await db.query(walk, [rider]);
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
