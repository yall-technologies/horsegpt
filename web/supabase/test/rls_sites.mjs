// Ranch websites: what a visitor may see, the contact form, news and addresses (20261227060400). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_sites.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate, member, page } from "./harness/profiles_social-helpers.mjs";
import { enter, same, setting, val } from "./harness/social-helpers.mjs";

const SITE = { slug: "sample-ranch", title: "Sample Ranch", blocks: [{ title: "About", body: "Trims and training" }, { title: "Empty", body: " " }], shows: ["horses", "sales", "offers", "news", "answers", "nonsense"], email: "ranch@example.test" };
const shop = async () => { await asOwner(); const owner = await member(); return { owner, pg: await page(owner, "business", "members") }; };
const save = async (uid, pg, p = {}, id = null) => { await enter(uid); return val("select horsegpt.site_save($1, $2, $3)", [pg, id, { ...SITE, ...p }]); };
const service = async () => { await asOwner(); await db.query("set local role service_role"); };
const open = async (slug = SITE.slug) => { await service(); return val("select horsegpt.site_public($1)", [slug]); };
const lead = async (p = {}, visitor = "v1") => { await service(); return val("select horsegpt.site_lead_add($1, $2, $3)", [SITE.slug, { name: "Sample Visitor", phone: "555 010 0100", message: "Do you board?", ...p }, visitor]); };

await check("a site is closed until it's published, and shows only what the owner chose and what is already public", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); same(await open(), null, "not published");
  await enter(owner); await db.query("insert into horsegpt.animals (name, farm_id, audience) values ('Open Horse', $1, 'public'), ('Quiet Horse', $1, 'members')", [pg]);
  await db.query("select horsegpt.offer_save($1, null, $2)", [pg, { title: "For all", kind: "free", code: "ALL1" }]); await db.query("select horsegpt.offer_save($1, null, $2)", [pg, { title: "For fans", kind: "free", code: "FANS1", followers_only: true }]);
  await db.query("select horsegpt.site_news_save($1, null, 'Shown news', 'Words')", [id]); await db.query("select horsegpt.site_news_save($1, null, 'Kept news', 'Words', false)", [id]); await db.query("select horsegpt.site_publish($1, true)", [id]);
  const s = await open(); same([s.title, s.blocks.length, s.horses.map((h) => h.name), s.offers.map((o) => o.title), s.news.map((n) => n.title), s.events], ["Sample Ranch", 1, ["Open Horse"], ["For all"], ["Shown news"], null], "public");
  same(Object.keys(s).filter((k) => /owner|user|member/.test(k)), [], "no ids of people");
  await asOwner(); await db.query("update horsegpt.yallsify_sites set hidden_at = now()"); same(await open(), null, "an admin hid it");
  await asOwner(); await db.query("update horsegpt.yallsify_sites set hidden_at = null"); await db.query("update horsegpt.feature_flags set enabled = false where key = 'public_sites'"); same(await open(), null, "switched off");
});

await check("only the page's own people change a site, one address belongs to one site, and under 18 can't open one", async () => {
  const { owner, pg } = await shop(), { owner: other, pg: pg2 } = await shop(); const id = await save(owner, pg);
  await enter(other); await mustFail("select horsegpt.site_save($1, null, $2)", [pg2, SITE], /HG_ADDRESS_TAKEN/);
  for (const [sql, args] of [["select horsegpt.site_save($1, $2, $3)", [pg, id, SITE]], ["select horsegpt.site_publish($1, true)", [id]], ["select horsegpt.site_drop($1)", [id]], ["select horsegpt.site_news_save($1, null, 'News here', 'x')", [id]], ["select horsegpt.site_board($1)", [pg]]]) await mustFail(sql, args, /HG_NOT_YOURS/);
  same(Number(await val("select count(*) from horsegpt.yallsify_sites")), 0, "a draft isn't readable"); await mustFail("select horsegpt.site_public('sample-ranch')", [], /permission denied/); await mustFail("select horsegpt.site_lead_add('sample-ranch', '{}', 'x')", [], /permission denied/);
  await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(15) }); const pg3 = await page(teen, "business", "members"); await mustFail("select horsegpt.site_save($1, null, $2)", [pg3, { ...SITE, slug: "teen-ranch" }], /HG_ADULTS_ONLY/);
  await setting("sites_max", 1); await enter(owner); await mustFail("select horsegpt.site_save($1, null, $2)", [pg, { ...SITE, slug: "second-one" }], /HG_RATE_LIMIT: 1/);
});

await check("a message from the form reaches the owner only, stops junk, and lands on the contact list as answer only unless they said yes", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]); const a = await lead(), b = await lead({ name: "Second Visitor", phone: "555 010 0101", may_contact: true });
  await enter(owner); same(Number(await val("select count(*) from horsegpt.site_leads")), 2, "owner reads"); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'site_lead'")), 2, "told");
  await db.query("select horsegpt.site_lead_set($1, 'kept')", [a]); await db.query("select horsegpt.site_lead_set($1, 'kept')", [b]); await db.query("select horsegpt.site_lead_set($1, 'kept')", [b]);
  same((await db.query("select name, do_not_contact, source from horsegpt.crm_people order by name")).rows, [{ name: "Sample Visitor", do_not_contact: true, source: "site" }, { name: "Second Visitor", do_not_contact: false, source: "site" }], "on the list");
  await asOwner(); const x = await member(); await enter(x); same(Number(await val("select count(*) from horsegpt.site_leads")), 0, "nobody else"); await mustFail("select horsegpt.site_lead_set($1, 'junk')", [a], /HG_NOT_YOURS/);
  await setting("site_leads_visitor_day", 3); await lead({}, "v3"); await lead({}, "v3"); await lead({}, "v3"); await mustFail("select horsegpt.site_lead_add($1, $2, 'v3')", [SITE.slug, { name: "Sample", phone: "5550100100", message: "Hi" }], /HG_DAY_LIMIT/);
  await mustFail("select horsegpt.site_lead_add($1, $2, 'v4')", [SITE.slug, { name: "Sample", message: "No way to answer" }], /check constraint/);
});

await check("visits are counted by day and way in, with nothing about the visitor", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]); await service(); for (const f of ["link", "link", "code", "made up"]) await db.query("select horsegpt.site_visit($1, $2)", [SITE.slug, f]);
  await enter(owner); const b = await val("select horsegpt.site_board($1)", [pg]); same([Number(b.visits), b.from], [4, { code: 1, link: 3 }], "counts");
});

await check("an own address stays off until switched on, and answers only after the server proved it", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]); await mustFail("select horsegpt.site_domain_ask($1, 'ranch.example')", [id], /HG_OFF/);
  await asOwner(); await db.query("update horsegpt.feature_flags set enabled = true where key = 'site_domains'"); await enter(owner); const key = await val("select horsegpt.site_domain_ask($1, 'Ranch.Example')", [id]); same(key.startsWith("horsegpt-site-"), true, "a key to add");
  await mustFail("select horsegpt.site_domain_ask($1, 'www.horsegpt.com')", [id], /HG_ADDRESS_TAKEN/); await mustFail("select horsegpt.site_domain_ok($1, 'ranch.example')", [id], /permission denied/);
  await service(); same(await val("select horsegpt.site_for_domain('ranch.example')"), null, "not proved"); await db.query("select horsegpt.site_domain_ok($1, 'ranch.example')", [id]); same(await val("select horsegpt.site_for_domain('RANCH.example')"), SITE.slug, "proved");
  await enter(owner); await db.query("select horsegpt.site_domain_ask($1, 'www.other.example')", [id]); await service(); same(await val("select horsegpt.site_for_domain('other.example')"), null, "a new address starts over");
});

await check("a printed code opens the open website, or the member page when there is none; a member's question reaches the owner only", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); const kit = await val("select horsegpt.kit_save($1, null, 'starter', 'Sample', 'Scan me')", [pg]); const code = await val("select code from horsegpt.studio_promo_kits where id = $1", [kit]);
  await service(); same((await val("select horsegpt.kit_scan($1)", [code])).startsWith("/profiles/"), true, "no website open"); await enter(owner); await db.query("select horsegpt.site_publish($1, true)", [id]); await service(); same(await val("select horsegpt.kit_scan($1)", [code]), "/sites/sample-ranch?from=code", "the website");
  await asOwner(); const x = await member(); await enter(x); await db.query("select horsegpt.yallsify_ask($1, 'What is the stud fee?')", [id]); await mustFail("select * from horsegpt.site_questions($1)", [pg], /HG_NOT_YOURS/);
  await enter(owner); same((await db.query("select question from horsegpt.site_questions($1)", [pg])).rows, [{ question: "What is the stud fee?" }], "the owner reads it"); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'site_question'")), 1, "told");
});

await check("reading an old page in is for the page's own people, counted by the day, and off with its switch", async () => {
  const { owner, pg } = await shop(), { owner: other } = await shop(); const id = await save(owner, pg); await setting("site_imports_day", 2); await enter(owner);
  for (let i = 0; i < 2; i += 1) await db.query("select horsegpt.site_import_take($1)", [id]); await mustFail("select horsegpt.site_import_take($1)", [id], /HG_DAY_LIMIT/);
  await enter(other); await mustFail("select horsegpt.site_import_take($1)", [id], /HG_NOT_YOURS/); await asOwner(); await db.query("update horsegpt.yallsify_sites set import_day = current_date - 1 where id = $1", [id]); await enter(owner); await db.query("select horsegpt.site_import_take($1)", [id]);
  await asOwner(); await db.query("update horsegpt.feature_flags set enabled = false where key = 'site_import'"); await enter(owner); await mustFail("select horsegpt.site_import_take($1)", [id], /HG_OFF/);
});

await check("a site shows no sale that has ended, nothing from a test account, and nothing of an account that isn't active", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]);
  await asOwner(); await db.query("insert into horsegpt.listings (seller_id, profile_id, kind, title, status, expires_at) values ($1, $2, 'tack', 'Open saddle', 'active', now() + interval '5 days'), ($1, $2, 'tack', 'Ended saddle', 'active', now())", [owner, pg]); await db.query("update horsegpt.listings set expires_at = now() - interval '1 day' where title = 'Ended saddle'");
  const helper = await member(), tester = await member(); await db.query("insert into horsegpt.animals (name, owner_id, farm_id, audience) values ('Open Horse', $1, $3, 'public'), ('Helper Horse', $2, $3, 'public')", [owner, helper, pg]);
  await db.query("insert into horsegpt.listings (seller_id, profile_id, kind, title, status, expires_at) values ($1, $2, 'tack', 'Practice saddle', 'active', now() + interval '5 days')", [tester, pg]); await db.query("update horsegpt.accounts set is_test = true where user_id = $1", [tester]);
  let s = await open(); same([s.sales.map((x) => x.title), s.horses.map((h) => h.name).sort()], [["Open saddle"], ["Helper Horse", "Open Horse"]], "what's open");
  await asOwner(); await db.query("select set_config('horsegpt.allow_status_change', 'on', true)"); await db.query("update horsegpt.accounts set status = 'frozen' where user_id = $1", [helper]); s = await open(); same(s.horses.map((h) => h.name), ["Open Horse"], "a horse whose owner's account is not active");
});

await check("a page that changes hands takes its website along, and the last owner keeps nothing of it", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]); await asOwner(); const next = await member(); await db.query("update horsegpt.yallsify_sites set domain = 'ranch.example', domain_ok_at = now()");
  await asOwner(); await db.query("alter table horsegpt.profiles disable trigger profiles_guard_owner"); await db.query("update horsegpt.profiles set owner_id = $2 where id = $1", [pg, next]); await db.query("alter table horsegpt.profiles enable trigger profiles_guard_owner"); 
  const mine = async (u) => { await enter(u); return (await val("select horsegpt.my_data_export()")).websites.length; };
  same([await mine(owner), await mine(next)], [0, 1], "download"); await enter(owner); await mustFail("select horsegpt.site_publish($1, false)", [id], /HG_NOT_YOURS/);
  await lead(); await enter(owner); same(Number(await val("select count(*) from horsegpt.site_leads")), 0, "messages"); await enter(next); same(Number(await val("select count(*) from horsegpt.notifications where kind = 'site_lead'")), 1, "told the new owner");
  await service(); same(await val("select horsegpt.site_for_domain('ranch.example')"), null, "the own address has to be proven again");
});

await check("keeping a website message leaves the follow-up already planned with somebody on the list", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]);
  const known = await val("select horsegpt.crm_save($1, null, $2)", [pg, { name: "Sample Visitor", phone: "5550100100" }]);
  await db.query("select horsegpt.crm_note_add($1, 'call', 'Rang', '2030-05-01', 'Send the prices')", [known]);
  const l = await lead(); await enter(owner); same(await val("select horsegpt.site_lead_set($1, 'kept')", [l]), known, "the same person");
  same((await db.query("select next_on::text, next_what from horsegpt.crm_people")).rows, [{ next_on: "2030-05-01", next_what: "Send the prices" }], "still planned");
});

await check("under 18 can't ask from a website either", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]);
  await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(15) }); await enter(teen); await mustFail("select horsegpt.yallsify_ask($1, 'What is the stud fee?')", [id], /HG_ASK_PARENT/);
  await enter(owner); same((await db.query("select * from horsegpt.site_questions($1)", [pg])).rows.length, 0, "nothing reached the business");
});

await check("a member reads no website row of a private page, or while websites are switched off", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]); await asOwner(); const x = await member();
  const seen = async (uid) => { await enter(uid); return Number(await val("select count(*) from horsegpt.yallsify_sites")); };
  same(await seen(x), 1, "open"); await asOwner(); await db.query("update horsegpt.profiles set visibility = 'private' where id = $1", [pg]); same([await seen(x), await seen(owner)], [0, 1], "private page");
  await asOwner(); await db.query("update horsegpt.profiles set visibility = 'members' where id = $1", [pg]); await db.query("update horsegpt.feature_flags set enabled = false where key = 'public_sites'"); same([await seen(x), await seen(owner)], [0, 1], "switched off");
});

await check("an offer everybody has taken leaves the website", async () => {
  const { owner, pg } = await shop(); const id = await save(owner, pg); await db.query("select horsegpt.site_publish($1, true)", [id]);
  const o = await val("select horsegpt.offer_save($1, null, $2)", [pg, { title: "Just one", kind: "free", code: "ONE1", max_uses: 1 }]); same((await open()).offers.length, 1, "there");
  await asOwner(); const a = await member(); await enter(a); await db.query("select horsegpt.offer_take($1)", [o]); same((await open()).offers.length, 0, "gone");
});

await finish();
