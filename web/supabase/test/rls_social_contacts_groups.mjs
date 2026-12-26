// Contact shared with a page, group rules and approval, and what a linked parent sees (20261225130400). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_contacts_groups.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate, linkParent, member, page } from "./harness/profiles_social-helpers.mjs";
import { befriend, card, doTo, enter, follow, ids, same, sees, setting, val, write } from "./harness/social-helpers.mjs";

const PAGE_LIST = "select name, email from horsegpt.page_contacts($1)";
const contacts = async (uid, id) => { await enter(uid); return (await db.query(PAGE_LIST, [id])).rows; };
const share = async (uid, id, on = true) => { await enter(uid); await db.query("select horsegpt.follow_contact_set($1, $2)", [id, on]); };
const kid = (years) => member({ is_18_plus: false, birth_date: birthDate(years) });
async function group(owner, { rule = "open", people = [] } = {}) {
  await enter(owner);
  const g = (await db.query("select * from horsegpt.group_create('Sample riders', 'club', null, $1)", [rule])).rows[0];
  for (const p of people) { await enter(p); await db.query("select horsegpt.group_join($1)", [g.id]); }
  return g.id;
}
const rules = async (owner, id, { questions = [], approve = false, links = false } = {}) => { await enter(owner); await db.query("select horsegpt.group_rules_set($1, 'Be kind', $2, $3, $4)", [id, questions, approve, links]); };

await check("following shares nothing until the member says yes, and only the page's own people get the list", async () => {
  const [owner, a, b, staff] = [await member(), await member({ first_name: "Sample", last_name: "Follower" }), await member(), await member()];
  const farm = await page(owner, "farm", "members");
  await follow(a, farm, "profile"); await follow(b, farm, "profile");
  same(await contacts(owner, farm), [], "a follow alone");
  await share(a, farm);
  same((await contacts(owner, farm)).map((r) => [r.name, Boolean(r.email)]), [["Sample Follower", true]], "after a yes");
  const said = async () => { await enter(owner); return (await db.query("select texts, emails from horsegpt.page_contacts($1)", [farm])).rows[0]; };
  same(await said(), { texts: false, emails: false }, "sharing alone isn't a yes to messages");
  await asOwner();
  for (const texts of [true, false]) await db.query("insert into horsegpt_lockbox.crm_contact_consents (member_id, business_id, consent_version, ip_hash, tcpa_ok, canspam_ok, logged_at) values ($1, $2, 't', 'sample', $3, true, clock_timestamp())", [a, farm, texts]);
  same(await said(), { texts: false, emails: true }, "the newest answer counts");
  await enter(a);
  same((await db.query("select source, role, page_id from horsegpt.who_has_me()")).rows, [{ source: "follow", role: "follower", page_id: farm }], "who has me");
  await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'staff', 'active')", [farm, staff]);
  for (const u of [b, staff, a]) { await enter(u); await mustFail(PAGE_LIST, [farm], /HG_NOT_YOURS/); }
  await enter(b);
  same(Number(await val("select count(*) from horsegpt.follow_contacts")), 0, "others can't read who said yes");
  await mustFail("insert into horsegpt.follow_contacts (user_id, profile_id) values ($1, $2)", [b, farm], /permission denied/);
});

await check("taking it back, unfollowing, a block, a closed account and opting out of all each work at once", async () => {
  const owner = await member();
  const farm = await page(owner, "business", "members");
  const people = [];
  for (let i = 0; i < 5; i++) { await asOwner(); const p = await member(); await follow(p, farm, "profile"); await share(p, farm); people.push(p); }
  const left = async () => (await contacts(owner, farm)).length;
  same(await left(), 5, "all");
  await share(people[0], farm, false); same(await left(), 4, "taken back");
  await enter(people[1]); await db.query("delete from horsegpt.follows where target_id = $1", [farm]); same(await left(), 3, "unfollowed");
  await enter(people[1]); await db.query("insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)", [farm]);
  await asOwner(); await db.query("update horsegpt.follows set created_at = clock_timestamp() where follower = $1", [people[1]]);
  same(await left(), 3, "following again doesn't share again by itself");
  await enter(people[2]); await db.query("insert into horsegpt.blocks (blocked) values ($1)", [owner]); same(await left(), 2, "blocked");
  await asOwner(); await db.query("select set_config('horsegpt.allow_status_change', 'on', true)"); await db.query("update horsegpt.accounts set status = 'closed' where user_id = $1", [people[3]]); same(await left(), 1, "closed");
  await enter(people[4]); await db.query("select horsegpt.contact_optout_set(true)"); same(await left(), 0, "opted out of all");
  await enter(people[4]);
  await mustFail("select horsegpt.follow_contact_set($1, true)", [farm], /HG_OPTED_OUT/);
  await db.query("select horsegpt.contact_optout_set(false)");
  same(await left(), 0, "opting back in doesn't share again by itself");
});

await check("a member under 18 can follow a page but their contact is never shared", async () => {
  const [owner, teen] = [await member(), await kid(15)];
  const farm = await page(owner, "farm", "members");
  await follow(teen, farm, "profile");
  await mustFail("select horsegpt.follow_contact_set($1, true)", [farm], /HG_TOO_YOUNG/);
  await asOwner(); await db.query("insert into horsegpt.follow_contacts (user_id, profile_id) values ($1, $2)", [teen, farm]);
  same(await contacts(owner, farm), [], "not even if the mark were there");
});

await check("a group's posts show only inside it, wait for an admin when it says so, and links can be off", async () => {
  const [boss, a, b, out] = [await member(), await member(), await member(), await member()];
  const id = await group(boss, { people: [a, b] });
  const one = await write(a, { audience: "group", ref: id, media: [`${a}/p/1.jpg`] });
  same([await sees(b, one), await sees(out, one), await ids(b, "group", { ref: id }), await ids(out, "group", { ref: id }), await ids(b, "following")], [true, false, [one], [], [one]], "inside only");
  same([await ids(b, "author", { ref: a }), await ids(b, "everyone")], [[], []], "not on the profile or in Everyone");
  await enter(out);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", audience: "group", ref: id }], /HG_NOT_MEMBER/);
  await rules(boss, id, { approve: true, links: true });
  await enter(a);
  await mustFail("select horsegpt.post_write($1)", [{ body: "see https://example.test", audience: "group", ref: id }], /HG_NO_LINKS/);
  const two = await write(a, { audience: "group", ref: id });
  same([await sees(b, two), await sees(boss, two), await ids(boss, "waiting", { ref: id })], [false, true, [two]], "waiting");
  await enter(a);
  await mustFail("select horsegpt.post_do($1, 'approve')", [two], /HG_NOT_FOUND/);
  same([await doTo(boss, two, "approve"), await sees(b, two)], ["live", true], "let in");
  await doTo(a, two, "archive");
  same([await doTo(a, two, "restore"), await sees(b, two)], ["waiting", false], "coming back waits again");
  const three = await write(a, { audience: "group", ref: id });
  same([await doTo(boss, three, "refuse"), (await card(a, three)).audience, await sees(boss, three)], ["draft", "only_me", false], "refused goes back to its writer's drafts");
  same([await doTo(boss, one, "remove"), await sees(b, one)], ["archived", false], "taken down");
  await enter(b); await db.query("select horsegpt.group_leave($1)", [id]);
  same(await ids(b, "group", { ref: id }), [], "left");
});

await check("questions must be answered to ask in, only admins read the answers, and they go once somebody is in", async () => {
  const [boss, a, b] = [await member(), await member(), await member()];
  const id = await group(boss, { rule: "ask" });
  await rules(boss, id, { questions: ["Where do you ride?", ""] });
  await enter(a);
  await mustFail("select horsegpt.group_ask($1, null, array['  '])", [id], /HG_ANSWER_ALL/);
  same(await val("select horsegpt.group_ask($1, null, array['At home'])", [id]), "requested", "asked");
  const read = async (u) => { await enter(u); return (await db.query("select answers from horsegpt.group_members where group_id = $1 and user_id = $2", [id, a])).rows.map((r) => r.answers); };
  same([await read(boss), await read(b)], [[["At home"]], []], "who reads it");
  await enter(boss); await db.query("select horsegpt.group_answer_request($1, $2, true)", [id, a]);
  same(await read(boss), [[]], "gone once in");
  await setting("group_questions_max", 1);
  await enter(boss);
  await mustFail("select horsegpt.group_rules_set($1, null, array['a','b'], false, false)", [id], /HG_RATE_LIMIT/);
  await enter(a);
  await mustFail("select horsegpt.group_rules_set($1, null, '{}', false, false)", [id], /HG_NOT_ALLOWED/);
  await mustFail("select horsegpt.group_numbers($1)", [id], /HG_NOT_ALLOWED/);
  await enter(boss);
  same((await val("select horsegpt.group_numbers($1)", [id])).members, 2, "numbers");
});

await check("a group can't be used to get round the parent rule", async () => {
  const [adult, teen] = [await member(), await kid(15)];
  await befriend(adult, teen);
  const id = await group(adult, { people: [teen] });
  await enter(adult);
  await mustFail("select horsegpt.post_write($1)", [{ body: "hello", audience: "group", ref: id }], /youth_rule/);
  await enter(teen);
  await mustFail("select horsegpt.post_write($1)", [{ body: "hello", audience: "group", ref: id }], /youth_rule/);
});

await check("a linked parent sees the teen's stories, drafts, comments and what is said back; nobody else does", async () => {
  const [mum, teen, other] = [await member(), await kid(15), await member()];
  await asOwner(); await linkParent(mum, teen);
  await write(teen, { kind: "story", body: "at the barn" }); await write(teen, { state: "draft", body: "not yet" });
  const post = await write(teen, { body: "my post" });
  await enter(other); await db.query("select horsegpt.comment_write($1, 'nice horse')", [post]);
  await enter(teen); await db.query("select horsegpt.comment_write($1, 'thank you')", [post]);
  await enter(mum);
  const seen = (await db.query("select kind, detail from horsegpt.guardian_teen_activity($1) order by kind, detail", [teen])).rows.map((r) => `${r.kind}|${r.detail}`);
  for (const want of ["post|Story: at the barn", "post|(draft) not yet", "post|my post", "comment|thank you"]) if (!seen.includes(want)) throw new Error(`parent can't see ${want}: ${seen}`);
  if (!seen.some((s) => s.startsWith("comment_received|") && s.endsWith("nice horse"))) throw new Error(`missing the comment received: ${seen}`);
  await enter(other);
  await mustFail("select * from horsegpt.guardian_teen_activity($1)", [teen], /HG_NOT_PARENT/);
});

await finish();
