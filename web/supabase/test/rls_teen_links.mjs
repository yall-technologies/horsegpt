// A link never carries a name when the page, event, course or listing belongs to a member aged 13 to 17 (migration 20261226155800).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_teen_links.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function as(uid) {
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
  await db.query("set local role authenticated");
}
const yearsAgo = (n) => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return d.toISOString().slice(0, 10); };
async function member(extra = { is_18_plus: true }) {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Testa", last_name: "Sample", residence_state: "UT", ...extra }]);
  return id;
}
async function teen() {
  const id = await member({ is_18_plus: false, age_group: "13_17", birth_date: yearsAgo(15) });
  assert((await one(`select horsegpt.is_minor_account($1) as y`, [id])).y, "the test teen isn't a teen account");
  return id;
}
const RANDOM = /^(page|event|course|lesson)-[0-9a-f]{12}$/;
const NAME = "Testa Sample Farm";
const NAMED = "testa-sample-farm";
const makePage = (kind = "farm", slug = NAMED) => one(`insert into horsegpt.profiles (kind, name, slug) values ($1, $2, $3) returning id, slug, name`, [kind, NAME, slug]);
const opens = async (uid, slug) => { await as(uid); return (await one(`select count(*)::int n from horsegpt.profiles where slug = $1`, [slug])).n; };
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}

for (const kind of ["farm", "business", "trainer", "event", "producer", "rider"]) {
  await check(`a teen's ${kind} page gets a random link and keeps its name on the page`, async () => {
    await as(await teen());
    const p = await makePage(kind);
    assert(RANDOM.test(p.slug), `the link is ${p.slug}`);
    assert(p.name === NAME, "the name on the page changed");
  });
}
await check("an adult's page keeps the link made from its name", async () => {
  await as(await member());
  assert((await makePage()).slug === NAMED, "an adult's link changed");
});
await check("a short name spelled only with a to f isn't taken for a random link", async () => {
  await as(await teen());
  for (const slug of ["page-abe", "rider-dee", "page-ada-bea"]) assert(RANDOM.test((await makePage("farm", slug)).slug), `${slug} was kept`);
});
await check("a teen can't put the name back in the link, and a plain edit keeps the random link", async () => {
  await as(await teen());
  const p = await makePage();
  const same = await one(`update horsegpt.profiles set about = 'Hello', slug = slug where id = $1 returning slug`, [p.id]);
  assert(same.slug === p.slug, "a plain edit changed the link");
  const back = await one(`update horsegpt.profiles set slug = $2 where id = $1 returning slug`, [p.id, `${NAMED}-two`]);
  assert(RANDOM.test(back.slug) && back.slug === p.slug, `the link is ${back.slug}`);
});
await check("an adult's page moved to a teen by staff gets a random link, and the old link opens nothing", async () => {
  const [adult, kid, staff] = [await member(), await teen(), await admin()];
  await as(adult);
  const p = await makePage();
  await as(staff);
  await db.query(`select horsegpt.admin_reassign_page($1, $2, 'test move')`, [p.id, kid]);
  await asOwner();
  const now = await one(`select slug, owner_id from horsegpt.profiles where id = $1`, [p.id]);
  assert(now.owner_id === kid, "the page didn't move");
  assert(RANDOM.test(now.slug), `the link is ${now.slug}`);
  assert(await opens(adult, NAMED) === 0, "the old link still opens");
  assert(await opens(kid, now.slug) === 1, "the new link doesn't open for its owner");
});
await check("a page moved between adults keeps its link", async () => {
  const [a, b, staff] = [await member(), await member(), await admin()];
  await as(a);
  const p = await makePage();
  await as(staff);
  await db.query(`select horsegpt.admin_reassign_page($1, $2, 'test move')`, [p.id, b]);
  await asOwner();
  assert((await one(`select slug from horsegpt.profiles where id = $1`, [p.id])).slug === NAMED, "the link changed");
});
await check("a teen's draft event and course get random links; an adult's keep theirs", async () => {
  const [kid, adult] = [await teen(), await member()];
  const ev = () => one(`insert into horsegpt.events (name, slug, starts_on) values ('Testa Sample Jackpot', 'testa-sample-jackpot', current_date + 9) returning slug`);
  const course = (uid) => one(`insert into horsegpt.learn_courses (title, author_id, topic, level) values ('Testa Sample teaches barrels', $1, 'barrel', 'beginner') returning slug`, [uid]);
  await as(kid);
  const [e, c] = [await ev(), await course(kid)];
  assert(RANDOM.test(e.slug) && RANDOM.test(c.slug), `the links are ${e.slug} and ${c.slug}`);
  await as(adult);
  assert((await ev()).slug === "testa-sample-jackpot" && (await course(adult)).slug.startsWith("testa-sample"), "an adult's link changed");
});
const NEW_LESSON = `insert into horsegpt.learn_lessons (course_id, title, body) values ($1, 'Testa Sample first ride', 'Walk, then trot.') returning id, slug`;
const newCourse = async (uid, title = "Testa Sample teaches barrels") =>
  (await one(`insert into horsegpt.learn_courses (title, author_id, topic, level) values ($2, $1, 'barrel', 'beginner') returning id`, [uid, title])).id;
await check("a lesson in a teen's course gets a random link and keeps it through a new title; an adult's follows its title", async () => {
  const [kid, adult] = [await teen(), await member()];
  const retitle = (id) => one(`update horsegpt.learn_lessons set title = 'Testa Sample two' where id = $1 returning slug, title`, [id]);
  await as(kid);
  const l = await one(NEW_LESSON, [await newCourse(kid)]);
  assert(RANDOM.test(l.slug), `the link is ${l.slug}`);
  const now = await retitle(l.id);
  assert(now.slug === l.slug && now.title === "Testa Sample two", `the link is ${now.slug}`);
  await as(adult);
  const a = await one(NEW_LESSON, [await newCourse(adult)]);
  assert(a.slug === "testa-sample-first-ride" && (await retitle(a.id)).slug === "testa-sample-two", "an adult's lesson link changed");
});
const book = (id) => one(`select h.slug from core.slug_history h join ident.things t on t.thing_uuid = h.thing_uuid where t.home_key = $1::text`, [id]);
await check("a listing a teen publishes gets a random short address; an adult's keeps its name", async () => {
  const [kid, adult] = [await teen(), await member()];
  // The app part "My pages" closes this function to members, so the test calls it as the server with the member's own sign-in.
  const publish = async (uid) => {
    await asOwner();
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid })]);
    const { id } = await one(`select horsegpt.horsepages_publish($1, 'business', 'Provo') as id`, [NAME]);
    return (await book(id)).slug;
  };
  assert(RANDOM.test(await publish(kid)), "the teen's address has the name");
  assert(await publish(adult) === NAMED, "the adult's address changed");
});
await check("a named short address stops opening when its page moves to a teen, and stays when it moves to an adult", async () => {
  const [a, b, kid, staff] = [await member(), await member(), await teen(), await admin()];
  await as(a);
  const p = await makePage();
  await asOwner();
  await db.query(`insert into core.slug_history (thing_uuid, namespace, slug, is_current) values ($1, 'page', $2, true)`, [p.id, NAMED]);
  const found = async () => { await as(b); return (await db.query(`select * from horsegpt.resolve_canonical_slug('page', $1)`, [NAMED])).rows.length; };
  assert(await found() === 1, "the address didn't open to begin with");
  const move = async (to) => { await as(staff); await db.query(`select horsegpt.admin_reassign_page($1, $2, 'test move')`, [p.id, to]); };
  await move(b);
  assert(await found() === 1, "moving to an adult closed the address");
  await move(kid);
  assert(await found() === 0, "the address still opens");
  await asOwner();
  assert(await book(p.id) === undefined, "the address is still tied to the page");
});
// One of everything with a name in its link, made while the member counts as an adult.
async function oneOfEach(uid) {
  await as(uid);
  const p = await makePage();
  const event = await one(`insert into horsegpt.events (name, slug, starts_on) values ('Testa Sample Jackpot', 'testa-sample-jackpot', current_date + 9) returning id`);
  const course = await newCourse(uid);
  const lesson = await one(NEW_LESSON, [course]);
  await asOwner();
  await db.query(`insert into core.slug_history (thing_uuid, namespace, slug, is_current) values ($1, 'page', 'testa-sample', true)`, [p.id]);
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid })]);
  const listing = (await one(`select horsegpt.horsepages_publish('Testa Sample Listing', 'business', 'Provo') as id`)).id;
  await asOwner();
  return async () => (await one(`select (select slug from horsegpt.profiles where id = $1) page, (select slug from horsegpt.events where id = $2) event,
    (select slug from horsegpt.learn_courses where id = $3) course, (select slug from horsegpt.learn_lessons where id = $4) lesson,
    (select h.slug from core.slug_history h join ident.things t using (thing_uuid) where t.home_key = $5::text and h.is_current) listing,
    (select count(*)::int from core.slug_history where thing_uuid = $1) addresses,
    (select count(*)::int from core.slug_history where slug in ('testa-sample', 'testa-sample-listing') and thing_uuid = '00000000-0000-0000-0000-000000000000') closed`,
    [p.id, event.id, course, lesson.id, listing]));
}
// The app refuses a change to a saved age, so only somebody working on the database directly can make one, with that rule switched off.
async function setAge(uid, change) {
  await asOwner();
  for (const t of ["accounts_guard", "accounts_guard_age"]) await db.query(`alter table horsegpt.accounts disable trigger ${t}`);
  await db.query(`update horsegpt.accounts set ${change} where user_id = $1`, [uid]);
  for (const t of ["accounts_guard", "accounts_guard_age"]) await db.query(`alter table horsegpt.accounts enable trigger ${t}`);
}
const allRandom = (r) => {
  for (const k of ["page", "event", "course", "lesson", "listing"]) assert(RANDOM.test(r[k]), `the ${k} link is ${r[k]}`);
  assert(r.addresses === 0 && r.closed === 2, "a named short address still belongs to the page or listing");
};
for (const [how, from, mark] of [
  // Filling in a missing age group is allowed to the server, so that one runs with every rule on.
  ["no age on file, then marked 13 to 17", "is_18_plus = null, adult_on = null, age_group = null",
    (uid) => db.query(`update horsegpt.accounts set age_group = '13_17' where user_id = $1`, [uid])],
  ["an adult corrected to 15", null, (uid) => setAge(uid, "adult_on = current_date + 1000")],
]) {
  await check(`everything a member already has gets random links when they become under 18: ${how}`, async () => {
    const uid = await member();
    if (from) await setAge(uid, from);
    const links = await oneOfEach(uid);
    assert((await links()).page === NAMED && (await links()).addresses === 1, "the start isn't named");
    await mark(uid);
    allRandom(await links());
  });
}
await check("the once-only repair gives random links to everything a teen has, twice changes nothing more, and leaves an adult alone", async () => {
  const uid = await member();
  const links = await oneOfEach(uid);
  const before = JSON.stringify(await links());
  await db.query(`select horsegpt.teen_links_fix($1)`, [uid]);
  assert(JSON.stringify(await links()) === before, "an adult's links changed");
  await db.query(`alter table horsegpt.accounts disable trigger zz_teen_age_changed`);
  await setAge(uid, "adult_on = current_date + 1000");
  assert((await links()).page === NAMED, "the start isn't named");
  await db.query(`select horsegpt.teen_links_fix($1)`, [uid]);
  const once = await links();
  allRandom(once);
  await db.query(`select horsegpt.teen_links_fix($1)`, [uid]);
  assert(JSON.stringify(await links()) === JSON.stringify(once), "a second run changed a link");
});
await check("a horse moved to a teen closes its own named address and that of a copy put together with it", async () => {
  const [adult, other, kid] = [await member(), await member(), await teen()];
  const horse = async (name) => { await as(adult); return (await one(`insert into horsegpt.animals (name, sex) values ($1, 'mare') returning id`, [name])).id; };
  const [kept, copy] = [await horse("Test Horse"), await horse("Test Horse")];
  await as(adult);
  await db.query(`select horsegpt.horse_merge($1, $2)`, [kept, copy]);
  await asOwner();
  for (const [id, slug] of [[kept, "testa-sample-mare"], [copy, "testa-sample-old-mare"]])
    await db.query(`insert into core.slug_history (thing_uuid, namespace, slug, is_current) values ($1, 'horse', $2, true)`, [id, slug]);
  const open = async () => { await asOwner(); return (await one(`select count(*)::int n from core.slug_history where thing_uuid in ($1, $2)`, [kept, copy])).n; };
  await db.query(`select horsegpt._animal_do_transfer($1, $2, current_date, 'test')`, [kept, other]);
  assert(await open() === 2, "moving to an adult closed an address");
  await db.query(`select horsegpt._animal_do_transfer($1, $2, current_date, 'test')`, [kept, kid]);
  assert((await one(`select owner_id from horsegpt.animals where id = $1`, [kept])).owner_id === kid, "the horse didn't move");
  assert(await open() === 0, "an address still belongs to the horse or its copy");
});
await check("members can't run the repair", async () => {
  await as(await member());
  let said = "";
  try { await db.query(`select horsegpt.teen_links_fix(gen_random_uuid())`); } catch (e) { said = e.message; }
  assert(/permission denied/.test(said), "a member could run it");
});
await check("a parent's page for a child keeps its own kind of link", async () => {
  await as(await member());
  const p = await one(`insert into horsegpt.profiles (kind, name, slug, is_minor) values ('rider', 'T. S.', 'rider-0a1b2c', true) returning slug`);
  assert(p.slug === "rider-0a1b2c", "the link changed");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
