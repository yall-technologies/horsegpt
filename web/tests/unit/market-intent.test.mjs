// Unit tests for the one-sentence parser (browse, bid, nominate, sell, breeding, stallion, research) and its deep links.
//   node --test tests/unit/market-intent.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { intentAction, parseIntent, parseDateWords, researchPrompt } from "../../lib/market/intent.ts";

const NOW = new Date("2026-12-16T12:00:00Z");
const p = (s) => parseIntent(s, NOW);
const f = (s) => { const i = p(s); assert.equal(i?.flow, "browse", s); return i.filters; };

test("browse: heel horses under $15,000 in Texas", () => {
  const x = f("heel horses under $15,000 in Texas");
  assert.equal(x.kind, "horse_sale"); assert.equal(x.discipline, "Team roping"); assert.equal(x.state, "TX"); assert.equal(x.maxPrice, 15000); assert.equal(x.q, "");
});
test("browse: barrel mare with age range and k price", () => {
  const x = f("barrel mare 5-10 years old under 20k");
  assert.equal(x.sex, "mare"); assert.equal(x.discipline, "Barrel racing"); assert.equal(x.minAge, 5); assert.equal(x.maxAge, 10); assert.equal(x.maxPrice, 20000);
});
test("browse: rope horse for sale", () => assert.equal(f("rope horse for sale").discipline, "Team roping"));
test("browse: price range with k", () => { const x = f("horses $5k-$10k in TX"); assert.equal(x.minPrice, 5000); assert.equal(x.maxPrice, 10000); assert.equal(x.state, "TX"); });
test("browse: price range with commas and to", () => { const x = f("mares for sale $8,000 to $12,000"); assert.equal(x.minPrice, 8000); assert.equal(x.maxPrice, 12000); });
test("browse: over a price and a long state name", () => {
  const x = f("quarter horse mares 3 to 6 years old over $10,000 in New Mexico");
  assert.equal(x.breed, "Quarter Horse"); assert.equal(x.state, "NM"); assert.equal(x.minPrice, 10000); assert.equal(x.minAge, 3); assert.equal(x.maxAge, 6);
});
test("browse: bare under number is an age", () => { const x = f("gelding under 8"); assert.equal(x.maxAge, 8); assert.equal(x.maxPrice, null); assert.equal(x.sex, "gelding"); });
test("browse: leftover word only when no other filter", () => assert.equal(f("buckskin horse for sale").q, "buckskin"));
test("browse: leftover words are dropped when a filter was found", () => assert.equal(f("gentle buckskin gelding for sale").q, ""));
test("browse: tack and trailers", () => {
  assert.equal(f("used roping saddle for sale").kind, "tack");
  assert.equal(f("gooseneck trailer under $20,000").kind, "trailer");
});
test("browse: lease, rehome, stallion service", () => {
  assert.equal(f("horse to lease in Oklahoma").kind, "horse_lease");
  assert.equal(f("looking to adopt a horse").kind, "rehome");
  const s = f("stallion service in Oklahoma"); assert.equal(s.kind, "stallion_service"); assert.equal(s.state, "OK"); assert.equal(s.q, "");
});
test("browse: a lowercase word that looks like a state is not one", () => assert.equal(f("looking for a horse in or around the barn").state, ""));
test("browse: capital OR after in is Oregon", () => assert.equal(f("horses for sale in OR").state, "OR"));
test("browse: questions about horses are left to the chat", () => {
  assert.equal(p("how do I treat colic"), null);
  assert.equal(p("what is a nick"), null);
  assert.equal(p("hello"), null);
});

test("bid: amount and lot", () => assert.deepEqual(p("bid $8,000 on lot 12"), { flow: "bid", lot: 12, amountCents: 800000 }));
test("bid: k amount, lot number is not the price", () => assert.deepEqual(p("place a bid of 9k on lot 3"), { flow: "bid", lot: 3, amountCents: 900000 }));
test("bid: lot only", () => assert.deepEqual(p("I want to bid on lot 4"), { flow: "bid", lot: 4, amountCents: null }));
test("bid: needs a lot or an amount", () => assert.equal(p("how does bidding work"), null));

test("nominate: horse and program", () => assert.deepEqual(p("nominate Dobe for the futurity"), { flow: "nominate", horse: "Dobe", program: "futurity" }));
test("nominate: no program", () => assert.deepEqual(p("nominate my mare Dobe"), { flow: "nominate", horse: "Dobe", program: null }));

test("sell: short and long forms", () => {
  assert.deepEqual(p("sell Dobe"), { flow: "sell", horse: "Dobe" });
  assert.deepEqual(p("post an ad for my mare Dobe"), { flow: "sell", horse: "Dobe" });
  assert.deepEqual(p("I want to sell my horse"), { flow: "sell", horse: null });
});
test("sell: a second sentence is not part of the name", () => {
  assert.deepEqual(p("I want to sell Dobe. Where do I start?"), { flow: "sell", horse: "Dobe" });
  assert.deepEqual(p("sell Dobe how do I start"), { flow: "sell", horse: "Dobe" });
  assert.deepEqual(p("sell Mr. Sample Bay"), { flow: "sell", horse: "Mr. Sample Bay" });
});
test("sell: everyday put/list/post sentences are not an ad (calendar answers showed 'Post an ad')", () => {
  for (const t of ["Put the farrier on next Tuesday for all my horses", "put the vet visit on Friday", "list my horses", "post the feeding schedule", "Put Lucy's shots on the calendar", 'Put "Helper ad check not real" on my calendar on 2026-12-25.']) assert.equal(p(t), null, t);
  assert.deepEqual(p("put Dobe up for sale"), { flow: "sell", horse: "Dobe" });
  assert.deepEqual(p("list Dobe on the marketplace"), { flow: "sell", horse: "Dobe" });
});
test("sell: horses for sale is still a search", () => assert.equal(p("horses for sale in Texas")?.flow, "browse"));

test("breeding: mare and date without year is the most recent past date", () => assert.deepEqual(p("mare Dobe bred 4/12"), { flow: "breeding", mare: "Dobe", stallion: null, date: "2026-04-12" }));
test("breeding: mare, stallion and month name", () => assert.deepEqual(p("bred Dobe to Sample Rusty Drifter on April 12"), { flow: "breeding", mare: "Dobe", stallion: "Sample Rusty Drifter", date: "2026-04-12" }));
test("breeding: a date later this year means last year", () => assert.equal(p("mare Dobe bred 12/20")?.date, "2025-12-20"));
test("breeding: yesterday and explicit year", () => {
  assert.equal(p("I bred my mare Dobe to Sample Iron Blaze yesterday")?.date, "2026-12-15");
  assert.equal(p("bred Dobe to Sample Iron Blaze 3/2/2025")?.date, "2025-03-02");
});
test("breeding: bred for speed is not a breeding record", () => assert.notEqual(p("barrel horses bred for speed")?.flow, "breeding"));

test("stallion: cross and find", () => {
  assert.deepEqual(p("stallions that cross on my mare Dobe"), { flow: "stallion", mare: "Dobe" });
  assert.deepEqual(p("find a stallion for Dobe"), { flow: "stallion", mare: "Dobe" });
});

test("research: three phrasings", () => {
  assert.deepEqual(p("research Sample Rusty Drifter"), { flow: "research", name: "Sample Rusty Drifter" });
  assert.deepEqual(p("is Dobe any good?"), { flow: "research", name: "Dobe" });
  assert.deepEqual(p("race record of Dobe"), { flow: "research", name: "Dobe" });
});

test("dates: impossible days are ignored", () => assert.equal(parseDateWords("on 2/31", NOW), null));

test("links: each flow builds its deep link", () => {
  assert.equal(intentAction(p("heel horses under $15,000 in Texas")).href, "/market?kind=horse_sale&discipline=Team+roping&state=TX&max=15000");
  assert.equal(intentAction(p("bid $8,000 on lot 12")).href, "/auctions?lot=12&bid=8000");
  assert.equal(intentAction(p("nominate Dobe for the futurity")).href, "/incentives/check?horse=Dobe&program=futurity");
  assert.equal(intentAction(p("sell Dobe")).href, "/market/new?horse=Dobe");
  assert.equal(intentAction(p("bred Dobe to Sample Rusty Drifter on April 12")).href, "/breeding/new?mare=Dobe&stallion=Sample+Rusty+Drifter&date=2026-04-12");
  assert.equal(intentAction(p("find a stallion for Dobe")).href, "/stallions?mare=Dobe");
});
test("research prompt names the horse and the sources", () => assert.match(researchPrompt("Dobe", "Sample Iron Blaze", null), /^Research Dobe \(by Sample Iron Blaze\): .*with sources\.$/));
