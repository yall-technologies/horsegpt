// Papers, visits, reviews, messages and what parents see (20261225210200).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_papers.mjs
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { ad, assert, block, call, deal, family, member, no, nope, offer, one, q, row, run, staff } from "./harness/market-helpers.mjs";

const soon = (d = 3) => new Date(Date.now() + d * 86400000).toISOString();
const paperOf = async (order) => (await one("select id from horsegpt.dealpapers where order_id = $1", [order])).id;
await check("papers: words, fill, terms and signing; strangers, bad names, teens and finished papers refused", async () => {
  const { seller, buyer, id } = await deal();
  const other = await member();
  const p = await paperOf(id);
  assert(/sells/.test((await row("dealpapers", p)).body), "filled");
  for (const who of [seller, "anon"]) {
    await nope(who, /permission denied/, "market_paper_words", "market_bill_words", {});
    await nope(who, /permission denied/, "market_paper_fill", p);
    await nope(who, /permission denied/, "market_paper_name", seller);
  }
  for (const who of [other, "anon"]) {
    await nope(who, /HG_NOT_FOUND|permission denied/, "deal_paper_terms", p, "x", "");
    await nope(who, /HG_NOT_FOUND|permission denied/, "deal_paper_sign", p, "Some Body");
  }
  await nope(seller, /HG_BAD_NAME/, "deal_paper_sign", p, "Sam");
  assert((await run(seller, "deal_paper_sign", p, "Sam Seller")) === "waiting", "one side");
  await run(buyer, "deal_paper_terms", p, "Pickup by June 1.", "none");
  const words = (await row("dealpapers", p)).body;
  assert(words.includes("Pickup by June 1.") && !words.includes(".."), "a sentence ends with one full stop");
  await run(buyer, "deal_paper_terms", p, "Sold as is", "none");
  assert(!(await row("dealpapers", p)).owner_signed, "names cleared");
  await run(seller, "deal_paper_sign", p, "Sam Seller");
  assert((await run(buyer, "deal_paper_sign", p, "Bo Buyer")) === "signed", "signed");
  await nope(seller, /HG_SIGNED/, "deal_paper_terms", p, "more", "");
  await nope(seller, /HG_SIGNED/, "deal_paper_sign", p, "Sam Seller");
});
await check("a paper names both sides when nobody is signed in, and a rider under 18 by initials", async () => {
  const [seller, buyer] = [await member(), await member()];
  const { teen } = await family();
  const words = async (who) => {
    const order = (await one("select horsegpt.market_deal_open($1, $2, 90000, 'auction', null, null, null, null) as id", [await ad(seller), who])).id;
    return (await row("dealpapers", await paperOf(order))).body;
  };
  const grown = await words(buyer);
  assert(!/none sells| to none /.test(grown), `names both sides: ${grown.slice(0, 60)}`);
  assert(/ to Young rider [A-Z]\. [A-Z]\. for /.test(await words(teen)), "a teen is initials only");
});
await check("a teen can't sign; their linked parent can", async () => {
  const { parent, teen } = await family();
  const seller = await member();
  const o = await offer(teen, await ad(seller));
  await run(parent, "market_offer_parent", o, true);
  const order = await run(seller, "market_offer_answer", o, "accept", null, null);
  const p = await paperOf(order);
  await nope(teen, /HG_NEEDS_PARENT/, "deal_paper_sign", p, "Teen Person");
  await run(parent, "deal_paper_sign", p, "Parent Person");
});
await check("visits: ask, answer, list; a trial makes a paper; wrong person, time and kind refused", async () => {
  const [seller, buyer, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  const ask = { kind: "trial", starts_at: soon() };
  await nope(seller, /HG_OWN_LISTING/, "market_visit_ask", id, ask);
  await nope("anon", /permission denied/, "market_visit_ask", id, ask);
  await nope(buyer, /HG_BAD_TIME/, "market_visit_ask", id, { kind: "trial", starts_at: soon(-1) });
  await nope(buyer, /HG_BAD_TIME/, "market_visit_ask", id, { kind: "party", starts_at: soon() });
  const v = await run(buyer, "market_visit_ask", id, ask);
  await nope(other, /HG_NOT_FOUND/, "market_visit_answer", v, "yes", "");
  await nope("anon", /permission denied/, "market_visit_answer", v, "yes", "");
  await nope(buyer, /HG_THEIR_TURN/, "market_visit_answer", v, "yes", "");
  assert(await run(seller, "market_visit_answer", v, "yes", ""), "trial paper");
  const list = "select * from horsegpt.market_visits_list()";
  assert((await call(buyer, list)).length === 1 && (await call(other, list)).length === 0, "list");
  await no("anon", /permission denied/, list);
  await run(buyer, "market_visit_answer", v, "called_off", "");
  await nope(seller, /HG_ANSWERED/, "market_visit_answer", v, "yes", "");
});
await check("a teen can't arrange a visit with a seller without a parent", async () => {
  const { teen } = await family();
  const lone = (await family()).teen;
  await q("delete from horsegpt_lockbox.guardian_links where minor_link = (select link_id from horsegpt_lockbox.links where user_id = $1)", [lone]);
  const id = await ad(await member());
  await nope(lone, /HG_NEEDS_PARENT|HG_ADULTS_ONLY/, "market_visit_ask", id, { kind: "visit", starts_at: soon() });
  assert(teen, "family made");
});
await check("market_hand_over and can_review_listing: the seller after the money; a review after a finished deal", async () => {
  const seller = await member();
  const buyer = await member();
  const horse = (await call(seller, "insert into horsegpt.animals (name, sex, visibility) values ('Sample Mare', 'mare', 'members') returning id"))[0].id;
  const listing = await ad(seller);
  await q("update horsegpt.listings set animal_id = $2 where id = $1", [listing, horse]);
  const id = await run(buyer, "market_buy", listing, null);
  await nope(seller, /HG_BAD_STEP/, "market_hand_over", id);
  assert(!(await run(buyer, "can_review_listing", listing, seller)), "not yet");
  await run(seller, "market_deal_step", id, "got_money");
  for (const who of [buyer, "anon"]) await nope(who, /HG_NOT_FOUND|permission denied/, "market_hand_over", id);
  assert(await run(seller, "market_hand_over", id), "transfer offered");
  await nope(seller, /HG_ANSWERED/, "market_hand_over", id);
  await run(buyer, "market_deal_step", id, "got_item");
  assert(await run(buyer, "can_review_listing", listing, seller), "can review");
  assert(!(await run(seller, "can_review_listing", listing, seller)), "not yourself");
  await nope("anon", /permission denied/, "can_review_listing", listing, seller);
});
await check("my_ad_numbers, listing_first_reply and listing_contact", async () => {
  const [seller, buyer, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  await run(seller, "listing_private_save", id, { auto_reply: "Thanks, I'll call" });
  assert((await run(buyer, "listing_first_reply", id)) === null, "not before getting in touch");
  await run(buyer, "listing_contact", id, "question", "Still there?");
  assert((await run(buyer, "listing_first_reply", id)) === "Thanks, I'll call", "reply");
  assert((await run(other, "listing_first_reply", id)) === null, "others none");
  await nope("anon", /permission denied/, "listing_first_reply", id);
  await nope(seller, /HG_OWN_LISTING/, "listing_contact", id, "question", "hi", null);
  await nope(buyer, /HG_BAD_KIND/, "listing_contact", id, "rubbish", "hi", null);
  await nope("anon", /permission denied/, "listing_contact", id, "question", "hi", null);
  await block(seller, other);
  await nope(other, /HG_/, "listing_contact", id, "question", "hi", null);
  const nums = "select * from horsegpt.my_ad_numbers()";
  assert((await call(seller, nums))[0].listing_id === id && (await call(other, nums)).length === 0, "own numbers");
  await no("anon", /permission denied/, nums);
});
await check("guardian_teen_market: the linked parent only, and who wrote what", async () => {
  const { parent, teen } = await family();
  const listing = await ad(teen);
  const sql = "select * from horsegpt.guardian_teen_market($1)";
  assert((await call(parent, sql, [teen])).length === 1, "parent sees");
  const buyer = await member();
  await asOwner();
  await db.query(`insert into horsegpt.market_visits (listing_id, buyer_id, seller_id, kind, starts_at, status, note, answer)
    values ($1, $2, $3, 'vet_check', now() + interval '1 day', 'yes', 'Can my vet come', 'Yes, at nine')`, [listing, buyer, teen]);
  const visit = (await call(parent, sql, [teen])).find((r) => r.kind === "visit");
  assert(visit.sub === "vet_check" && visit.state === "yes" && visit.wrote === "buyer", "the visit and where it stands");
  assert(visit.note === "Can my vet come" && visit.answer === "Yes, at nine", "each side's own words");
  for (const who of [teen, await member(), await staff()]) await no(who, /HG_NOT_PARENT/, sql, [teen]);
  await no("anon", /permission denied/, sql, [teen]);
});

await finish();
