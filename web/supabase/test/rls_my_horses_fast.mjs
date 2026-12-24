// my_horses() (migration 20261224185000) still gives exactly your horses: owned, shared with you, or shared with your page;
// never a pending, ended or someone else's horse.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_fast.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function member() {
  const email = `${randomUUID()}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}

let bad = 0;
await db.query("begin");
try {
  const [me, other] = [await member(), await member()];
  const horse = async (name, owner, visibility = "members") => (await one(`insert into horsegpt.animals (name, owner_id, visibility) values ($1, $2, $3) returning id`, [name, owner, visibility])).id;
  const page = (await one(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Farm', 'sample-farm-fast') returning id`, [me])).id;
  await horse("Owned", me, "private");
  const tie = async (name, extra, visibility) => {
    const t = { party_user_id: null, party_profile_id: null, status: "active", end_date: null, ...extra };
    const id = await horse(name, other, visibility);
    await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, party_profile_id, role, status, end_date) values ($1, $2, $3, 'rider', $4, $5)`, [id, t.party_user_id, t.party_profile_id, t.status, t.end_date]);
    return id;
  };
  await tie("Shared with me", { party_user_id: me }, "team");
  await tie("Shared with my page", { party_profile_id: page });
  await tie("Asked, not answered", { party_user_id: me, status: "pending" });
  await tie("Over", { party_user_id: me, end_date: "2020-01-01" });
  await tie("Hidden from me", { party_user_id: me }, "private");
  await horse("Someone else's", other);
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: me, role: "authenticated" })]);
  await db.query("set local role authenticated");
  const got = (await db.query(`select name, my_role from horsegpt.my_horses()`)).rows.map((r) => `${r.name}:${r.my_role ?? ""}`).join(" | ");
  const want = "Owned:owner | Shared with me:rider | Shared with my page:";
  bad = got === want ? 0 : 1;
  console.log(bad ? `FAIL - got ${got}` : "ok   - only my own, shared and page horses, in name order");
} catch (e) { bad = 1; console.log("FAIL -", e.message); } finally { await db.query("rollback"); }
await db.end();
console.log(`\n${1 - bad} passed, ${bad} failed`);
process.exit(bad);
