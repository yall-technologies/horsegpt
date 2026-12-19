// My Horses W13 (20261219150000_horsegpt_my_horses_list_speed.sql): the faster list read lists exactly what the old
// one did, with the same role: my own horses, horses tied to me or to a page I own (active, not past its end date), nothing else.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_list.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
async function horse(owner) {
  await as("authenticated", owner);
  return (await one(`insert into horsegpt.animals (name) values ('Test List Horse') returning id`)).id;
}
const rowsOf = async (who) => { await as("authenticated", who); return (await db.query(`select id, my_role from horsegpt.my_horses()`)).rows; };
const listed = async (who) => (await rowsOf(who)).map((r) => r.id);
const tie = (h, cols, vals) => db.query(`insert into horsegpt.animal_ties (animal_id, ${cols}, role, status) values ($1, ${vals.map((_, i) => `$${i + 2}`).join(", ")}, 'trainer', 'active')`, [h, ...vals]);

await check("list: own, tied to me, tied to my page; not ended, not someone else's", async () => {
  const [a, b, c, d] = [await member(), await member(), await member(), await member()];
  const [mine, tied, paged, ended, other] = [await horse(a), await horse(b), await horse(b), await horse(b), await horse(d)];
  await as("authenticated", a);
  const page = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample List Barn') returning id`, [`sample-${randomUUID().slice(0, 8)}`])).id;
  await asOwner();
  await tie(tied, "party_user_id", [a]);
  await tie(paged, "party_profile_id", [page]);
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, status, end_date) values ($1, $2, 'trainer', 'active', current_date - 1)`, [ended, a]);
  await tie(other, "party_user_id", [c]);
  const got = await listed(a);
  const want = [mine, tied, paged];
  assert(got.length === want.length && want.every((h) => got.includes(h)), `listed ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
  const roles = Object.fromEntries((await rowsOf(a)).map((r) => [r.id, r.my_role]));
  assert(roles[mine] === "owner" && roles[tied] === "trainer", `roles wrong ${JSON.stringify(roles)}`);
  assert(!(await listed(c)).includes(mine) && (await listed(c)).includes(other), "c sees wrong horses");
});

await finish();
