// A child's ads and words, calling off a deal, records and test shops behind closed doors, and booth sales as the till had them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_review.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { bid, lot } from "./harness/wave4-helpers.mjs";
import { ad, assert, block, call, deal, family, find, lines, member, no, nope, offer, one, product, q, row, run, service, shop, staff, told } from "./harness/market-helpers.mjs";

const QUIET = "Your parent has this message";
const SECRET = "Meet me behind the barn";
const change = (uid, id, set, value) => call(uid, `update horsegpt.listings set ${set} where id = $1 returning id`, value === undefined ? [id] : [id, value]);
const sees = async (uid, id) => (await find(uid)).includes(id);
const list = (uid, id) => call(uid, "select * from horsegpt.market_deals_list($1, false)", [id]);
const notes = (uid, id) => call(uid, "select * from horsegpt.market_case_list($1)", [id]);
/** Everything a member was told, as one text, to look for words that should not be there. */
const heard = async (uid) => JSON.stringify(await q("select title, body from horsegpt.notifications where user_id = $1", [uid]));
/** A teen selling to an adult: an ad with the parent's yes, and a deal on it. */
async function teenDeal() {
  const { parent, teen } = await family();
  const listing = await ad(teen);
  await run(parent, "listing_parent_answer", listing, true);
  const buyer = await member();
  const id = await run(buyer, "market_buy", listing, null);
  return { parent, teen, buyer, listing, id };
}

// ---------- 1a. A child's ad ----------
await check("a child's ad changed while it is down needs a new yes, whatever was changed", async () => {
  for (const [set, value] of [["title = $2", "Another horse"], ["description = $2", "New words"], ["price_cents = $2", 700000], ["video_url = $2", "https://example.test/v.mp4"]]) {
    const { parent, teen } = await family();
    const viewer = await member();
    const id = await ad(teen);
    assert(!(await sees(viewer, id)), "shown before the yes");
    await run(parent, "listing_parent_answer", id, true);
    assert(await sees(viewer, id), "not shown after the yes");
    await change(teen, id, "status = 'withdrawn'");
    await change(teen, id, set, value);
    await change(teen, id, "status = 'active'");
    assert((await row("listings", id)).parent_ok === "waiting" && !(await sees(viewer, id)), `live with the old yes after: ${set}`);
  }
});
await check("a child's live ad with a new video asks again; put back unchanged it does not", async () => {
  const { parent, teen } = await family();
  const id = await ad(teen);
  await run(parent, "listing_parent_answer", id, true);
  await change(teen, id, "status = 'withdrawn'");
  await change(teen, id, "status = 'active'");
  assert((await row("listings", id)).parent_ok === "yes", "asked again with nothing changed");
  await change(teen, id, "video_url = $2", "https://example.test/v.mp4");
  assert((await row("listings", id)).parent_ok === "waiting", "a new video kept the old yes");
});
await check("a child's draft marked sold is not shown to anyone else", async () => {
  const { teen } = await family();
  const viewer = await member();
  const id = await ad(teen, { status: "draft", photos: [] });
  await q("select set_config('horsegpt.allow_listing_system', 'on', true)");
  await q("update horsegpt.listings set status = 'sold', sold_at = now(), sold_cents = 1000 where id = $1", [id]);
  const [seen] = await call(viewer, "select horsegpt.can_view_listing($1) ok", [id]);
  assert(!seen.ok && !(await find(viewer, { sold: true })).includes(id), "shown");
});

// ---------- 1b. Words between an adult and a child ----------
await check("a problem: the child writes nothing, the adult's words go to the parent, who reads, answers and is told", async () => {
  const { parent, teen, buyer, id } = await teenDeal();
  await nope(teen, /HG_PARENT_WRITES/, "market_case_say", id, "hello", true);
  const before = await told(parent, "market_parent");
  await run(buyer, "market_case_say", id, SECRET, true);
  assert((await told(parent, "market_parent")) > before && (await heard(parent)).includes(SECRET), "parent not told the words");
  assert(!(await heard(teen)).includes(SECRET), "the child's notice has the words");
  const [mine] = await list(teen, id);
  assert(mine.quiet && mine.problem_reason === QUIET, JSON.stringify(mine));
  assert(!JSON.stringify(await notes(teen, id)).includes(SECRET), "the child reads the notes");
  assert(!JSON.stringify(await call(teen, "select id, body from horsegpt.market_case_notes where order_id = $1", [id])).includes(SECRET), "the child reads the notes table");
  const [orders] = await call(teen, "select problem_reason from horsegpt.tradingpost_orders where id = $1", [id]);
  assert(orders?.problem_reason !== SECRET, "the child reads the deal's row");
  const [theirs] = await list(parent, id);
  assert(theirs.side === "parent" && !theirs.quiet && JSON.stringify(await notes(parent, id)).includes(SECRET), "the parent can't read");
  await run(parent, "market_case_say", id, "I am the parent", false);
  assert(JSON.stringify(await notes(buyer, id)).includes("I am the parent"), "the buyer doesn't get the parent's answer");
  await nope(await member(), /HG_NOT_FOUND/, "market_case_say", id, "a stranger", false);
  await nope("anon", /permission denied/, "market_case_say", id, "signed out", false);
  assert((await list(await member(), id)).length === 0 && (await notes(await member(), id)).length === 0, "a stranger reads it");
});
await check("a visit: a child sends and gets no words; the parent is told, reads them and answers", async () => {
  const { parent, teen } = await family();
  const listing = await ad(teen);
  await run(parent, "listing_parent_answer", listing, true);
  const buyer = await member();
  const soon = new Date(Date.now() + 86_400_000).toISOString();
  const before = await told(parent, "market_parent");
  const id = await run(buyer, "market_visit_ask", listing, { kind: "visit", starts_at: soon, who: "Uncle Bob", note: SECRET });
  assert((await told(parent, "market_parent")) === before + 1 && (await heard(parent)).includes(SECRET), "parent not told");
  for (const text of [JSON.stringify(await call(teen, "select * from horsegpt.market_visits_list()")), JSON.stringify(await call(teen, "select * from horsegpt.market_visits")), await heard(teen)]) {
    assert(!text.includes(SECRET) && !text.includes("Uncle Bob"), `the child reads: ${text.slice(0, 200)}`);
  }
  const kids = await call(parent, "select * from horsegpt.market_visits_list(true)");
  assert(kids.length === 1 && kids[0].note === SECRET && kids[0].who === "Uncle Bob", "the parent can't read the visit");
  await nope(teen, /HG_PARENT_WRITES/, "market_visit_answer", id, "yes", "come alone");
  await run(parent, "market_visit_answer", id, "yes", "I will be there");
  assert((await row("market_visits", id)).answer === "I will be there", "the parent's answer");
  const theirs = await ad(await member());
  await nope(teen, /HG_PARENT_WRITES/, "market_visit_ask", theirs, { kind: "visit", starts_at: soon, note: "hi" });
  await run(teen, "market_visit_ask", theirs, { kind: "visit", starts_at: soon });
});
await check("offers and papers: no words from a child, none to a child, all of them to the parent", async () => {
  const { parent, teen } = await family();
  const seller = await member();
  const theirs = await ad(seller);
  await nope(teen, /HG_PARENT_WRITES/, "market_offer_make", theirs, 400000, "hi", null);
  const o = await offer(teen, theirs);
  await run(parent, "market_offer_parent", o, true);
  await run(seller, "market_offer_answer", o, "counter", 450000, SECRET);
  const seen = JSON.stringify(await call(teen, "select * from horsegpt.market_offers_list(null)")) + JSON.stringify(await call(teen, "select * from horsegpt.market_offers")) + (await heard(teen));
  assert(!seen.includes(SECRET) && (await heard(parent)).includes(SECRET), "a counter's words");
  const { teen: child, parent: mother, buyer, id } = await teenDeal();
  const paper = (await one("select id from horsegpt.dealpapers where order_id = $1", [id])).id;
  await nope(child, /HG_PARENT_WRITES/, "deal_paper_terms", paper, "words", "");
  await run(buyer, "deal_paper_terms", paper, SECRET, "");
  assert((await call(child, "select body from horsegpt.dealpapers where id = $1", [paper])).length === 0, "the child reads an open paper");
  const [read] = await call(mother, "select body from horsegpt.dealpapers where id = $1", [paper]);
  assert(read.body.includes(SECRET), "the parent can't read the paper");
});
await check("a question or a contact on a child's ad reaches the parent, not the child", async () => {
  const { parent, teen } = await family();
  const listing = await ad(teen);
  await run(parent, "listing_parent_answer", listing, true);
  const buyer = await member();
  await q("insert into horsegpt.listing_inquiries (listing_id, buyer_id, kind, body) values ($1, $2, 'question', $3)", [listing, buyer, SECRET]);
  const mine = await call(teen, "select * from horsegpt.my_listing_inquiries()");
  assert(mine.length === 1 && mine[0].body === QUIET && mine[0].dm_thread_id === null, JSON.stringify(mine));
  assert((await call(teen, "select body from horsegpt.listing_inquiries where listing_id = $1", [listing])).length === 0, "the child reads the table");
  assert((await call(buyer, "select body from horsegpt.listing_inquiries where listing_id = $1", [listing])).length === 1, "the buyer lost their own question");
  const before = await told(parent, "market_parent");
  await run(buyer, "listing_question_ask", listing, "Is she quiet to load?");
  assert((await told(parent, "market_parent")) === before + 1, "parent not told of a public question");
});
await check("a called-off reason and a shop note between an adult and a child", async () => {
  const { teen, parent, buyer, id } = await teenDeal();
  await run(buyer, "market_deal_cancel", id, SECRET);
  assert((await list(teen, id))[0].cancel_reason === QUIET && !(await heard(teen)).includes(SECRET), "the child reads why");
  assert(JSON.stringify(await notes(parent, id)).includes(SECRET), "the parent can't read why");
  const owner = await member();
  const s = await shop(owner);
  const p = await product(owner, s);
  await nope(teen, /HG_PARENT_WRITES/, "shop_order_place", s, lines([p.size, 1]), { note: "hi" });
});
await check("two adults, and a child with their own parent, still write to each other", async () => {
  const w = await deal();
  await run(w.buyer, "market_case_say", w.id, "It limps", true);
  assert((await list(w.seller, w.id))[0].problem_reason === "It limps", "adults");
  const { parent, teen } = await family();
  const listing = await ad(teen);
  await run(parent, "listing_parent_answer", listing, true);
  const id = await run(parent, "market_buy", listing, null);
  await run(teen, "market_case_say", id, "Mum, it limps", true);
  assert((await list(parent, id))[0].problem_reason === "Mum, it limps", "own parent");
});

// ---------- 1c. Online sales ----------
await check("online sales: a child's ad, a hidden ad and a child's sale are refused", async () => {
  const host = await member();
  const w = await lot(host);
  const { parent, teen } = await family();
  const add = (l) => ["insert into horsegpt.auction_lots (auction_id, listing_id, lot_no, opening_cents, increment_cents, ends_at) values ($1, $2, 2, 1000, 100, now() + interval '1 hour')", [w.auction, l]];
  const waiting = await ad(teen);
  await q("select set_config('horsegpt.allow_auction_system', 'on', true)");
  // the system itself is refused too, so no screen or job can get past it
  const system = async (l, why) => { await asOwner(); await mustFail(...add(l), why); };
  await system(waiting, /HG_ADULTS_ONLY/);
  await run(parent, "listing_parent_answer", waiting, true);
  await system(waiting, /HG_ADULTS_ONLY/);
  const hidden = await ad(host);
  await q("update horsegpt.listings set hidden_at = now() where id = $1", [hidden]);
  await system(hidden, /HG_AD_DOWN/);
  await no(teen, /HG_ADULTS_ONLY|row-level security/, "insert into horsegpt.auctions (title, starts_at, ends_at, status) values ('Teen sale', now(), now() + interval '1 day', 'live')");
});
await check("online sales: a lot whose ad went bad takes no bid and opens no deal", async () => {
  const w = await lot(await member());
  const bidder = await member();
  await bid(bidder, w.lot, 100000);
  await q("update horsegpt.listings set hidden_at = now() where id = $1", [w.listing]);
  await nope(await member(), /HG_/, "place_bid", w.lot, 200000, null);
  await q("select set_config('horsegpt.allow_auction_system', 'on', true)");
  await q("update horsegpt.auction_lots set ends_at = now() - interval '1 second' where id = $1", [w.lot]);
  await service("market_tick");
  assert((await q("select 1 from horsegpt.tradingpost_orders where listing_uuid = $1", [w.listing])).length === 0, "a deal was opened");
});

// ---------- 2. Calling off ----------
await check("calling off: once anything moved one side asks and the other agrees", async () => {
  for (const [side, step] of [["buyer", "sent_money"], ["seller", "got_money"], ["seller", "handed"], ["buyer", "got_item"]]) {
    const w = await deal();
    await run(w[side], "market_deal_step", w.id, step);
    assert((await run(w.seller, "market_deal_cancel", w.id, "Changed my mind")) === "asked", step);
    assert((await row("tradingpost_orders", w.id)).cancelled_at === null && (await told(w.buyer, "deal_off_ask")) === 1, "off with one side");
    await nope(w.seller, /HG_ASKED/, "market_deal_cancel", w.id, "again");
    await nope(await member(), /HG_NOT_FOUND/, "market_deal_cancel", w.id, "a stranger");
    assert((await run(w.buyer, "market_deal_cancel", w.id, "")) === "off", "agreeing");
    assert((await row("tradingpost_orders", w.id)).cancelled_at !== null, "not off");
  }
});
await check("calling off: a deposit or an open problem counts too, a step clears the ask, staff can always", async () => {
  const w = await deal();
  await q("update horsegpt.tradingpost_orders set deposit_at = now() where id = $1", [w.id]);
  assert((await run(w.seller, "market_deal_cancel", w.id, "Changed my mind")) === "asked", "deposit");
  await run(w.buyer, "market_deal_step", w.id, "sent_money");
  const o = await row("tradingpost_orders", w.id);
  assert(o.cancel_asked_at === null && o.cancel_reason === null, "the ask stayed after a step");
  const x = await deal();
  await run(x.buyer, "market_case_say", x.id, "It limps", true);
  assert((await run(x.seller, "market_deal_cancel", x.id, "Changed my mind")) === "asked", "problem");
  assert((await run(await staff(), "market_deal_cancel", x.id, "Decided by staff")) === "off", "staff");
});
await check("calling off: before anything moved either side does it, and a called-off deal can still be reported", async () => {
  const w = await deal();
  assert((await run(w.seller, "market_deal_cancel", w.id, "Changed my mind")) === "off", "one side is enough");
  await run(w.buyer, "market_case_say", w.id, "I had already paid", true);
  assert((await list(w.buyer, w.id))[0].problem_reason === "I had already paid", "not reported");
});
await check("calling off a shop order: goods that left stay out of stock, others go back, and the code is free again", async () => {
  for (const sent of [false, true]) {
    const owner = await member();
    const buyer = await member();
    const s = await shop(owner);
    const p = await product(owner, s, { stock: 5 });
    await run(owner, "shop_code_save", s, { code: "SAVE10", percent_off: 10, uses_max: 1 });
    const id = await run(buyer, "shop_order_place", s, lines([p.size, 2]), { code: "SAVE10", ship: true, ship_to: "1 Sample Road, Sampletown UT" });
    const o = await row("shop_orders", id);
    if (sent) await run(owner, "shop_order_move", id, "sent", "UPS", "1Z");
    assert((await run(buyer, "market_deal_cancel", o.deal_id, "No need")) === (sent ? "asked" : "off"), "asked or off");
    if (sent) await run(owner, "market_deal_cancel", o.deal_id, "");
    assert((await row("shop_variants", p.size)).stock === (sent ? 3 : 5), `stock, sent ${sent}`);
    assert((await row("shop_codes", o.code_id)).uses === 0, "the code stays used");
  }
});

// ---------- 3. Old doors ----------
await check("a horse's records open only with the ad", async () => {
  const seller = await member();
  const viewer = await member();
  const listing = await ad(seller);
  const [horse] = await call(seller, "insert into horsegpt.animals (name, sex, visibility) values ('Sample Mare', 'mare', 'members') returning id");
  await q("insert into horsegpt.care_records (animal_id, created_by, area_code, kind, title, occurred_on) values ($1, $2, 'health', 'vet_visit', 'Colic in May', current_date)", [horse.id, seller]);
  await q("update horsegpt.listings set animal_id = $2, share_records = true where id = $1", [listing, horse.id]);
  const records = async (who) => (await call(who, "select * from horsegpt.listing_shared_records($1)", [listing])).length;
  assert((await records(viewer)) === 1, "an open ad shows them");
  for (const set of ["hidden_at = now()", "audience = 'followers'", "parent_ok = 'waiting'"]) {
    await q("savepoint s");
    await q(`update horsegpt.listings set ${set} where id = $1`, [listing]);
    assert((await records(viewer)) === 0, `shown with ${set}`);
    await q("rollback to savepoint s");
  }
  await block(seller, viewer);
  assert((await records(viewer)) === 0 && (await records(seller)) === 1, "blocked, or lost to the seller");
});
await check("a test account's shop is not shown to real members", async () => {
  const owner = await member();
  const s = await shop(owner);
  const p = await product(owner, s);
  const viewer = await member();
  const seen = async () => (await call(viewer, "select id from horsegpt.shops where id = $1", [s])).length + (await call(viewer, "select id from horsegpt.shop_products where id = $1", [p.id])).length;
  assert((await seen()) === 2, "a real shop is hidden");
  await q("update horsegpt.accounts set is_test = true where user_id = $1", [owner]);
  assert((await seen()) === 0, "a test shop is shown");
});

// ---------- 4. Booth ----------
await check("booth: the price and name from the till are kept, also for a product that is gone or unknown", async () => {
  const owner = await member();
  const s = await shop(owner);
  const p = await product(owner, s, { price_cents: 4000, stock: 5 });
  const rival = await member();
  const other = await product(rival, await shop(rival));
  const sale = async (key, ...l) => row("shop_orders", await run(owner, "shop_booth_sale", s, key, JSON.stringify(l), { how: "cash" }));
  const line = async (o) => one("select * from horsegpt.shop_order_lines where order_id = $1", [o.id]);
  const a = await sale("key-old-price", { variant: p.size, qty: 1, title: "Sample halter", price_cents: 2500 });
  assert(a.total_cents === 2500 && (await line(a)).price_cents === 2500, `saved at ${a.total_cents}`);
  await q("update horsegpt.shop_products set status = 'gone' where id = $1", [p.id]);
  const b = await sale("key-gone-item", { variant: p.size, qty: 2, title: "Sample halter", price_cents: 2500 });
  assert(b.total_cents === 5000, "a gone product was refused");
  const c = await sale("key-unknown-1", { variant: randomUUID(), qty: 1, title: "Old lead rope", price_cents: 900 });
  assert(c.total_cents === 900 && (await line(c)).title === "Old lead rope", "an unknown product was refused");
  const d = await sale("key-other-shop", { variant: other.size, qty: 1, title: "Theirs", price_cents: 100 });
  assert((await line(d)).product_id === null && (await row("shop_variants", other.size)).stock === 5, "another shop's stock was touched");
});
await finish();
