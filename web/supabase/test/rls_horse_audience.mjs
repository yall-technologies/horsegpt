// Step E0, public by default (Kinnon, Dec 19): horses and pages carry an audience that allows Public. The old
// visibility column (members / team / private) stays and is kept in step. Run AS the signed-in role; each check rolls back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_audience.mjs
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
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
const slug = () => "sample-" + randomUUID().slice(0, 8);
const newHorse = (name) => one(`insert into horsegpt.animals (name) values ($1) returning id, audience, visibility`, [name]);
const newPage = () => one(`insert into horsegpt.profiles (kind, slug, name) values ('person', $1, 'Sample Person') returning id, audience, visibility`, [slug()]);
const horse = (id) => one(`select audience, visibility from horsegpt.animals where id = $1`, [id]);

await check("a new horse and a new page save as Public, not members (the default is Public)", async () => {
  const O = await member();
  await as("authenticated", O);
  const h = await newHorse("SAMPLE OPEN GATE");
  const p = await newPage();
  expect(h.audience === "public" && p.audience === "public", `audience ${h.audience}/${p.audience}`);
  expect(h.visibility === "members" && p.visibility === "members", `old column ${h.visibility}/${p.visibility}`);
});

await check("the owner picks Public, Members, Team or Only me and it saves as picked; old column follows", async () => {
  const O = await member();
  await as("authenticated", O);
  const h = await newHorse("SAMPLE PICKER");
  const want = { members: "members", team: "team", owner: "private", public: "members" };
  for (const [aud, vis] of Object.entries(want)) {
    await db.query(`update horsegpt.animals set audience = $2 where id = $1`, [h.id, aud]);
    const r = await horse(h.id);
    expect(r.audience === aud && r.visibility === vis, `${aud}: got ${r.audience}/${r.visibility}`);
  }
});

await check("old code writing visibility still works: private means Only me, members keeps Public", async () => {
  const O = await member();
  await as("authenticated", O);
  const h = await newHorse("SAMPLE OLD FORM");
  await db.query(`update horsegpt.animals set visibility = 'members', name = 'SAMPLE OLD FORM 2' where id = $1`, [h.id]);
  expect((await horse(h.id)).audience === "public", "members turned Public into something else");
  await db.query(`update horsegpt.animals set visibility = 'private' where id = $1`, [h.id]);
  expect((await horse(h.id)).audience === "owner", "private did not become Only me");
  await db.query(`update horsegpt.animals set visibility = 'members' where id = $1`, [h.id]);
  expect((await horse(h.id)).audience === "public", "members did not widen back to Public");
  const t = await one(`insert into horsegpt.animals (name, visibility) values ('SAMPLE TEAM ONLY', 'team') returning audience, visibility`);
  expect(t.audience === "team" && t.visibility === "team", `explicit team on insert: ${t.audience}/${t.visibility}`);
});

await check("Public horses and pages are readable by another member; Only me is not", async () => {
  const O = await member(), X = await member();
  await as("authenticated", O);
  const h = await newHorse("SAMPLE SEEN");
  const hidden = await newHorse("SAMPLE UNSEEN");
  await db.query(`update horsegpt.animals set audience = 'owner' where id = $1`, [hidden.id]);
  await as("authenticated", X);
  const seen = await one(`select count(*)::int n from horsegpt.animals where id = any($1)`, [[h.id, hidden.id]]);
  expect(seen.n === 1, `stranger member sees ${seen.n} of the 2 horses`);
  expect((await one(`select audience from horsegpt.animals where id = $1`, [h.id])).audience === "public", "audience not readable");
});

await check("admin default for new horses decides the starting audience (logged); bad values refused", async () => {
  const AD = await admin(), O = await member();
  await as("authenticated", AD);
  await db.query(`select horsegpt.admin_set_visibility_default('new_horse', 'members', 'Trying a members default')`);
  await as("authenticated", O);
  const h = await newHorse("SAMPLE MEMBERS START");
  expect(h.audience === "members" && h.visibility === "members", `got ${h.audience}/${h.visibility}`);
  await mustFail(`update horsegpt.animals set audience = 'everyone' where id = $1`, [h.id], /audience_check/);
  await asOwner();
  const logged = await one(`select count(*)::int n from horsegpt.audit_log where action = 'visibility.default' and actor = $1`, [AD]);
  expect(logged.n === 1, "admin change not logged");
});

await check("a visitor who is not signed in reads Public horses and pages, never team, only-me, hidden or a minor's", async () => {
  const O = await member(), teen = await member({ is_18_plus: false, age_group: "13_17" });
  await as("authenticated", O);
  const open = await newHorse("SAMPLE FOR ALL");
  const team = await newHorse("SAMPLE TEAM HORSE");
  await db.query(`update horsegpt.animals set audience = 'team' where id = $1`, [team.id]);
  const page = await newPage();
  await as("authenticated", teen);
  const young = await newHorse("SAMPLE TEEN HORSE");
  await as("authenticated", O);
  const gone = await newHorse("SAMPLE HIDDEN");
  const AD = await member();
  await asOwner(); // the hide path the admin tools use (horsegpt.allow_hide)
  await db.query(`select set_config('horsegpt.allow_hide', 'on', true)`);
  const hid = await db.query(`update horsegpt.animals set hidden_at = now(), hidden_by = $2 where id = $1 returning id`, [gone.id, AD]);
  expect(hid.rows.length === 1, "could not hide the sample horse");
  await as("anon", null);
  const seen = (await db.query(`select id from horsegpt.animals where id = any($1)`, [[open.id, team.id, young.id, gone.id]])).rows.map((r) => r.id);
  expect(seen.length === 1 && seen[0] === open.id, `visitor sees ${seen.length} horses: team ${seen.includes(team.id)} teen ${seen.includes(young.id)} hidden ${seen.includes(gone.id)}`);
  expect((await one(`select count(*)::int n from horsegpt.profiles where id = $1`, [page.id])).n === 1, "visitor can't read a Public page");
  await mustFail(`select lives_at_text from horsegpt.animals where id = $1`, [open.id], /permission denied/);
  await mustFail(`update horsegpt.animals set name = 'X' where id = $1`, [open.id], /permission denied/);
});

await check("a visitor sees a Public horse's place through the owner's switch, and not once the owner narrows it", async () => {
  const O = await member();
  await as("authenticated", O);
  const h = await newHorse("SAMPLE PLACED");
  await db.query(`update horsegpt.animals set lives_at_text = 'North pasture' where id = $1`, [h.id]);
  await as("anon", null);
  expect((await one(`select max(place_text) t from horsegpt.horse_place($1)`, [h.id])).t === "North pasture", "visitor can't see a Public place");
  await as("authenticated", O);
  await db.query(`select horsegpt.horse_set_field_audience($1, 'place', 'members')`, [h.id]);
  await as("anon", null);
  expect((await one(`select count(*)::int n from horsegpt.horse_place($1)`, [h.id])).n === 0, "visitor still sees a members-only place");
});

await finish();
