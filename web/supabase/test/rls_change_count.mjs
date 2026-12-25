// Admins can read how many database changes are in; members and visitors can't (migration 20261223086800).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_change_count.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/wave4-helpers.mjs";

const COUNT = `select horsegpt.admin_change_count() n`;

await check("an admin reads the real count, and a missing list is not a zero", async () => {
  const boss = await member();
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [boss]);
  const { there } = await one(`select to_regclass('supabase_migrations.schema_migrations') is not null there`);
  if (!there) {
    await as("authenticated", boss);
    assert((await one(COUNT)).n === null, "said a number with no list to count");
    await asOwner();
    await db.query(`create schema if not exists supabase_migrations`);
    await db.query(`create table supabase_migrations.schema_migrations (version text primary key)`);
    await db.query(`insert into supabase_migrations.schema_migrations values ('1'), ('2')`);
  }
  const real = await one(`select count(*)::int n from supabase_migrations.schema_migrations`);
  await as("authenticated", boss);
  assert((await one(COUNT)).n === real.n, "not the list's own count");
});

await check("members and visitors can't", async () => {
  await as("authenticated", await member());
  await mustFail(COUNT, [], /admins only/);
  await as("anon");
  await mustFail(COUNT, [], /permission denied/);
});

await finish();
