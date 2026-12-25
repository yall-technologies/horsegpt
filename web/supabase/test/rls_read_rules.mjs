// Read rules of 20261223086700: who may read each of the two tables.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_read_rules.mjs
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { admin, member } from "./harness/profiles_social-helpers.mjs";

const count = async (sql, params = []) => Number((await db.query(sql, params)).rows[0].n);
const is = (got, want, what) => { if (got !== want) throw new Error(`${what}: ${got}, expected ${want}`); };

await check("ai_specialists: a member and an admin", async () => {
  const uid = await member();
  await asOwner();
  const all = await count("select count(*) n from horsegpt.ai_specialists");
  await as("authenticated", uid);
  is(await count("select count(*) n from horsegpt.ai_specialists"), 0, "a member");
  await asOwner();
  await as("authenticated", await admin());
  is(await count("select count(*) n from horsegpt.ai_specialists"), all, "an admin");
});

await check("paper_field_maps: the owner, another member and an admin", async () => {
  const owner = await member();
  const other = await member();
  await asOwner();
  const horse = (await db.query("insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Noble Grove') returning id", [owner])).rows[0].id;
  await db.query("insert into horsegpt.paper_field_maps (animal_id, field_key, quote) values ($1, 'sire', 'Sample line')", [horse]);
  const mine = "select count(*) n from horsegpt.paper_field_maps where animal_id = $1";
  await as("authenticated", owner);
  is(await count(mine, [horse]), 1, "the owner");
  await as("authenticated", other);
  is(await count(mine, [horse]), 0, "another member");
});
await finish();
