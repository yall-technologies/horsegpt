// Finding ads (20261225210100): search, notices, parents, questions, reports, boards, wanted ads.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_find.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { group } from "./harness/social-helpers.mjs";
import { ad, assert, block, call, enter, family, find, flag, member, no, nope, one, q, row, run, save, service, setting, staff, told } from "./harness/market-helpers.mjs";

// These two are for the database's own use: a member who could ask them would learn who blocked or follows whom.
const owned = async (sql, args) => { await asOwner(); return (await db.query(sql, args)).rows; };
const open = async (id, uid) => (await owned("select horsegpt.listing_open_to($1, $2) ok", [id, uid]))[0].ok;

await check("can_view_listing and listing_open_to: members yes; signed out, blocked, non-followers no", async () => {
  const [seller, buyer, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  assert((await run(buyer, "can_view_listing", id)) && (await open(id, buyer)), "open to buyer");
  await nope("anon", /permission denied/, "can_view_listing", id);
  await nope("anon", /permission denied/, "listing_open_to", id, buyer);
  await nope(buyer, /permission denied/, "listing_open_to", id, seller);
  await block(seller, other);
  assert(!(await run(other, "can_view_listing", id)) && !(await open(id, other)), "blocked sees nothing");
  await q("update horsegpt.listings set audience = 'followers' where id = $1", [id]);
  assert(!(await open(id, buyer)), "followers only");
  await q("update horsegpt.listings set audience = 'members', held_at = now() where id = $1", [id]);
  assert(!(await run(buyer, "can_view_listing", id)) && (await run(seller, "can_view_listing", id)), "hidden from buyers, not the seller");
});
await check("market_find: a member finds live ads; blocked members don't; a hidden sold price stays hidden", async () => {
  const [seller, buyer, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  await no("anon", /permission denied/, "select horsegpt.market_find('{}')");
  await block(seller, other);
  assert((await find(buyer)).includes(id), "buyer finds it");
  assert(!(await find(other)).includes(id), "blocked");
  await q("update horsegpt.listings set status = 'sold', sold_cents = 100, hide_sold_price = true where id = $1", [id]);
  const [sold] = await call(buyer, "select * from horsegpt.market_find('{\"sold\":\"true\"}')");
  assert(sold.id === id && sold.price_cents === null, "price hidden");
});
await check("market_ad_fits, market_num, listing_section, market_miles, ad_up_days: values, and signed out refused", async () => {
  const seller = await member();
  const id = await ad(seller);
  const fits = async (f) => (await owned("select horsegpt.market_ad_fits(l, $2, $3) f from horsegpt.listings l where id = $1", [id, f, seller]))[0].f;
  assert((await fits({ maxPrice: "6000", q: "sorrel" })) && !(await fits({ maxPrice: "10" })) && (await fits({ maxPrice: "abc", miles: [[1]] })), "filters read");
  assert((await run(seller, "market_num", "12.5")) === "12.5" && (await run(seller, "market_num", "x")) === null, "market_num");
  assert((await run(seller, "listing_section", "equipment", { category: "Hay and feed" })) === "feed", "section");
  assert((await run(seller, "market_miles", 40, -111, 40, -111)) === 0, "miles");
  assert((await run(seller, "ad_up_days")) === 36500, "up days");
  for (const [fn, ...a] of [["market_num", "1"], ["listing_section", "tack", {}], ["market_miles", 1, 1, 1, 1], ["ad_up_days"]]) await nope("anon", /permission denied/, fn, ...a);
  await no("anon", /permission denied/, "select horsegpt.market_ad_fits(null::horsegpt.listings, '{}', null)");
});
await check("market_usual_price: nothing under the minimum, then the middle of what sold; signed out refused", async () => {
  const [seller, buyer] = [await member(), await member()];
  await setting("big_ads_per_day", 50);
  await setting("comps_min", 2);
  const ids = [await ad(seller), await ad(seller)];
  const sql = "select * from horsegpt.market_usual_price('horse_sale', '{}', null, null, null)";
  assert((await call(buyer, sql)).length === 0, "no sales yet");
  for (const id of ids) await q("update horsegpt.listings set status = 'sold' where id = $1", [id]);
  assert(Number((await call(buyer, sql))[0].middle_cents) === 500000, "middle");
  await no("anon", /permission denied/, sql);
});
await check("guard_listing and note_price_change: price history is kept; views and featured can't be set; bad photos refused", async () => {
  const [seller, other] = [await member(), await member()];
  const id = await ad(seller);
  await enter(seller);
  await db.query("update horsegpt.listings set price_cents = 400000 where id = $1", [id]);
  assert(Number((await row("listings", id)).drop_from_cents) === 500000, "drop noted");
  assert((await q("select 1 from horsegpt.listing_price_changes where listing_id = $1", [id])).length === 1, "history");
  await no(seller, /permission denied|HG_LISTING_LOCKED/, "update horsegpt.listings set views = 9 where id = $1", [id]);
  await no(seller, /HG_LISTING_PHOTO/, "update horsegpt.listings set photos = $2 where id = $1", [id, JSON.stringify([{ path: `${other}/a.jpg` }])]);
  await no(seller, /permission denied/, "insert into horsegpt.listing_price_changes (listing_id) values ($1)", [id]);
});
await check("listing_touch and listing_private_save: the seller only, live ads only, not too soon", async () => {
  const [seller, other] = [await member(), await member()];
  const id = await ad(seller);
  await nope(seller, /HG_TOO_SOON/, "listing_touch", id, "top");
  await run(seller, "listing_touch", id, "still");
  await q("update horsegpt.listings set live_at = now() - interval '30 days', created_at = now() - interval '30 days' where id = $1", [id]);
  await q("update horsegpt.listings set live_at = now() - interval '30 days' where id = $1", [id]);
  await run(seller, "listing_private_save", id, { min_offer_cents: 100, note: "mine" });
  assert((await call(other, "select * from horsegpt.listing_private")).length === 0, "others can't read");
  for (const who of [other, "anon"]) {
    await nope(who, /HG_NOT_YOURS|permission denied/, "listing_touch", id, "still");
    await nope(who, /HG_NOT_YOURS|permission denied/, "listing_private_save", id, {});
  }
  await q("update horsegpt.listings set status = 'withdrawn' where id = $1", [id]);
  await nope(seller, /HG_NOT_LIVE/, "listing_touch", id, "still");
});
await check("an under-18 ad waits for a parent: market_tell_parents, guard_listing_minor, listing_parent_answer", async () => {
  const { parent, teen } = await family();
  const buyer = await member();
  const id = await ad(teen);
  assert((await row("listings", id)).parent_ok === "waiting" && !(await open(id, buyer)), "waits");
  assert((await told(parent, "market_parent")) === 1, "parent told");
  await nope(teen, /permission denied/, "market_tell_parents", teen, "x", "/", id);
  for (const who of [teen, buyer, "anon"]) await nope(who, /HG_NOT_PARENT|permission denied/, "listing_parent_answer", id, true);
  await run(parent, "listing_parent_answer", id, true);
  assert(await open(id, buyer), "live after yes");
  await nope(parent, /HG_ANSWERED/, "listing_parent_answer", id, false);
  await flag("market_minors", false);
  await mustFail("update horsegpt.listings set title = 'New title' where id = $1", [id], /HG_ADULTS_ONLY/);
});
await check("a teen can't change an approved ad while it is down and put it back without a new parent yes", async () => {
  const { parent, teen } = await family();
  const id = await ad(teen);
  await run(parent, "listing_parent_answer", id, true);
  await enter(teen);
  await db.query("update horsegpt.listings set status = 'draft' where id = $1", [id]);
  await db.query("update horsegpt.listings set title = 'Something else', price_cents = 100 where id = $1", [id]);
  await db.query("update horsegpt.listings set status = 'active' where id = $1", [id]);
  assert((await row("listings", id)).parent_ok === "waiting", `parent_ok is ${(await row("listings", id)).parent_ok}`);
});
await check("questions: ask, list, answer, drop, and each refused for the wrong person, words or time", async () => {
  const [seller, asker, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  const qid = await run(asker, "listing_question_ask", id, "Does she load?");
  await nope(seller, /HG_OWN_LISTING/, "listing_question_ask", id, "My own?");
  await nope(asker, /HG_BAD_BODY/, "listing_question_ask", id, "a");
  for (const who of [asker, other, "anon"]) await nope(who, /HG_NOT_YOURS|permission denied/, "listing_question_answer", qid, "Yes");
  await nope(other, /HG_NOT_YOURS/, "listing_question_drop", qid);
  await nope("anon", /permission denied/, "listing_question_drop", qid);
  await nope("anon", /permission denied/, "listing_question_ask", id, "Hello?");
  await run(seller, "listing_question_answer", qid, "Yes");
  const list = "select * from horsegpt.listing_questions_list($1)";
  assert((await call(other, list, [id]))[0].answer === "Yes", "listed");
  await no("anon", /permission denied/, list, [id]);
  await block(seller, other);
  assert((await call(other, list, [id])).length === 0, "blocked sees none");
  await run(seller, "listing_question_drop", qid);
  assert((await call(asker, list, [id])).length === 0, "hidden");
  const q2 = await run(asker, "listing_question_ask", id, "Second one?");
  await run(asker, "listing_question_drop", q2);
  await flag("market_questions", false);
  await nope(asker, /HG_OFF/, "listing_question_ask", id, "Still?");
});
await check("reports: listing_report, listing_reports_open, listing_report_decide", async () => {
  const [seller, a, boss] = [await member(), await member(), await staff()];
  const id = await ad(seller);
  await setting("ad_reports_to_hide", 1);
  await nope(seller, /HG_OWN_LISTING/, "listing_report", id, "scam", "");
  await nope(a, /check constraint/, "listing_report", id, "rubbish", "");
  await nope("anon", /permission denied/, "listing_report", id, "scam", "");
  await run(a, "listing_report", id, "scam", "bad");
  const held = await row("listings", id);
  assert(held.held_at && !held.hidden_at && held.status === "active" && !(await open(id, a)), "held: nobody else sees it, and it keeps its place");
  const mine = async () => (await call(seller, "select held, taken from horsegpt.my_ad_numbers() where listing_id = $1", [id]))[0];
  assert((await mine()).held && !(await mine()).taken, "the seller is told it is held");
  await no(seller, /permission denied/, "update horsegpt.listings set held_at = null where id = $1", [id]);
  assert((await call(seller, "select * from horsegpt.listing_reports")).length === 0, "seller can't see who reported");
  for (const who of [a, seller, "anon"]) {
    await nope(who, /HG_ADMIN_ONLY|permission denied/, "listing_reports_open");
    await nope(who, /HG_ADMIN_ONLY|permission denied/, "listing_report_decide", id, true, "fine");
  }
  assert((await call(boss, "select * from horsegpt.listing_reports_open()")).length === 1, "desk");
  await nope(boss, /HG_REASON/, "listing_report_decide", id, true, " ");
  await run(boss, "listing_report_decide", id, true, "fine");
  const back = await row("listings", id);
  assert(!back.held_at && !back.hidden_at && back.status === "active" && String(back.live_at) === String(held.live_at) && (await open(id, a)), "back up as it was");
  await run(a, "listing_report", id, "scam", "again");
  await run(boss, "listing_report_decide", id, false, "A scam");
  const down = await row("listings", id);
  assert(!down.held_at && down.hidden_at && down.hidden_by === boss && down.status === "withdrawn" && (await mine()).taken, "taken down");
  assert((await told(seller, "ad_removed")) === 1 && (await call(boss, "select * from horsegpt.listing_reports_open()")).length === 0, "told, and off the desk");
});
await check("reports: an ad in an open deal keeps its place while staff look", async () => {
  const [seller, buyer, a, boss] = [await member(), await member(), await member(), await staff()];
  await setting("ad_reports_to_hide", 1);
  const id = await ad(seller);
  await run(buyer, "market_buy", id, null);
  await q("insert into horsegpt.listing_reports (listing_id, reporter, reason) values ($1, $2, 'scam')", [id, a]);
  await q("update horsegpt.listings set held_at = now() where id = $1", [id]);
  assert((await row("listings", id)).status === "pending", "still in the deal");
  await run(boss, "listing_report_decide", id, true, "Fine");
  const l = await row("listings", id);
  assert(!l.held_at && l.status === "pending", "the deal goes on");
});
await check("an admin can't decide the reports on their own ad", async () => {
  const [boss, a] = [await staff(), await member()];
  const id = await ad(boss);
  await run(a, "listing_report", id, "scam", "");
  await nope(boss, /HG_OWN/, "listing_report_decide", id, true, "it's fine");
});
await check("listing_groups_set: own ad, joined groups only", async () => {
  const [seller, other] = [await member(), await member()];
  const id = await ad(seller);
  const mine = await group(seller);
  const theirs = await group(other);
  assert((await run(seller, "listing_groups_set", id, [mine])) === 1, "set");
  await nope(seller, /HG_NOT_IN_GROUP/, "listing_groups_set", id, [theirs]);
  await nope(other, /HG_NOT_YOURS/, "listing_groups_set", id, []);
  await nope("anon", /permission denied/, "listing_groups_set", id, []);
  await flag("market_group_boards", false);
  await nope(seller, /HG_OFF/, "listing_groups_set", id, [mine]);
});
await check("wanted ads: want_save, wants_find, want_answer, want_close", async () => {
  const [buyer, seller, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  const want = await run(buyer, "want_save", null, { title: "A quiet horse", filters: {} });
  await nope(other, /HG_NOT_FOUND/, "want_save", want, { title: "Taken over" });
  await nope(buyer, /HG_BAD_BODY/, "want_save", null, { title: "x" });
  await nope("anon", /permission denied/, "want_save", null, { title: "A horse" });
  const list = "select * from horsegpt.wants_find('{}')";
  assert((await call(seller, list))[0].my_ads === 1, "my ads counted");
  await no("anon", /permission denied/, list);
  await nope(other, /HG_NOT_FOUND/, "want_answer", want, id, "hi");
  await nope("anon", /permission denied/, "want_answer", want, id, "hi");
  await run(seller, "want_answer", want, id, "hi");
  await nope(seller, /HG_ANSWERED/, "want_answer", want, id, "again");
  for (const who of [other, "anon"]) await nope(who, /HG_NOT_FOUND|permission denied/, "want_close", want, true);
  await run(buyer, "want_close", want, true);
  await nope(seller, /HG_NOT_FOUND/, "want_answer", want, id, "late");
});
await check("want_answer refuses a wanted ad whose time has run out", async () => {
  const [buyer, seller] = [await member(), await member()];
  const id = await ad(seller);
  const want = await run(buyer, "want_save", null, { title: "A quiet horse" });
  await q("update horsegpt.market_wants set closes_at = now() - interval '1 day' where id = $1", [want]);
  await nope(seller, /HG_/, "want_answer", want, id, "hi");
});
await check("market_alerts_run: the job only; a saved search and a saver are told of a new ad and a price drop", async () => {
  const [seller, buyer] = [await member(), await member()];
  await enter(buyer);
  await db.query("insert into horsegpt.listing_alerts (label, filters, how_often) values ('Any', '{}', 'now')");
  await q("update horsegpt.listing_alerts set created_at = now() - interval '1 hour'");
  const id = await ad(seller);
  await save(buyer, id);
  await q("update horsegpt.listings set drop_from_cents = 600000, dropped_at = now() - interval '10 minutes' where id = $1", [id]);
  for (const who of [buyer, "anon"]) await nope(who, /permission denied/, "market_alerts_run");
  await service("market_alerts_run");
  assert((await told(buyer, "ad_match")) === 1 && (await told(buyer, "ad_price_drop")) === 1, "told");
});

await finish();
