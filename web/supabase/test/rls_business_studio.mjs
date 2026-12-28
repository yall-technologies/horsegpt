// Business Owner Studio: offers, passes, questions and printed kits (20261227060000). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_business_studio.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate, member, page } from "./harness/profiles_social-helpers.mjs";
import { enter, follow, same, setting, val } from "./harness/social-helpers.mjs";

const OFFER = { title: "Ten off a trim", kind: "percent", percent_off: 10, code: "SPRING10" };
const save = async (uid, pg, p = {}, id = null) => { await enter(uid); return val("select horsegpt.offer_save($1, $2, $3)", [pg, id, { ...OFFER, ...p }]); };
const take = async (uid, id) => { await enter(uid); return val("select horsegpt.offer_take($1)", [id]); };
const use = async (uid, pg, pass) => { await enter(uid); return (await db.query("select * from horsegpt.offer_use($1, $2)", [pg, pass])).rows[0]; };
const ask = async (uid, pg, q = "Are you open Sunday?") => { await enter(uid); return val("select horsegpt.page_ask($1, $2)", [pg, q]); };
const shop = async () => { await asOwner(); const owner = await member(); return { owner, pg: await page(owner, "business", "members") }; };

await check("an offer is saved once by a member and used once at the counter", async () => {
  const { owner, pg } = await shop(); await asOwner(); const a = await member();
  const id = await save(owner, pg), pass = await take(a, id);
  same(pass.length, 6, "pass"); same(await take(a, id), pass, "saving again gives the same pass");
  await enter(a); await mustFail("select horsegpt.offer_use($1, $2)", [pg, pass], /HG_NOT_YOURS/);
  same((await use(owner, pg, pass.toLowerCase())).title, OFFER.title, "used");
  await mustFail("select horsegpt.offer_use($1, $2)", [pg, pass], /HG_OFFER_USED/);
  await enter(a); await mustFail("select horsegpt.offer_take($1)", [id], /HG_OFFER_USED/);
  await enter(owner); await mustFail("select horsegpt.offer_use($1, 'ZZZZZZ')", [pg], /HG_NO_PASS/);
});

await check("an offer stops at its limit, its last day, when it's paused, and for people who don't follow", async () => {
  const { owner, pg } = await shop(); await asOwner(); const [a, b] = [await member(), await member()];
  const one = await save(owner, pg, { max_uses: 1 }); await take(a, one); await enter(b); await mustFail("select horsegpt.offer_take($1)", [one], /HG_OFFER_GONE/);
  const over = await save(owner, pg, { code: "OLD2020", starts_on: "2020-01-01", ends_on: "2020-02-01" }); await enter(b); await mustFail("select horsegpt.offer_take($1)", [over], /HG_OFFER_OVER/);
  const fans = await save(owner, pg, { code: "FANS1", followers_only: true }); await enter(b); await mustFail("select horsegpt.offer_take($1)", [fans], /HG_FOLLOW_FIRST/);
  await follow(b, pg, "profile"); same((await take(b, fans)).length, 6, "a follower");
  await enter(owner); await db.query("select horsegpt.offer_status($1, 'paused')", [fans]);
  await enter(a); await mustFail("select horsegpt.offer_take($1)", [fans], /HG_OFFER_OVER/);
  same((await db.query("select title from horsegpt.page_offers_live($1)", [pg])).rows.length, 1, "only the member's own saved one still shows");
  await enter(owner); same(Number((await val("select horsegpt.studio_board($1)", [pg])).offers_live), 0, "one used up, one over, one paused: the owner's own count says none is running");
});

await check("only the page's own people write offers, read passes or see its numbers", async () => {
  const { owner, pg } = await shop(); await asOwner(); const [a, staff, boss] = [await member(), await member(), await member()];
  await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'staff', 'active'), ($1, $3, 'admin', 'active')", [pg, staff, boss]);
  const id = await save(boss, pg), pass = await take(a, id);
  for (const u of [a, staff]) { await enter(u); await mustFail("select horsegpt.offer_save($1, null, $2)", [pg, { ...OFFER, code: "MINE1" }], /HG_NOT_YOURS/); await mustFail("select horsegpt.studio_board($1)", [pg], /HG_NOT_YOURS/); await mustFail("select * from horsegpt.page_questions($1)", [pg], /HG_NOT_YOURS/); }
  await enter(staff); same(Number(await val("select count(*) from horsegpt.page_offer_uses")), 0, "staff can't list who saved"); same(Boolean(await use(staff, pg, pass)), true, "staff can mark one used");
  await enter(a); same(Number(await val("select count(*) from horsegpt.page_offer_uses")), 1, "a member reads their own"); same(Number(await val("select count(*) from horsegpt.page_offers")), 0, "and never the raw offers");
  await mustFail("insert into horsegpt.page_offer_uses (offer_id, page_id, user_id, pass) values ($1, $2, $3, 'AAAAAA')", [id, pg, a], /permission denied/);
  await enter(owner); same(Number((await val("select horsegpt.studio_board($1)", [pg])).offers_used), 1, "counted");
  await mustFail("select horsegpt.offer_save($1, null, $2)", [pg, OFFER], /HG_SAME_CODE/);
  await setting("page_offers_max", 1); await enter(owner); await mustFail("select horsegpt.offer_save($1, null, $2)", [pg, { ...OFFER, code: "SECOND" }], /HG_RATE_LIMIT: 1/);
});

await check("a question reaches the owner, the answer reaches the asker, and visitors see only what the owner shows, without a name", async () => {
  const { owner, pg } = await shop(); await asOwner(); const [a, b] = [await member({ first_name: "Sample", last_name: "Asker" }), await member()];
  const q = await ask(a, pg);
  await enter(owner); same((await db.query("select who, status from horsegpt.page_questions($1)", [pg])).rows, [{ who: "Sample A.", status: "open" }], "owner's list");
  same(Number(await val("select count(*) from horsegpt.notifications where kind = 'page_question'")), 1, "owner told");
  await enter(b); await mustFail("select horsegpt.page_answer($1, 'Yes', true)", [q], /HG_NOT_YOURS/);
  await enter(owner); await db.query("select horsegpt.page_answer($1, 'Yes, noon to four', false)", [q]);
  const seen = async (u) => { await enter(u); return (await db.query("select answer, mine from horsegpt.page_answers($1)", [pg])).rows; };
  same(await seen(b), [], "kept between them"); same(await seen(a), [{ answer: "Yes, noon to four", mine: true }], "asker");
  await enter(owner); await db.query("select horsegpt.page_answer($1, 'Yes, noon to four', true)", [q]);
  same(await seen(b), [{ answer: "Yes, noon to four", mine: false }], "shown");
  await setting("page_questions_per_day", 1); await enter(a); await mustFail("select horsegpt.page_ask($1, 'Again?')", [pg], /HG_DAY_LIMIT/);
});

await check("under 18, blocked, or a page that isn't open: no question goes through", async () => {
  const { owner, pg } = await shop(); await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(15) }), b = await member();
  await enter(teen); await mustFail("select horsegpt.page_ask($1, 'Hello?')", [pg], /HG_ASK_PARENT/);
  await enter(owner); await db.query("insert into horsegpt.blocks (blocked) values ($1)", [b]); await enter(b); await mustFail("select horsegpt.page_ask($1, 'Hello?')", [pg], /HG_NOT_FOUND/);
  await asOwner(); await db.query("update horsegpt.feature_flags set enabled = false where key in ('page_questions', 'page_offers')");
  const c = await member(); await enter(c); await mustFail("select horsegpt.page_ask($1, 'Hello?')", [pg], /HG_OFF/); same((await db.query("select * from horsegpt.page_offers_live($1)", [pg])).rows, [], "switched off");
});

await check("a printed kit has one code; only the server counts a scan, and other pages can't touch it", async () => {
  const { owner, pg } = await shop(); await asOwner(); const b = await member();
  await enter(owner); const kit = await val("select horsegpt.kit_save($1, null, 'barn', 'Trims every Tuesday', null, null)", [pg]), code = await val("select code from horsegpt.studio_promo_kits where id = $1", [kit]);
  await mustFail("select horsegpt.kit_scan($1)", [code], /permission denied/);
  await asOwner(); await db.query("set local role service_role"); same((await val("select horsegpt.kit_scan($1)", [code])).startsWith("/profiles/p-"), true, "opens the page"); same(await val("select horsegpt.kit_scan('nothing1')"), null, "unknown code");
  await enter(b); await mustFail("select horsegpt.kit_drop($1)", [kit], /HG_NOT_YOURS/); same(Number(await val("select count(*) from horsegpt.studio_promo_kits")), 0, "not readable");
  await enter(owner); same(Number(await val("select scans from horsegpt.studio_promo_kits")), 1, "one scan");
});

const live = async (uid, pg) => { await enter(uid); return (await db.query("select my_pass, my_used, can_save from horsegpt.page_offers_live($1)", [pg])).rows[0]; };

await check("somebody who may have two can save the second once the first is used, and no third", async () => {
  const { owner, pg } = await shop(); await asOwner(); const a = await member(), id = await save(owner, pg, { per_person: 2 });
  same((await live(a, pg)).can_save, true, "none yet"); const one = await take(a, id); same(await live(a, pg), { my_pass: one, my_used: false, can_save: false }, "one in hand");
  await use(owner, pg, one); same(await live(a, pg), { my_pass: one, my_used: true, can_save: true }, "one used, one to go"); const two = await take(a, id);
  same(await live(a, pg), { my_pass: two, my_used: false, can_save: false }, "the second"); await use(owner, pg, two); same((await live(a, pg)).can_save, false, "both used");
});

await check("the printed code typed at the counter says what to do instead", async () => {
  const { owner, pg } = await shop(); await save(owner, pg); await enter(owner); await mustFail("select horsegpt.offer_use($1, $2)", [pg, "spring10"], /HG_PRINTED_CODE/); await enter(owner); await mustFail("select horsegpt.offer_use($1, 'NOPE99')", [pg], /HG_NO_PASS/);
});

await check("an offer runs until its last day is over everywhere in the United States", async () => {
  const { owner, pg } = await shop(); await asOwner(); const a = await member(); const hawaii = await val("select (now() at time zone 'Pacific/Honolulu')::date::text");
  const id = await save(owner, pg, { starts_on: hawaii, ends_on: hawaii }); same((await take(a, id)).length, 6, "still its last day in Hawaii");
  await asOwner(); await db.query("update horsegpt.page_offers set starts_on = $1::date - 3, ends_on = $1::date - 1", [hawaii]); await enter(a); same(Number(await val("select count(*) from horsegpt.page_offers_live($1)", [pg])), 0, "over the day after");
  same(await val("select horsegpt.day_last() <= horsegpt.day_first() and horsegpt.day_first() <= (now() at time zone 'UTC')::date"), true, "Hawaii, the east coast, then London");
  const quick = await save(owner, pg, { code: "TODAY1", ends_on: hawaii }); same(Boolean(quick), true, "ending today with no first day typed");
});

await finish();
