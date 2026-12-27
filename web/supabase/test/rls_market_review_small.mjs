// Prices as seen, words as read, a called-off deal's ad, a parent on both sides of a paper, and a page helper's photos.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_review_small.mjs
import { randomUUID } from "node:crypto";
import { check, finish } from "./harness/rls-harness.mjs";
import { ad, assert, call, deal, family, lines, member, nope, one, product, q, row, run, shop } from "./harness/market-helpers.mjs";

await check("a price that moved since it was seen is refused, for an ad and for an order", async () => {
  const seller = await member();
  const buyer = await member();
  const listing = await ad(seller);
  await nope(buyer, /HG_PRICE_MOVED/, "market_buy", listing, null, 400000);
  await run(buyer, "market_buy", listing, null, 500000);
  const s = await shop(seller);
  const p = await product(seller, s);
  await nope(buyer, /HG_PRICE_MOVED/, "shop_order_place", s, lines([p.size, 1]), { seen_cents: 2400 });
  await run(buyer, "shop_order_place", s, lines([p.size, 1]), { seen_cents: 2500 });
});
await check("the buyer of a called-off deal no longer opens an ad that is down", async () => {
  const w = await deal();
  const may = async () => (await call(w.buyer, "select horsegpt.can_view_listing($1) ok", [w.listing]))[0].ok;
  assert(await may(), "an open deal");
  await run(w.seller, "market_deal_cancel", w.id, "Changed my mind");
  await call(w.seller, "update horsegpt.listings set status = 'withdrawn' where id = $1", [w.listing]);
  assert(!(await may()), "still open to them");
});
await check("signing: only the words that were read, and a parent signs both sides of a deal with their child", async () => {
  const w = await deal();
  const paper = (id) => one("select id, md5(body) words, status from horsegpt.dealpapers where order_id = $1", [id]);
  const p = await paper(w.id);
  await run(w.seller, "deal_paper_terms", p.id, "No returns", "");
  await nope(w.buyer, /HG_CHANGED/, "deal_paper_sign", p.id, "Test Rider", p.words);
  await run(w.buyer, "deal_paper_sign", p.id, "Test Rider", (await paper(w.id)).words);
  const { parent, teen } = await family();
  const listing = await ad(teen);
  await run(parent, "listing_parent_answer", listing, true);
  const id = await run(parent, "market_buy", listing, null);
  const mine = await paper(id);
  await run(parent, "deal_paper_sign", mine.id, "Test Parent", mine.words);
  const half = await row("dealpapers", mine.id);
  assert(half.other_signed && !half.owner_signed, "the parent signed as the seller first");
  assert((await run(parent, "deal_paper_sign", mine.id, "Test Parent", mine.words)) === "signed", "not finished");
});
await check("a page helper's shop photo opens for buyers", async () => {
  const owner = await member();
  const s = await shop(owner);
  const p = await product(owner, s);
  const path = `${await member()}/${randomUUID()}.jpg`;
  await q("update horsegpt.shop_products set photos = $2 where id = $1", [p.id, JSON.stringify([{ path }])]);
  const viewer = await member();
  const open = async (name) => (await call(viewer, "select horsegpt.listing_photo_visible($1) ok", [name]))[0].ok;
  assert((await open(path)) && !(await open(`${owner}/${randomUUID()}.jpg`)), "photo doors");
  const save = (photos) => [s, p.id, { title: "Sample halter", status: "live", photos, variants: [{ id: p.size, price_cents: 2500, stock: 5 }] }];
  await run(owner, "shop_product_save", ...save([{ path }]));
  assert((await row("shop_products", p.id)).photos[0].path === path, "the owner can save the product again");
  await nope(owner, /HG_LISTING_PHOTO/, "shop_product_save", ...save([{ path }, { path: `${viewer}/${randomUUID()}.jpg` }]));
});
await finish();
