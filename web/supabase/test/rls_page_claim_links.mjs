// Claiming a page by link: a staff link claims, another member's link waits for staff (migration 20261223087800).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_page_claim_links.mjs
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
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ ...(uid && { sub: uid }), role: "authenticated" })]);
  await db.query("set local role authenticated");
}
async function refusal(sql, params) {
  await db.query("savepoint s");
  try { await db.query(sql, params); return null; }
  catch (e) { return e.message; }
  finally { await db.query("rollback to savepoint s"); }
}
async function member() {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
/** Sets up a state the app's own guards would refuse. They aren't what is being tested. */
async function setUp(sql, params) {
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query(sql, params);
  await db.query("set local session_replication_role = origin");
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
const CLAIM = `select horsegpt.lane1_claim_bridge($1, null, 'friend_invite', null, $2) as id`;
const LINK = `select horsegpt.graph_claim_invite($1) as token`;
const owner = async (page) => (await one(`select owner_user_id as id from ident.things where thing_uuid = $1`, [page])).id;

async function page(type = "organization", home = "ident.things") {
  await asOwner();
  const id = randomUUID();
  await db.query(`insert into ident.things (thing_uuid, entity_type, home_table, home_key, claim_status, visibility) values ($1::uuid, $2, $3, $1::text, 'unclaimed', 'public')`, [id, type, home]);
  return id;
}
async function linkFrom(uid, target) {
  await as(uid);
  return (await one(LINK, [target])).token;
}
/** A member with another member's link has asked for the page. Returns everybody in it. */
async function asked() {
  const [friend, rider, target] = [await member(), await member(), await page()];
  const token = await linkFrom(friend, target);
  await as(rider);
  const { id } = await one(CLAIM, [target, token]);
  assert(id === null, "a member's link claimed the page by itself");
  const claim = await one(`select id, status, invited_by from horsegpt.link_claims where thing_uuid = $1`, [target]);
  return { friend, rider, target, token, claim };
}

await check("a member can't claim a page with a link they made themselves", async () => {
  const [me, target] = [await member(), await page()];
  const token = await linkFrom(me, target);
  const why = await refusal(CLAIM, [target, token]);
  await asOwner();
  assert(why?.includes("HG_CLAIM_LINK") && (await owner(target)) === null, `not refused: ${why}`);
});
await check("another member's link asks staff and gives nothing yet", async () => {
  const { friend, target, claim } = await asked();
  await asOwner();
  assert(claim.status === "pending" && claim.invited_by === friend, "no claim is waiting, or it lost who sent the link");
  assert((await owner(target)) === null, "the page has an owner before staff looked");
});
await check("asking twice keeps one claim", async () => {
  const { rider, target, token } = await asked();
  await as(rider);
  await db.query(CLAIM, [target, token]);
  assert((await one(`select count(*)::int n from horsegpt.link_claims`)).n === 1, "more than one claim");
});
await check("a link staff made claims the page at once, and keeps who sent it", async () => {
  const [staff, rider, target] = [await admin(), await member(), await page("person")];
  const token = await linkFrom(staff, target);
  await as(rider);
  assert((await one(CLAIM, [target, token])).id, "no claim came back");
  assert((await one(CLAIM, [target, token])).id, "opening the link again failed");
  await asOwner();
  assert((await owner(target)) === rider, "the page isn't theirs");
  assert((await one(`select inviter_yalls_id as id from horsegpt.profile_claim_binds where member_id = $1`, [rider])).id === staff, "who sent the link was lost");
});
await check("a made-up inviter is never recorded", async () => {
  const [staff, other, rider, target] = [await admin(), await member(), await member(), await page()];
  const token = await linkFrom(staff, target);
  await as(rider);
  await db.query(`select horsegpt.lane1_claim_bridge($1, $2, 'first_wave', 'x', $3)`, [target, other, token]);
  await asOwner();
  const row = await one(`select inviter_yalls_id as id, campaign_tag as tag from horsegpt.profile_claim_binds where member_id = $1`, [rider]);
  assert(row.id === staff && row.tag === null, "the caller's own words were kept");
});
await check("a staff link for a child's page still waits for staff", async () => {
  const [staff, rider, target] = [await admin(), await member(), await page("person")];
  await db.query("update ident.things set is_minor = true where thing_uuid = $1", [target]);
  const token = await linkFrom(staff, target);
  await as(rider);
  assert((await one(CLAIM, [target, token])).id === null, "claimed at once");
});
await check("a closed link, or a link for another page, claims nothing", async () => {
  const [staff, rider, target, other] = [await admin(), await member(), await page(), await page()];
  const token = await linkFrom(staff, target);
  await as(rider);
  assert((await refusal(CLAIM, [other, token]))?.includes("HG_CLAIM_LINK"), "it opened another page");
  await asOwner();
  await db.query("update horsegpt.smart_links set expires_at = now() - interval '1 minute'");
  await as(rider);
  assert((await refusal(CLAIM, [target, token]))?.includes("HG_CLAIM_LINK"), "a closed link still works");
});
await check("only pages can be claimed, never a setting, a bill or a paper, even with a staff link", async () => {
  const staff = await admin();
  for (const [type, home] of [["document_artifact", "horsegpt.system_settings"], ["financial_ledger_entry", "horsegpt.expenses"], ["organization", "horsegpt.programs"]]) {
    const target = await page(type, home);
    await as(staff);
    assert((await refusal(LINK, [target]))?.includes("HG_CLAIM_CLOSED"), `${home} got a link`);
  }
});
await check("a page somebody already holds is refused", async () => {
  const [staff, first, second, target] = [await admin(), await member(), await member(), await page()];
  const token = await linkFrom(staff, target);
  await as(first);
  await db.query(CLAIM, [target, token]);
  await as(second);
  assert((await refusal(CLAIM, [target, token]))?.includes("HG_CLAIM_CLOSED"), "taken over");
});
await check("a horse staff keep: a member's link never claims it, a staff link puts it in the member's name", async () => {
  const [friend, rider, staff] = [await member(), await member(), await admin()];
  await asOwner();
  const { id } = await one(`insert into horsegpt.animals (owner_id, name, sex, claim_status) values ($1, 'Test Mare', 'mare', 'unclaimed') returning id`, [staff]);
  const theirs = async () => { await asOwner(); return (await one(`select owner_id from horsegpt.animals where id = $1`, [id])).owner_id; };
  const token = await linkFrom(friend, id);
  await as(rider);
  await db.query(`select horsegpt.lane1_claim_horse($1, null, $2)`, [id, token]);
  assert((await one(CLAIM, [id, token])).id === null && (await theirs()) === staff, "a member's link moved the horse");
  const good = await linkFrom(staff, id);
  await as(rider);
  await db.query(CLAIM, [id, good]);
  assert((await theirs()) === rider && (await owner(id)) === rider, "the horse isn't in their name");
});
await check("a page another member keeps is never handed on by a link", async () => {
  const [staff, keeper, target] = [await admin(), await member(), await page()];
  await db.query("update ident.things set owner_user_id = $2 where thing_uuid = $1", [target, keeper]);
  await as(staff);
  assert((await refusal(LINK, [target]))?.includes("HG_CLAIM_CLOSED"), "a link was made");
});
await check("the claim screen names the page, but never a private or a child's one", async () => {
  const [staff, rider, target] = [await admin(), await member(), await page()];
  await db.query("update ident.things set label = 'Sample Arena' where thing_uuid = $1", [target]);
  const token = await linkFrom(staff, target);
  const seen = async () => { await as(rider); return one("select page_name, state from horsegpt.claim_link_page($1)", [token]); };
  assert((await seen()).page_name === "Sample Arena", "no name");
  for (const change of ["visibility = 'private'", "visibility = 'public', is_minor = true"]) {
    await asOwner();
    await db.query(`update ident.things set ${change} where thing_uuid = $1`, [target]);
    const { page_name: name, state } = await seen();
    assert(name === null && state === "open", `${name}, ${state} with ${change}`);
  }
});

await check("after the claim the link says whose page it is: theirs, or closed for anyone else", async () => {
  const [staff, rider, other, target] = [await admin(), await member(), await member(), await page()];
  const token = await linkFrom(staff, target);
  const state = async (uid) => { await as(uid); return (await one("select state from horsegpt.claim_link_page($1)", [token])).state; };
  assert((await state(rider)) === "open", "not open at first");
  await db.query(CLAIM, [target, token]);
  assert((await state(rider)) === "mine", "still offered to the member who has it");
  assert((await state(other)) === "closed", "still offered to somebody else");
});

await check("a claim uses up the links made before it, so a page staff take back needs a new link", async () => {
  const [staff, rider, other, target] = [await admin(), await member(), await member(), await page()];
  const token = await linkFrom(staff, target);
  await asOwner();
  await db.query("update horsegpt.smart_links set created_at = now() - interval '1 hour' where target_entity_uuid = $1", [target]);
  await as(rider);
  await db.query(CLAIM, [target, token]);
  await asOwner();
  await db.query("update ident.things set owner_user_id = null, claim_status = 'unclaimed' where thing_uuid = $1", [target]);
  for (const uid of [rider, other]) {
    await as(uid);
    assert((await refusal(CLAIM, [target, token]))?.includes("HG_CLAIM_LINK"), "the old link still works");
    assert((await one("select state from horsegpt.claim_link_page($1)", [token])).state === "closed", "the old link is still offered");
  }
});

await check("the open limit counts one opening once and each member alone", async () => {
  const [staff, rider, other, target] = [await admin(), await member(), await member(), await page()];
  const { n } = await one("select max_hits as n from horsegpt.rate_limit_rules where route_key = 'smart_link_open'");
  const token = await linkFrom(staff, target);
  const state = async () => (await one("select state from horsegpt.claim_link_page($1)", [token])).state;
  await as(rider);
  for (let i = 0; i < n; i++) {
    assert((await state()) === "open", `shut after ${i} openings`);
    await one("select horsegpt.smart_link_hint($1, $1, 'phone')", [token]);
  }
  assert((await state()) === "busy", "no limit");
  await as(other);
  assert((await state()) === "open", "one member's openings shut out another");
});

await check("a horse staff take back isn't handed over again on the saved barn name", async () => {
  const [staff, rider] = [await admin(), await member()];
  const { id: horse } = await one("insert into horsegpt.animals (owner_id, name, sex, claim_status) values ($1, 'SAMPLE RETURNED MARE', 'mare', 'unclaimed') returning id", [staff]);
  await db.query("insert into horsegpt.lane1_name_memory (member_id, barn_name, animal_id) values ($1, 'sample', $2)", [rider, horse]);
  await as(rider);
  assert((await refusal(CLAIM, [horse, null]))?.includes("HG_CLAIM_LINK"), "claimed with no link");
  assert((await one("select horsegpt.lane1_claim_horse($1, 'sample') as a", [horse])).a !== "claimed", "claimed by one tap");
});

await check("staff approve: the page is theirs, others waiting are told no", async () => {
  const { rider, target, token, claim } = await asked();
  const [late, staff] = [await member(), await admin()];
  await as(late);
  await db.query(CLAIM, [target, token]);
  await as(staff);
  assert((await db.query(`select * from horsegpt.admin_link_claims()`)).rows.length === 2, "staff don't see both");
  await db.query(`select horsegpt.admin_decide_link_claim($1, true, 'Checked')`, [claim.id]);
  await asOwner();
  assert((await owner(target)) === rider, "the page isn't theirs");
  const left = await one(`select status from horsegpt.link_claims where claimant = $1`, [late]);
  assert(left.status === "rejected", "the other claim is still waiting");
  const told = await one(`select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'claim_approved'`, [rider]);
  assert(told.n === 1, "the member wasn't told");
});
await check("staff turn down: nobody gets the page, and it can't be decided twice", async () => {
  const { target, claim } = await asked();
  await as(await admin());
  await db.query(`select horsegpt.admin_decide_link_claim($1, false, null)`, [claim.id]);
  assert((await refusal(`select horsegpt.admin_decide_link_claim($1, true, null)`, [claim.id]))?.includes("HG_NOT_OPEN"), "decided twice");
  await asOwner();
  assert((await owner(target)) === null, "someone got it");
});
await check("members can't decide, list everybody's claims, or bind a page directly", async () => {
  const { friend, rider, target, claim } = await asked();
  await as(rider);
  assert((await refusal(`select horsegpt.admin_decide_link_claim($1, true, null)`, [claim.id])) === "Admins only", "decided");
  assert((await refusal(`select * from horsegpt.admin_link_claims()`)) === "Admins only", "listed");
  assert((await refusal(`select horsegpt.promote_ident_to_yalls_id($1, $2, null, null, null, null, null, null, null)`, [rider, target]))?.includes("permission denied"), "bound directly");
  assert((await refusal(`insert into horsegpt.link_claims (thing_uuid, claimant, status) values ($1, $2, 'approved')`, [target, rider]))?.includes("permission denied"), "wrote a claim");
  await as(friend);
  assert((await one(`select count(*)::int n from horsegpt.link_claims`)).n === 0, "saw another member's claim");
});
await check("an admin can't approve their own claim", async () => {
  const [friend, staff, target] = [await member(), await admin(), await page()];
  const token = await linkFrom(friend, target);
  await as(staff);
  await db.query(CLAIM, [target, token]);
  const { id } = await one(`select id from horsegpt.link_claims where claimant = $1`, [staff]);
  assert((await refusal(`select horsegpt.admin_decide_link_claim($1, true, null)`, [id]))?.includes("HG_OWN_CLAIM"), "approved their own");
});
await check("a banned or closed account gets no page, by a staff link or by staff's yes", async () => {
  for (const status of ["banned", "closed"]) {
    const [staff, target] = [await admin(), await page()];
    const { rider, claim } = await asked();
    const token = await linkFrom(staff, target);
    await setUp(`update horsegpt.accounts set status = $2 where user_id = $1`, [rider, status]);
    await as(rider);
    assert((await refusal(CLAIM, [target, token]))?.includes("HG_NOT_MEMBER"), `${status}: claimed by link`);
    await as(staff);
    assert((await refusal(`select horsegpt.admin_decide_link_claim($1, true, null)`, [claim.id]))?.includes("HG_NOT_MEMBER"), `${status}: approved`);
  }
});
await check("a horse a member keeps isn't handed on when only the register forgot who keeps it", async () => {
  const [staff, keeper, rider] = [await admin(), await member(), await member()];
  await asOwner();
  const { id } = await one(`insert into horsegpt.animals (owner_id, name, sex, claim_status) values ($1, 'Test Mare', 'mare', 'unclaimed') returning id`, [staff]);
  const token = await linkFrom(staff, id);
  await setUp(`update horsegpt.animals set owner_id = $2 where id = $1`, [id, keeper]);
  await setUp(`update ident.things set owner_user_id = null, claim_status = 'unclaimed' where home_table = 'horsegpt.animals' and home_key = $1::text`, [id]);
  await as(rider);
  assert((await refusal(CLAIM, [id, token]))?.includes("HG_CLAIM_CLOSED"), "the horse moved");
});
await check("a member sends only so many claims a day, and staff see the oldest first", async () => {
  const [friend, rider, staff] = [await member(), await member(), await admin()];
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '2'::jsonb where key = 'link_claims_per_day'`);
  const pages = [await page(), await page(), await page()];
  const tokens = [];
  for (const p of pages) tokens.push(await linkFrom(friend, p));
  for (const i of [0, 1]) {
    await as(rider);
    await db.query(CLAIM, [pages[i], tokens[i]]);
    await asOwner();
    await db.query(`update horsegpt.link_claims set created_at = now() - make_interval(hours => $2) where thing_uuid = $1`, [pages[i], i + 1]);
  }
  await as(rider);
  assert((await refusal(CLAIM, [pages[2], tokens[2]]))?.includes("HG_LINK_CLAIMS_FULL"), "one too many went through");
  assert((await one(CLAIM, [pages[0], tokens[0]])).id === null, "asking again about a waiting one was refused");
  await as(staff);
  const [first] = (await db.query(`select id from horsegpt.admin_link_claims()`)).rows;
  await asOwner();
  assert((await one(`select id from horsegpt.link_claims where thing_uuid = $1`, [pages[1]])).id === first.id, "the oldest isn't first");
});
await check("staff either give a member a second page or are told why not", async () => {
  const [staff, target] = [await admin(), await page()];
  const { rider, claim } = await asked();
  const token = await linkFrom(staff, target);
  await as(rider);
  await db.query(CLAIM, [target, token]);
  await as(staff);
  const why = await refusal(`select horsegpt.admin_decide_link_claim($1, true, null)`, [claim.id]);
  assert(why === null || why.includes("HG_HAS_PAGE"), `no reason staff can use: ${why}`);
});

await db.end();
console.log(`page claim links: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
