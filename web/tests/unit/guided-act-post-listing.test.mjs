// Posting an ad: what is read, what is asked, and what the gate leaves alone.
import test from "node:test";
import assert from "node:assert/strict";
import { fill } from "../../src/features/chat-ai/domain/guided/actions/fill.ts";
import { postListing } from "../../src/features/chat-ai/domain/guided/actions/specs/post-listing.ts";
import { KINDS, priceModesFor } from "../../lib/market/core.ts";

const HORSES = [
  { id: "h1", name: "Dusty", barnName: null, breed: "Quarter Horse", sex: "gelding" },
  { id: "h2", name: "Sunny Biscuit Bar", barnName: "Biscuit", breed: "Paint", sex: "mare" },
];
const RECORDS = { calendar: [], goals: [], ads: [], tags: [], shows: [] };
const read = (message, answers = {}) => fill(postListing, { message, today: "2026-12-29", horses: HORSES, records: RECORDS, answers });

// The limits of the zod input in config/agent-actions/post-listing.ts (server-only, so copied).
const fits = (a) => {
  assert.ok(KINDS.includes(a.kind));
  assert.ok(a.title.length >= 3 && a.title.length <= 120);
  assert.ok((a.description ?? "").length <= 5000);
  if (a.price !== undefined) assert.ok(a.price >= 0 && a.price <= 10_000_000);
  if (a.price_mode) assert.ok(a.price_mode.length <= 20 && priceModesFor(a.kind).includes(a.price_mode));
  assert.equal(a.state.length, 2);
  assert.ok((a.city ?? "").length <= 60 && (a.horse ?? "").length <= 120);
};
const ad = (message, expected, answers) => {
  const got = read(message, answers);
  assert.ok(got.args, `${message}: ${JSON.stringify(got)}`);
  assert.deepEqual(got.args, expected, message);
  fits(got.args);
};
const asks = (message, field, answers) => assert.equal(read(message, answers).ask?.field, field, `${message}: ${JSON.stringify(read(message, answers))}`);

test("tack, trailers, equipment and property", () => {
  ad("post an ad for my 16 inch Circle Y saddle, $500 obo, in Stephenville TX",
    { kind: "tack", title: "16 inch Circle Y saddle", price: 500, price_mode: "obo", state: "TX", city: "Stephenville" });
  ad("list my 3 horse slant trailer for 8500 in Oklahoma. new tires, 2019 model",
    { kind: "trailer", title: "3 horse slant trailer", description: "new tires. 2019 model", price: 8500, state: "OK" });
  ad("sell my round pen panels asking 900 in wyoming", { kind: "equipment", title: "round pen panels", price: 900, state: "WY" });
  ad("list my 40 acres for sale, call for price, in Montana", { kind: "property", title: "40 acres", price_mode: "call", state: "MT" });
  ad("post my old halter for free in Kansas", { kind: "tack", title: "old halter", price_mode: "free", state: "KS" });
});

test("the command words never become the title", () => {
  ad("post an ad selling my stock trailer 16ft for 4200 obo in Lubbock Texas please",
    { kind: "trailer", title: "stock trailer 16ft", price: 4200, price_mode: "obo", state: "TX", city: "Lubbock" });
});

test("horse ads take the title from the record", () => {
  ad("list Dusty for sale for $4,500 in Texas",
    { kind: "horse_sale", title: "Dusty Quarter Horse gelding", price: 4500, state: "TX", horse: "Dusty" });
  ad("post Biscuit for lease, $300 a month, in CO",
    { kind: "horse_lease", title: "Biscuit Paint mare", price: 300, state: "CO", horse: "Biscuit" });
  ad("list Dusty for adoption to a good home, adoption fee 200, in Iowa",
    { kind: "rehome", title: "Dusty Quarter Horse gelding", description: "to a good home", price: 200, price_mode: "adoption_fee", state: "IA", horse: "Dusty" });
});

test("numbers that are not prices", () => {
  asks("sell my saddle for 2015 in TX", "price");
  ad("sell my trailer, it is a 2015, 6000 obo, in Ohio", { kind: "trailer", title: "trailer", description: "it is a 2015", price: 6000, price_mode: "obo", state: "OH" });
  asks("sell my saddle, weighs 40 lbs, 16 inch, in Texas", "price");
  asks("list Dusty for sale, 15.2 hands, 1100 lbs, in Texas", "price");
  asks("sell my saddle pad for 2 in Texas", "price");
});

test("two amounts, hedges and missing prices", () => {
  asks("sell my saddle for $500 or $400 for the pad in Texas", "price");
  asks("sell my saddle for $500, was $900 new, in Texas", "price");
  asks("sell my saddle for about $500 in Texas", "price");
  asks("sell my saddle in Texas", "price");
  asks("sell my saddle 500 obo, free, in Texas", "price");
  ad("sell my saddle in Texas", { kind: "tack", title: "saddle", price: 350, state: "TX" }, { price: "$350" });
  ad("sell my saddle in Texas", { kind: "tack", title: "saddle", price_mode: "call", state: "TX" }, { price: "call for price" });
  asks("sell my saddle in Texas", "price", { price: "a couple hundred maybe" });
});

test("amounts that are not the asking price", () => {
  for (const said of ["$40 shipping", "$500-600", "$500 to $600", "paid $900", "$50 each", "$100 deposit", "$80 a month"]) asks(`sell my saddle, ${said}, in Texas`, "price");
  ad("sell my saddle for $90, smoke free. in Texas", { kind: "tack", title: "saddle", description: "smoke free", price: 90, state: "TX" });
});

test("the state is asked and answered", () => {
  asks("sell my saddle for $200", "state");
  asks("sell my saddle for $200, in Texas or in Oklahoma", "state");
  ad("sell my saddle for $200", { kind: "tack", title: "saddle", price: 200, state: "NM" }, { state: "new mexico" });
  asks("sell my saddle for $200", "state", { state: "out west" });
});

test("two kinds, or none", () => {
  asks("sell my saddle and my trailer for $900 in Texas", "kind");
  asks("list Dusty and his saddle for sale for $900 in Texas", "kind");
  asks("post an ad in Texas for $50", "kind");
  ad("post an ad for my stuff, $50, in Texas", { kind: "tack", title: "Old stuff", description: "my stuff", price: 50, state: "TX" }, { kind: "tack", title: "Old stuff" });
  asks("post an ad for Dusty for $900 in Texas", "deal");
  ad("post an ad for Dusty for $900 in Texas", { kind: "horse_sale", title: "Dusty Quarter Horse gelding", price: 900, state: "TX", horse: "Dusty" }, { deal: "for sale" });
});

test("horses that are not theirs, and which horse", () => {
  asks("list Rocket for sale for $900 in Texas", "kind");
  asks("list my mare Rocket for sale for $900 in Texas", "horse", { horse: "Rocket" });
  asks("list my horse for sale for $900 in Texas", "horse");
  asks("list Dusty and Biscuit for sale for $900 in Texas", "horse");
  ad("list my horse for sale for $900 in Texas", { kind: "horse_sale", title: "Biscuit Paint mare", price: 900, state: "TX", horse: "Biscuit" }, { horse: "Biscuit" });
});

test("a relative or a stranger is never swapped for their horse", () => {
  for (const said of ["list my mare Rocket", "list rocket, my mare,", "list Dusty's colt", "list a gelding out of Biscuit"]) asks(`${said} for sale for $900 in Texas`, "horse");
});

test("nothing is made up", () => {
  const message = "list my saddle for $400 in Texas";
  const { args } = read(message);
  for (const word of `${args.title} ${args.description ?? ""}`.split(/\s+/).filter(Boolean)) assert.ok(message.includes(word), word);
  assert.equal(args.city, undefined);
  assert.equal(read("sell my saddle, great shape, in good condition TX, $100").args?.city, undefined);
});

test("the gate", () => {
  for (const yes of ["post an ad for my saddle", "list my trailer for sale", "sell my saddle", "put up a listing for Dusty"]) assert.ok(postListing.gate(yes), yes);
  for (const no of [
    "mark my saddle ad sold", "take down my trailer ad", "relist my saddle ad", "put my ad back up", "save a search for trailers for sale",
    "add an expense of $20 for the listing", "remind me to post my saddle for sale", "how do i post an ad", "i sold my saddle", "list my horses",
  ]) assert.ok(!postListing.gate(no), no);
});
