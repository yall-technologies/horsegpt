// Corral W15 (Phase 3 Track A), SO-15: search matches every word, ranks people I know first, and shows as many
// results as the admin setting says. Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_search.mjs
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
const slug = () => "sample-" + randomUUID().slice(0, 8);
const newPage = () => one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Farm') returning id`, [slug()]);
const tok = () => "q" + randomUUID().replace(/-/g, "").slice(0, 8);
const search = (q) => db.query(`select user_id from horsegpt.member_search_handles($1, 50)`, [q]).then((r) => r.rows.map((x) => x.user_id));

await check("every word must match, in any order; a stray word finds nobody", async () => {
  const a = tok(), b = tok();
  const T = await member({ first_name: a, last_name: b });
  const Me = await member();
  await as("authenticated", Me);
  expect((await search(`${b} ${a}`)).includes(T), "two words in the other order missed");
  expect((await search(`${a}`)).includes(T), "one word missed");
  expect((await search(`${a} nosuchword`)).length === 0, "a stray word still found people");
});

await check("people I know come first: connected or followed before strangers", async () => {
  const shared = tok();
  const S = await member({ first_name: "Aaron", last_name: shared });
  const F = await member({ first_name: "Zoe", last_name: shared });
  const Me = await member();
  await as("authenticated", Me);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [F]);
  const ids = await search(shared);
  expect(ids[0] === F && ids[1] === S, `order was ${ids.map((x) => (x === F ? "F" : x === S ? "S" : "?")).join(",")}`);
});

await check("how many results comes from the admin setting", async () => {
  const shared = tok();
  for (let i = 0; i < 6; i++) await member({ first_name: "Sample", last_name: shared });
  const Me = await member();
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '5'::jsonb where key = 'social_search_results'`);
  try {
    await as("authenticated", Me);
    const n = (await search(shared)).length;
    expect(n === 5, `setting 5 gave ${n}`);
  } finally {
    await asOwner();
    await db.query(`update horsegpt.system_settings set value = '20'::jsonb where key = 'social_search_results'`);
  }
});

await check("pages: every word matches name or town; pages I follow come first", async () => {
  const shared = tok();
  const O = await member(), Me = await member();
  await as("authenticated", O);
  const p1 = await one(`insert into horsegpt.profiles (kind, slug, name, city) values ('farm', $1, $2, 'Sampleton') returning id`, ["s-" + tok(), `Alpha ${shared}`]);
  const p2 = await one(`insert into horsegpt.profiles (kind, slug, name, city) values ('farm', $1, $2, 'Sampleton') returning id`, ["s-" + tok(), `Beta ${shared}`]);
  await as("authenticated", Me);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [p2.id]);
  const rows = (await db.query(`select id from horsegpt.page_search($1)`, [`${shared} sampleton`])).rows.map((x) => x.id);
  expect(rows[0] === p2.id && rows[1] === p1.id, `pages order ${rows.length}`);
  const none = (await db.query(`select id from horsegpt.page_search($1)`, [`${shared} nosuchword`])).rows;
  expect(none.length === 0, "a stray word still found pages");
});

await finish();
