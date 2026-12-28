// The contact list of a business page (20261227060100). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_crm.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate, member, page } from "./harness/profiles_social-helpers.mjs";
import { enter, follow, same, setting, val } from "./harness/social-helpers.mjs";

const list = async (uid, pg, args = "") => { await enter(uid); return (await db.query(`select * from horsegpt.crm_list($1${args})`, [pg])).rows; };
const save = async (uid, pg, p, id = null) => { await enter(uid); return val("select horsegpt.crm_save($1, $2, $3)", [pg, id, p]); };
const share = async (uid, pg, on = true) => { await enter(uid); await db.query("select horsegpt.follow_contact_set($1, $2)", [pg, on]); };
const shop = async () => { await asOwner(); const owner = await member(); return { owner, pg: await page(owner, "business", "members") }; };

await check("a follower who shares shows with contact, and it's gone the moment they take it back, also when kept", async () => {
  const { owner, pg } = await shop(); await asOwner(); const a = await member({ first_name: "Sample", last_name: "Follower" });
  await follow(a, pg, "profile"); same(await list(owner, pg), [], "a follow alone isn't a contact");
  await share(a, pg); let r = (await list(owner, pg))[0]; same([r.name, Boolean(r.email), r.id, r.source], ["Sample Follower", true, null, "follower"], "shared");
  const id = await save(owner, pg, { member_id: a });
  r = (await list(owner, pg))[0]; same([r.id, Boolean(r.email), r.shares], [id, true, true], "kept, and one row");
  same(await val("select phone is null and email is null and name is null from horsegpt.crm_people where id = $1", [id]), true, "nothing of theirs is copied");
  await share(a, pg, false); r = (await list(owner, pg))[0]; same([r.id, r.email, r.phone, r.shares], [id, null, null, false], "taken back");
  await asOwner(); await mustFail("update horsegpt.crm_people set email = 'x@example.test' where id = $1", [id], /check constraint/);
});

await check("a stranger can't be put on a list, and nobody else reads or writes it", async () => {
  const { owner, pg } = await shop(); const { owner: other, pg: pg2 } = await shop(); await asOwner(); const [a, staff] = [await member(), await member()];
  await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'staff', 'active')", [pg, staff]);
  await enter(owner); await mustFail("select horsegpt.crm_save($1, null, $2)", [pg, { member_id: a }], /HG_NOT_FOUND/);
  const id = await save(owner, pg, { name: "Paper Person", phone: "(555) 010-0100" });
  for (const u of [a, staff, other]) {
    await enter(u); same(Number(await val("select count(*) from horsegpt.crm_people")), 0, "reads nothing");
    for (const [sql, args] of [["select * from horsegpt.crm_list($1)", [pg]], ["select horsegpt.crm_save($1, $2, '{\"name\":\"X\"}')", [pg, id]], ["select horsegpt.crm_note_add($1, 'note', 'hi')", [id]], ["select horsegpt.crm_drop($1)", [id]], ["select horsegpt.crm_board($1)", [pg]], ["select horsegpt.crm_broadcast($1, 'Hello', 'Hi')", [pg]]]) await mustFail(sql, args, /HG_NOT_YOURS/);
  }
  await enter(other); await mustFail("select horsegpt.crm_save($1, $2, '{\"name\":\"X\"}')", [pg2, id], /HG_NOT_FOUND/);
  await mustFail("insert into horsegpt.crm_people (page_id, name) values ($1, 'X')", [pg2], /permission denied/);
});

await check("the same phone or email typed twice is one person, merging keeps notes and a do-not-contact", async () => {
  const { owner, pg } = await shop();
  const a = await save(owner, pg, { name: "Paper Person", phone: "555-010-0100", tags: ["Barrels", "barrels", " "] });
  await mustFail("select horsegpt.crm_save($1, null, $2)", [pg, { name: "Same", phone: "+1 (555) 010 0100" }], /HG_ALREADY_ON_LIST/);
  await mustFail("select horsegpt.crm_save($1, null, $2)", [pg, { name: "Bad", phone: "12" }], /HG_BAD_PHONE/);
  same(await val("select tags from horsegpt.crm_people where id = $1", [a]), ["barrels"], "tags tidied");
  const b = await save(owner, pg, { name: "P. Person", email: "paper@example.test" });
  await save(owner, pg, { name: "P. Person", email: "paper@example.test", do_not_contact: true, stage: "customer", next_on: "2020-01-01", next_what: "Call" }, b);
  await db.query("select horsegpt.crm_note_add($1, 'call', 'Left a message', '2020-01-02', 'Call again')", [b]);
  same((await list(owner, pg, ", null, null, null, true")).length, 1, "due"); same((await list(owner, pg, ", '0100'")).map((r) => r.id), [a], "found by phone"); same((await list(owner, pg, ", null, 'customer'")).map((r) => r.id), [b], "by stage");
  const h = await val("select horsegpt.pro_horse_save($1, null, $2)", [pg, { name: "Sample Horse", person_id: b }]);
  await db.query("select horsegpt.crm_merge($1, $2)", [a, b]); same(await val("select person_id from horsegpt.pro_horses where id = $1", [h]), a, "their horse in ProDesk moves too");
  const r = (await list(owner, pg)); same([r.length, r[0].phone, r[0].email, r[0].do_not_contact], [1, "15550100100", "paper@example.test", true], "merged");
  same(Number(await val("select count(*) from horsegpt.crm_notes where person_id = $1", [a])), 3, "both notes, and one for the second name");
});

await check("an import adds new people, skips ones already there, and says what it couldn't read", async () => {
  const { owner, pg } = await shop(); await save(owner, pg, { name: "Here Already", email: "here@example.test" });
  const rows = [{ name: "New One", phone: "5550100101", tag: "Ropers" }, { name: "New One Again", phone: "15550100101" }, { name: "Here", email: "HERE@example.test" }, { name: "No contact" }, { phone: "5550100102" }];
  same((await db.query("select * from horsegpt.crm_import($1, $2::jsonb)", [pg, JSON.stringify(rows)])).rows[0], { added: 1, already: 2, unreadable: 2 }, "counts");
  await setting("crm_people_max", 10); await enter(owner);
  await mustFail("select * from horsegpt.crm_import($1, $2::jsonb)", [pg, JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ name: `P ${i}`, phone: `55501020${10 + i}` })))], /HG_RATE_LIMIT: 10/);
});

await check("one message reaches followers in the app only, not the ones marked do not contact, and only so often", async () => {
  const { owner, pg } = await shop(); await asOwner(); const [a, b, c] = [await member(), await member(), await member()];
  await follow(a, pg, "profile"); await follow(b, pg, "profile");
  const id = await save(owner, pg, { member_id: b }); await save(owner, pg, { do_not_contact: true }, id);
  await setting("crm_broadcasts_per_day", 1); await enter(owner);
  same(Number(await val("select horsegpt.crm_broadcast($1, 'Open house', 'Come by Saturday')", [pg])), 1, "reached one");
  await mustFail("select horsegpt.crm_broadcast($1, 'Again', 'Hi')", [pg], /HG_DAY_LIMIT/);
  same((await db.query("select channel, status, reached from horsegpt.crm_broadcasts")).rows, [{ channel: "in_app", status: "sent", reached: 1 }], "kept");
  for (const [u, n] of [[a, 1], [b, 0], [c, 0]]) { await enter(u); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'page_message'")), n, "told"); same(Number(await val("select count(*) from horsegpt.crm_broadcasts")), 0, "the page's own record"); }
});

const notes = async (person) => (await db.query("select body from horsegpt.crm_notes where person_id = $1 order by created_at, id", [person])).rows.map((r) => r.body).join(" | ");

await check("two people made one keep both names, phones, emails and everything written about them", async () => {
  const { owner, pg } = await shop(); const about = "a".repeat(1000);
  const a = await save(owner, pg, { name: "Paper Person", phone: "5550100100", email: "one@example.test", about: "First" }), b = await save(owner, pg, { name: "P. Person", phone: "5550100101", email: "two@example.test", about });
  await db.query("select horsegpt.crm_merge($1, $2)", [a, b]); const said = await notes(a);
  for (const w of ["P. Person", "15550100101", "two@example.test", about]) same(said.includes(w), true, `kept: ${w.slice(0, 20)}`);
  same((await db.query("select name, phone, email, about from horsegpt.crm_people")).rows, [{ name: "Paper Person", phone: "15550100100", email: "one@example.test", about: "First" }], "the one kept");
  await asOwner(); const m = await member(); await follow(m, pg, "profile"); await share(m, pg); const k = await save(owner, pg, { member_id: m }), c = await save(owner, pg, { name: "By Hand", phone: "5550100102" });
  await db.query("select horsegpt.crm_merge($1, $2)", [k, c]); same((await notes(k)).includes("15550100102"), true, "into a member, whose row holds no phone");
});

await check("somebody taken off the list is kept with their notes, stays out of the numbers, and comes back whole", async () => {
  const { owner, pg } = await shop(); const { owner: other } = await shop(); const a = await save(owner, pg, { name: "Paper Person", phone: "5550100100", tags: ["ropers"] }); await db.query("select horsegpt.crm_note_add($1, 'note', 'Likes mornings')", [a]);
  await db.query("select horsegpt.crm_drop($1)", [a]); same(await list(owner, pg), [], "off"); same((await list(owner, pg, ", null, 'off'")).map((r) => r.id), [a], "under taken off");
  const b = await val("select horsegpt.crm_board($1)", [pg]); same([Number(b.kept), Number(b.off), b.tags], [0, 1, []], "numbers");
  await enter(other); await mustFail("select horsegpt.crm_drop($1, true)", [a], /HG_NOT_YOURS/);
  await enter(owner); await db.query("select horsegpt.crm_drop($1, true)", [a]); same((await list(owner, pg)).map((r) => [r.id, r.phone]), [[a, "15550100100"]], "put back");
  await db.query("select horsegpt.crm_drop($1)", [a]); same(await save(owner, pg, { name: "Paper P.", phone: "555-010-0100", email: "p@example.test" }), a, "typed again, the same person");
  const said = await notes(a); same([said.includes("Likes mornings"), said.includes("Name: Paper Person")], [true, true], "with their notes and the older name");
});

await check("a page's message skips followers under 18, and its link stays inside the app", async () => {
  const { owner, pg } = await shop(); await asOwner(); const grown = await member(), teen = await member({ is_18_plus: false, birth_date: birthDate(15) }); await follow(grown, pg, "profile"); await follow(teen, pg, "profile");
  await enter(owner); for (const link of ["/\\example.test", "//example.test", "https://example.test", "/a b"]) await mustFail("select horsegpt.crm_broadcast($1, 'Open house', 'Come by', $2)", [pg, link], /check constraint|HG_/);
  same(Number(await val("select horsegpt.crm_broadcast($1, 'Open house', 'Come by', '/events')", [pg])), 1, "grown-ups only");
  await enter(teen); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'page_message'")), 0, "the teen");
});

await finish();
