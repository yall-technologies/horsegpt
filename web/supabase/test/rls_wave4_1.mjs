// Row-level security tests for wave 4: market ads, inquiries, reviews, featured ads, online auctions,
// stallion directory, booking requests and breeding additions (migration 20261217050000_horsegpt_wave4_market.sql).
// Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave4_1.mjs
// Part 1 of 2.
import { readPhoto } from "./harness/read-photo.mjs";
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, rows, count, member, memberNo, ad, lot, bid, setPrices } from "./harness/wave4-helpers.mjs";

// ---------------------------------------------------------------------------
// signed-out visitors
// ---------------------------------------------------------------------------
await check("signed-out visitors get nothing from the wave 4 tables and functions", async () => {
  const seller = await member();
  await ad(seller);
  await as("anon", null);
  for (const t of ["listings", "listing_saves", "listing_alerts", "listing_inquiries", "seller_reviews", "auctions",
    "auction_lots", "auction_bids", "listing_feature_orders"]) {
    await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  }
  for (const t of ["auction_reserves", "auction_leaders", "auction_bidders", "listing_views"]) {
    await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  }
  for (const f of ["horsegpt.market_search()", "horsegpt.market_listing(gen_random_uuid())",
    "horsegpt.listing_contact(gen_random_uuid(), 'question', 'hi')", "horsegpt.my_listing_inquiries()",
    "horsegpt.stallion_directory()", "horsegpt.stallion_booking_request(gen_random_uuid(), null, 'Mare')",
    "horsegpt.breeding_board()", "horsegpt.place_bid(gen_random_uuid(), 100)",
    "horsegpt.auction_lots_view(gen_random_uuid())", "horsegpt.feature_listing_start(gen_random_uuid(), 7)",
    "horsegpt.svc_feature_order_paid(gen_random_uuid())", "horsegpt.market_tick()", "horsegpt.member_label(gen_random_uuid())"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
  await mustFail(`select 1 from storage.objects where bucket_id = 'listings'`, [], /permission denied/);
});
// ---------------------------------------------------------------------------
// ads
// ---------------------------------------------------------------------------
await check("members read active ads only; the seller sees their drafts; search shows a label, never a name", async () => {
  const seller = await member();
  const buyer = await member();
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '50' where key = 'big_ads_per_day'`); // this seller posts more high-price ads than a day allows
  const live = await ad(seller, { title: "Bay gelding" });
  const draft = await ad(seller, { title: "Draft ad", status: "draft" });
  const old = await ad(seller, { title: "Old ad" });
  await asOwner();
  await db.query(`update horsegpt.listings set expires_at = now() - interval '1 day' where id = $1`, [old]);
  await as("authenticated", buyer);
  const seen = (await rows(`select id from horsegpt.listings`)).map((r) => r.id);
  assert(seen.includes(live) && !seen.includes(draft) && seen.length === 1, `buyer saw ${seen.length} ads`);
  const s = await rows(`select * from horsegpt.market_search()`);
  assert(s.length === 1 && s[0].id === live, "search shows the one live ad");
  const no = await memberNo(seller);
  assert(s[0].seller_label === `Member ${no}`, `label ${s[0].seller_label}`);
  assert(!JSON.stringify(s).includes("example.test") && !JSON.stringify(s).includes("Rider"), "no email or name in search");
  await as("authenticated", buyer);
  assert((await rows(`select * from horsegpt.market_listing($1)`, [draft])).length === 0, "draft hidden from buyer");
  const one1 = await one(`select * from horsegpt.market_listing($1)`, [live]);
  assert(one1.views === 1 && one1.is_mine === false, "one view counted");
  await db.query(`select * from horsegpt.market_listing($1)`, [live]);
  assert((await one(`select views from horsegpt.listings where id = $1`, [live])).views === 1, "one view per member per day");
  await as("authenticated", seller);
  assert((await count(`select count(*) n from horsegpt.listings`)) === 3, "seller sees all their ads");
  // a farm page name is shown when the ad is posted for the page
  const farm = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Cedar Creek Ranch') returning id`,
    [`p-${randomUUID().slice(0, 8)}`])).id;
  const farmAd = await ad(seller, { profile_id: farm, title: "Ranch horse" });
  await as("authenticated", buyer);
  const fa = await one(`select * from horsegpt.market_listing($1)`, [farmAd]);
  assert(fa.seller_label === "Cedar Creek Ranch" && fa.seller_profile_slug, `farm label ${fa.seller_label}`);
  const lease = await ad(seller, { kind: "horse_lease", title: "Lease mare" });
  const ls = await rows(`select id from horsegpt.market_search(p_kind => 'lease_share')`);
  assert(ls.length === 1 && ls[0].id === lease, "lease_share filter");
});
await check("sellers edit only their own ads, cannot set featured or views, and photos must be in their own folder", async () => {
  const seller = await member();
  const other = await member();
  const id = await ad(seller);
  await as("authenticated", other);
  const r = await db.query(`update horsegpt.listings set title = 'Hijacked' where id = $1`, [id]);
  assert(r.rowCount === 0, "another member changed the ad");
  assert((await db.query(`delete from horsegpt.listings where id = $1`, [id])).rowCount === 0, "another member deleted the ad");
  await as("authenticated", seller);
  await db.query(`update horsegpt.listings set title = 'Sorrel mare, 8' where id = $1`, [id]);
  await mustFail(`update horsegpt.listings set featured_until = now() + interval '30 days' where id = $1`, [id], /permission denied/);
  await mustFail(`update horsegpt.listings set views = 999 where id = $1`, [id], /permission denied/);
  await mustFail(`update horsegpt.listings set seller_id = $2 where id = $1`, [id, other], /permission denied/);
  await mustFail(`insert into horsegpt.listings (kind, title, featured_until) values ('tack', 'Saddle', now())`, [], /permission denied/);
  // the guard holds even when the column grant is bypassed by a definer path
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: seller, role: "authenticated" })]);
  await mustFail(`update horsegpt.listings set featured_until = now() + interval '30 days' where id = $1`, [id], /HG_LISTING_LOCKED/);
  await as("authenticated", seller);
  await mustFail(`update horsegpt.listings set photos = $2 where id = $1`,
    [id, JSON.stringify([{ path: `${other}/x.jpg` }])], /HG_LISTING_PHOTO/);
  await mustFail(`insert into horsegpt.listings (kind, status, title) values ('horse_sale', 'active', 'No photo horse')`, [], /HG_LISTING_INCOMPLETE/);
  await db.query(`insert into horsegpt.listings (kind, status, title) values ('tack', 'active', 'Roping saddle')`);
  // storage: own folder only; buyers read photos of live ads only
  const path = `${seller}/${randomUUID()}.jpg`;
  await db.query(`insert into storage.objects (bucket_id, name) values ('listings', $1)`, [path]);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('listings', $1)`, [`${other}/y.jpg`], /row-level security/);
  await asOwner();
  await readPhoto(db, path);
  await as("authenticated", seller);
  await db.query(`update horsegpt.listings set photos = $2 where id = $1`, [id, JSON.stringify([{ path }])]);
  const hidden = `${seller}/${randomUUID()}.jpg`;
  await db.query(`insert into storage.objects (bucket_id, name) values ('listings', $1)`, [hidden]);
  await as("authenticated", other);
  const vis = (await rows(`select name from storage.objects where bucket_id = 'listings'`)).map((x) => x.name);
  assert(vis.includes(path) && !vis.includes(hidden), "buyer sees only photos on live ads");
});
await check("featured ads: free for everyone by default (Kinnon, Dec 16): featured at once, no checkout", async () => {
  const seller = await member();
  const id = await ad(seller);
  await as("authenticated", seller);
  const order = (await one(`select horsegpt.feature_listing_start($1, 7) o`, [id])).o;
  const o = await one(`select amount_cents, status from horsegpt.listing_feature_orders where id = $1`, [order]);
  assert(Number(o.amount_cents) === 0 && o.status === "paid", "free and featured at once");
  const l = await one(`select featured_until from horsegpt.listings where id = $1`, [id]);
  assert(l.featured_until && new Date(l.featured_until) > new Date(), "featured now");
});
await check("featured ads (paid path switched on): only through a paid order (service role); members start orders for their own live ad", async () => {
  await setPrices({ "7": 1500, "30": 4500 });
  const seller = await member();
  const other = await member();
  const id = await ad(seller);
  await as("authenticated", other);
  await mustFail(`select horsegpt.feature_listing_start($1, 7)`, [id], /HG_NOT_FOUND/);
  await as("authenticated", seller);
  await mustFail(`select horsegpt.feature_listing_start($1, 3)`, [id], /HG_BAD_DAYS/);
  const order = (await one(`select horsegpt.feature_listing_start($1, 7) o`, [id])).o;
  const o = await one(`select amount_cents, status from horsegpt.listing_feature_orders where id = $1`, [order]);
  assert(Number(o.amount_cents) === 1500 && o.status !== "paid", "order priced from settings, not paid");
  await mustFail(`select horsegpt.svc_feature_order_paid($1)`, [order], /permission denied/);
  await as("service_role", null);
  await db.query(`select horsegpt.svc_feature_order_paid($1, 'cs_test')`, [order]);
  await as("authenticated", other);
  const s = await rows(`select id, featured from horsegpt.market_search(p_sort => 'featured')`);
  assert(s[0].id === id && s[0].featured === true, "featured ad first");
});
await check("featured ads (paid path switched on): free in the first month of a paid plan; priced again after 30 days", async () => {
  await setPrices({ "7": 1500, "30": 4500 });
  const seller = await member();
  const id = await ad(seller);
  await asOwner();
  const plan = (await one(`select slug from horsegpt.plans where slug <> 'free' order by slug limit 1`)).slug;
  const sub = (await one(`insert into horsegpt.subscriptions (account_id, plan_slug, status, stripe_subscription_id)
    values ($1, $2, 'active', 'sub_w4free' || substr(md5(random()::text), 1, 10)) returning id`, [seller, plan])).id;
  await as("authenticated", seller);
  const order = (await one(`select horsegpt.feature_listing_start($1, 30) o`, [id])).o;
  const o = await one(`select amount_cents, status from horsegpt.listing_feature_orders where id = $1`, [order]);
  assert(Number(o.amount_cents) === 0 && o.status === "paid", "free and paid at once in the first month");
  const l = await one(`select featured_until from horsegpt.listings where id = $1`, [id]);
  assert(l.featured_until && new Date(l.featured_until) > new Date(Date.now() + 29 * 86400000), "featured for 30 days");
  await asOwner();
  await db.query(`update horsegpt.subscriptions set created_at = now() - interval '40 days' where id = $1`, [sub]);
  await as("authenticated", seller);
  const order2 = (await one(`select horsegpt.feature_listing_start($1, 7) o`, [id])).o;
  const o2 = await one(`select amount_cents, status from horsegpt.listing_feature_orders where id = $1`, [order2]);
  assert(Number(o2.amount_cents) === 1500 && o2.status === "pending", "after the first month the price applies");
});
// ---------------------------------------------------------------------------
// inquiries and reviews
// ---------------------------------------------------------------------------
await check("inquiries: buyer and seller only; a DM and a sales lead with a member label; buyer can only close", async () => {
  const seller = await member();
  const buyer = await member();
  const third = await member();
  const id = await ad(seller);
  await as("authenticated", seller);
  await mustFail(`select horsegpt.listing_contact($1, 'question', 'Is she sound?')`, [id], /HG_OWN_LISTING/);
  await as("authenticated", buyer);
  await mustFail(`select horsegpt.listing_contact($1, 'offer', 'Here is my offer')`, [id], /HG_BAD_OFFER/);
  const inq = (await one(`select horsegpt.listing_contact($1, 'offer', 'Would you take this?', 1200000) i`, [id])).i;
  assert((await count(`select count(*) n from horsegpt.listing_inquiries`)) === 1, "buyer sees own inquiry");
  await mustFail(`update horsegpt.listing_inquiries set status = 'accepted' where id = $1`, [inq], /HG_INQUIRY_LOCKED|permission denied/);
  await as("authenticated", third);
  assert((await count(`select count(*) n from horsegpt.listing_inquiries`)) === 0, "third member sees nothing");
  assert((await rows(`select * from horsegpt.my_listing_inquiries()`)).length === 0, "third member has no leads");
  await as("authenticated", seller);
  const mine = await rows(`select * from horsegpt.my_listing_inquiries()`);
  const no = await memberNo(buyer);
  assert(mine.length === 1 && mine[0].buyer_label === `Member ${no}` && Number(mine[0].offer_cents) === 1200000, "seller lead");
  await as("authenticated", seller);
  await db.query(`update horsegpt.listing_inquiries set status = 'accepted' where id = $1`, [inq]);
  await asOwner();
  const lead = await one(`select buyer_name, buyer_email, buyer_phone, status, source from horsegpt.sales_leads where listing_ref = $1`, [id]);
  assert(lead && lead.buyer_name === `Member ${no}` && !lead.buyer_email && !lead.buyer_phone && lead.status === "offer", "sales lead");
  const thread = (await one(`select dm_thread_id from horsegpt.listing_inquiries where id = $1`, [inq])).dm_thread_id;
  assert(thread, "dm thread opened");
  assert((await count(`select count(*) n from horsegpt_lockbox.dm_messages where thread_id = $1`, [thread])) === 1, "dm sent");
});
await check("reviews need a finished deal on that seller's ad; one per ad; reviewer edits, seller replies once", async () => {
  const seller = await member();
  const buyer = await member();
  const stranger = await member();
  const id = await ad(seller);
  await as("authenticated", stranger);
  await mustFail(`insert into horsegpt.seller_reviews (seller_id, listing_id, rating) values ($1, $2, 1)`, [seller, id], /row-level security/);
  await as("authenticated", buyer);
  await mustFail(`insert into horsegpt.seller_reviews (seller_id, listing_id, rating) values ($1, $2, 5)`, [seller, id], /row-level security/);
  await db.query(`select horsegpt.listing_contact($1, 'question', 'Still for sale?')`, [id]);
  await mustFail(`insert into horsegpt.seller_reviews (seller_id, listing_id, rating) values ($1, $2, 5)`, [seller, id], /row-level security/);
  const deal = (await one(`select horsegpt.market_buy($1, null) as id`, [id])).id;
  await as("authenticated", seller); await db.query(`select horsegpt.market_deal_step($1, 'got_money')`, [deal]);
  await as("authenticated", buyer); await db.query(`select horsegpt.market_deal_step($1, 'got_item')`, [deal]);
  const rv = (await one(`insert into horsegpt.seller_reviews (seller_id, listing_id, rating, body) values ($1, $2, 5, 'Honest seller') returning id`,
    [seller, id])).id;
  await mustFail(`insert into horsegpt.seller_reviews (seller_id, listing_id, rating) values ($1, $2, 4)`, [seller, id], /duplicate|unique/);
  await as("authenticated", seller);
  await mustFail(`update horsegpt.seller_reviews set rating = 1 where id = $1`, [rv], /HG_REVIEW_LOCKED|permission denied/);
  await db.query(`update horsegpt.seller_reviews set reply = 'Thank you' where id = $1`, [rv]);
  await mustFail(`update horsegpt.seller_reviews set reply = 'Changed' where id = $1`, [rv], /HG_REVIEW_LOCKED/);
  await as("authenticated", stranger);
  const l = await one(`select seller_rating, seller_reviews from horsegpt.market_listing($1)`, [id]);
  assert(Number(l.seller_rating) === 5 && l.seller_reviews === 1, "rating on the ad");
});
// ---------------------------------------------------------------------------
// auctions
// ---------------------------------------------------------------------------
await check("bids: amount must clear opening and increment; the host and seller cannot bid on their own lot", async () => {
  const host = await member();
  const a = await member();
  const b = await member();
  const w = await lot(host);
  await as("authenticated", host);
  await mustFail(`select * from horsegpt.place_bid($1, 200000)`, [w.lot], /HG_OWN_LOT/);
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.place_bid($1, 99999)`, [w.lot], /HG_BID_TOO_LOW/);
  let r = await bid(a, w.lot, 100000);
  assert(Number(r.current_cents) === 100000 && r.you_lead && r.bid_count === 1, "first bid at opening");
  await as("authenticated", b);
  await mustFail(`select * from horsegpt.place_bid($1, 105000)`, [w.lot], /HG_BID_TOO_LOW/);
  r = await bid(b, w.lot, 110000);
  assert(Number(r.current_cents) === 110000 && r.you_lead, "b leads after a step");
  // members cannot write bids or lot prices directly
  await mustFail(`insert into horsegpt.auction_bids (lot_id, bidder_no, amount_cents) values ($1, 1, 9999999)`, [w.lot], /permission denied/);
  await as("authenticated", host);
  await mustFail(`update horsegpt.auction_lots set current_cents = 1 where id = $1`, [w.lot], /permission denied|HG_LOT_LOCKED/);
  // bidders see their own bids; the host sees all as bidder numbers, never who
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.auction_bids`)) === 1, "a sees own bid only");
  await mustFail(`select bidder_id from horsegpt.auction_bids`, [], /permission denied/);
  await mustFail(`select max_cents from horsegpt.auction_bids`, [], /permission denied/);
  await as("authenticated", host);
  const hb = await rows(`select bidder_no, amount_cents from horsegpt.auction_bids order by amount_cents`);
  assert(hb.length === 2 && hb[0].bidder_no === 1 && hb[1].bidder_no === 2, "host sees bidder numbers");
});
await check("proxy bids answer for the leader; a higher maximum takes the lead one step above", async () => {
  const host = await member();
  const a = await member();
  const b = await member();
  const w = await lot(host);
  let r = await bid(a, w.lot, 100000, 300000);
  assert(Number(r.current_cents) === 100000 && r.you_lead, "a leads at opening with a hidden max");
  r = await bid(b, w.lot, 150000);
  assert(Number(r.current_cents) === 160000 && r.you_lead === false, `a's proxy answers at 160000, got ${r.current_cents}`);
  r = await bid(b, w.lot, 200000, 400000);
  assert(Number(r.current_cents) === 310000 && r.you_lead === true, `b leads at a's max + step, got ${r.current_cents}`);
  // the leader raising their own max does not raise the price
  r = await bid(b, w.lot, 320000, 500000);
  assert(Number(r.current_cents) === 310000 && r.you_lead, "raising own max keeps the price");
  await as("authenticated", a);
  const v = await one(`select * from horsegpt.auction_lots_view($1)`, [w.auction]);
  assert(v.you_lead === false && Number(v.your_max_cents) === 300000, "a sees own max, not leading");
  await mustFail(`select 1 from horsegpt_lockbox.auction_leaders`, [], /permission denied/);
  await asOwner();
  const n = await count(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'auction_outbid'`, [a]);
  assert(n >= 1, "outbid notice sent");
});
await check("reserve stays hidden: members only see whether it is met", async () => {
  const host = await member();
  const a = await member();
  const w = await lot(host, { reserve: 500000 });
  let r = await bid(a, w.lot, 100000);
  assert(r.reserve_met === false, "reserve not met");
  await as("authenticated", a);
  await mustFail(`select 1 from horsegpt_lockbox.auction_reserves`, [], /permission denied/);
  await mustFail(`select horsegpt.auction_lot_set_reserve($1, 0)`, [w.lot], /HG_NOT_FOUND/);
  const v = await one(`select * from horsegpt.auction_lots_view($1)`, [w.auction]);
  assert(v.reserve_met === false && !("reserve_cents" in v), "view shows reserve_met only");
  const l = await one(`select lot_reserve_met from horsegpt.market_listing($1)`, [w.listing]);
  assert(l.lot_reserve_met === false, "ad shows reserve not met");
  r = await bid(a, w.lot, 100000, 300000);
  assert(r.reserve_met === false && Number(r.current_cents) === 100000, "max below reserve keeps the price");
  r = await bid(a, w.lot, 100000, 700000);
  assert(r.reserve_met === true && Number(r.current_cents) === 500000, `leader max over reserve lifts price to it, got ${r.current_cents}`);
  await as("authenticated", host);
  await mustFail(`select horsegpt.auction_lot_set_reserve($1, 1)`, [w.lot], /HG_LOT_LOCKED/);
});

await finish();
