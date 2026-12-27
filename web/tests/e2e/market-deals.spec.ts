import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// From a deal to done: the steps, the paper both sides sign, calling it off, a problem and the staff desk,
// a reported ad, and the winner's link on a finished online sale. Every click is checked in the database.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;

async function member(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const id = await userId(await signUpMember(page, tag));
  return { ctx, page, id };
}

async function seedDeal(seller: string, buyer: string, title: string) {
  const horse = (await sql<One>("insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Deal Horse') returning id", [seller]))[0].id;
  const listing = (await sql<One>(
    `insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, state, city, photos, description, animal_id)
     values ($1, 'horse_sale', 'active', $2, 1500000, 'fixed', 'TX', 'Sample Town', $3::jsonb, 'Sample ad for the click-through test.', $4) returning id`,
    [seller, title, JSON.stringify([{ path: `${seller}/sample/1-photo.jpg`, alt: null }]), horse]))[0].id;
  const order = (await sql<One>("select horsegpt.market_deal_open($1, $2, 1500000, 'ad', null, null, 50000, 'Sample agreed terms') as id", [listing, buyer]))[0].id;
  const paper = (await sql<One>("select id from horsegpt.dealpapers where order_id = $1", [order]))[0].id;
  return { horse, listing, order, paper };
}

const orderRow = async (id: string) => (await sql<{ sent_money_at: Date | null; deposit_at: Date | null; got_money_at: Date | null; handed_at: Date | null; got_item_at: Date | null; done_at: Date | null; cancelled_at: Date | null; cancel_reason: string | null; problem_at: Date | null; staff_asked_at: Date | null; released_at: Date | null }>(
  "select * from horsegpt.tradingpost_orders where id = $1", [id]))[0];
const paperRow = async (id: string) => (await sql<{ status: string; liens: string | null; owner_signed: string | null; other_signed: string | null }>(
  "select status, liens, owner_signed, other_signed from horsegpt.dealpapers where id = $1", [id]))[0];

async function twice(page: Page, first: string, second: string) {
  await page.getByRole("button", { name: first, exact: true }).click();
  await page.getByRole("button", { name: second, exact: true }).click();
  // The step is saved before the page redraws; the next step starts on the new page.
  await expect(page.getByRole("button", { name: second, exact: true })).toHaveCount(0);
}
async function shot(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("both sides sign the paper, walk the steps, hand over the record and review", async ({ page, browser }) => {
  const s = await member(browser, "dealseller");
  const me = await userId(await signUpMember(page, "dealbuyer"));
  const title = `Deal mare ${Date.now().toString(36)}`;
  const d = await seedDeal(s.id, me, title);

  await page.goto(`/market/deals/${d.order}`);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText("HorseGPT doesn't hold money for this sale.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Message them" })).toHaveAttribute("href", `/messages/new?to=${s.id}`);
  await expect(page.getByRole("button", { name: "I have the payment" })).toHaveCount(0);
  await shot(page, "deal-buyer");

  // The paper: a change clears the names, then both sign.
  await page.getByRole("link", { name: "Open the paper" }).click();
  await expect(page.getByRole("article", { name: "The paper" })).toContainText("Sample agreed terms");
  await page.getByLabel("Type your first and last name").fill("Casey Buyer");
  await twice(page, "Sign", "Yes, sign it");
  await expect.poll(async () => (await paperRow(d.paper)).other_signed).toBe("Casey Buyer");
  await shot(page, "paper-half-signed");

  await s.page.goto(`/deal-papers/${d.paper}`);
  await s.page.getByText("Change the terms or liens").click();
  await s.page.getByLabel("Liens").fill("None owed to anybody");
  await s.page.getByRole("button", { name: "Save the change" }).click();
  await expect.poll(async () => (await paperRow(d.paper)).liens).toBe("None owed to anybody");
  expect((await paperRow(d.paper)).other_signed).toBeNull();
  await s.page.getByLabel("Type your first and last name").fill("Sam Seller");
  await twice(s.page, "Sign", "Yes, sign it");
  await expect.poll(async () => (await paperRow(d.paper)).owner_signed).toBe("Sam Seller");
  await page.reload();
  await page.getByLabel("Type your first and last name").fill("Casey Buyer");
  await twice(page, "Sign", "Yes, sign it");
  await expect.poll(async () => (await paperRow(d.paper)).status).toBe("signed");
  await expect(page.getByText("Signed by both sides")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print this paper" })).toBeVisible();
  await shot(page, "paper-signed");
  await page.goto("/deal-papers");
  await expect(page.getByRole("link", { name: `Bill of sale: ${title}` })).toBeVisible();
  await shot(page, "paper-list");

  // The steps, each by the side whose turn it is.
  await page.goto(`/market/deals/${d.order}`);
  await twice(page, "I sent the payment", "Yes, that's right");
  await expect.poll(async () => (await orderRow(d.order)).sent_money_at).not.toBeNull();
  await s.page.goto(`/market/deals/${d.order}`);
  await twice(s.page, "I have the deposit", "Yes, that's right");
  await expect.poll(async () => (await orderRow(d.order)).deposit_at).not.toBeNull();
  await twice(s.page, "I have the payment", "Yes, that's right");
  await expect.poll(async () => (await orderRow(d.order)).got_money_at).not.toBeNull();
  await twice(s.page, "Send the horse's record", "Yes, send it");
  await expect.poll(async () => (await sql<{ status: string }>("select status from horsegpt.animal_transfers where animal_id = $1 and to_user = $2", [d.horse, me]))[0]?.status).toBe("pending");
  await expect(s.page.getByText("The record is waiting for the buyer to accept it.")).toBeVisible();
  await twice(s.page, "I handed it over", "Yes, that's right");
  await expect.poll(async () => (await orderRow(d.order)).handed_at).not.toBeNull();
  await shot(s.page, "deal-seller");

  await page.reload();
  await expect(page.getByRole("link", { name: "Accept or turn it down" })).toBeVisible();
  await twice(page, "I have it", "Yes, that's right");
  await expect.poll(async () => (await orderRow(d.order)).done_at).not.toBeNull();
  await expect(page.getByText("The deal is done.")).toBeVisible();
  await shot(page, "deal-done");
  await page.getByText("5 stars").click();
  await page.getByRole("button", { name: "Post review" }).click();
  await expect(page).toHaveURL(/\/market\/sellers\/.*reviewed=1/);
  expect(await sql("select rating from horsegpt.seller_reviews where listing_id = $1 and reviewer_id = $2", [d.listing, me])).toEqual([{ rating: 5 }]);

  await s.page.goto("/market/mine");
  await s.page.getByRole("link", { name: "Open the deal" }).first().click();
  await expect(s.page).toHaveURL(new RegExp(`/market/deals/${d.order}`));
  await s.ctx.close();
});

test("call a deal off", async ({ page, browser }) => {
  const s = await member(browser, "offseller");
  const me = await userId(await signUpMember(page, "offbuyer"));
  const d = await seedDeal(s.id, me, `Called off mare ${Date.now().toString(36)}`);
  await page.goto(`/market/deals/${d.order}`);
  await page.getByText("Call off this deal").click();
  await page.getByLabel("Why are you calling it off?").fill("The trailer fell through.");
  await twice(page, "Call it off", "Yes, call it off");
  await expect.poll(async () => (await orderRow(d.order)).cancel_reason).toBe("The trailer fell through.");
  await expect(page.getByText("This deal was called off.")).toBeVisible();
  await shot(page, "deal-called-off");
  await s.ctx.close();
});

test("problems, a card sale and a reported ad go to the staff desk", async ({ page, browser }) => {
  const s = await member(browser, "caseseller");
  const staff = await member(browser, "casestaff");
  const me = await userId(await signUpMember(page, "casebuyer"));
  const tag = Date.now().toString(36);
  const d = await seedDeal(s.id, me, `Problem mare ${tag}`);
  const card = await seedDeal(s.id, me, `Card mare ${tag}`);

  await page.goto(`/market/deals/${d.order}`);
  await page.getByText("Report a problem").click();
  await page.getByLabel("What went wrong?").fill("She is lame on the left front.");
  await page.getByRole("button", { name: "Send the problem" }).click();
  await expect.poll(async () => (await orderRow(d.order)).problem_at).not.toBeNull();
  await expect(page.getByText("Talk it over first.", { exact: false })).toBeVisible();
  await s.page.goto(`/market/deals/${d.order}`);
  await s.page.getByLabel("Write about the problem").fill("She was sound when she left.");
  await s.page.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(async () => (await sql("select 1 from horsegpt.market_case_notes where order_id = $1", [d.order])).length).toBe(2);
  await sql("update horsegpt.tradingpost_orders set problem_at = now() - interval '30 days' where id = $1", [d.order]);
  await page.reload();
  await twice(page, "Ask HorseGPT to decide", "Yes, ask HorseGPT");
  await expect.poll(async () => (await orderRow(d.order)).staff_asked_at).not.toBeNull();
  await shot(page, "deal-problem");

  await sql(`update horsegpt.tradingpost_orders set status = 'paid', got_money_at = now(), problem_at = now(), problem_by = buyer_id, problem_reason = 'Card sale problem' where id = $1`, [card.order]);
  await sql("insert into horsegpt.reports (reporter, target_kind, exact_kind, target_id, target_owner, reason) values ($2, 'post', 'listing', $1, $3, 'spam')", [card.listing, me, s.id]);

  await page.goto("/market/desk");
  await expect(page.getByRole("heading", { name: "This page isn't for you" })).toBeVisible();
  await shot(page, "desk-not-for-you");

  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [staff.id]);
  try {
    await staff.page.goto("/market/desk");
    const problem = staff.page.locator("#cases > div").filter({ has: staff.page.getByRole("link", { name: `Problem mare ${tag}` }) });
    await expect(problem).toContainText("She was sound when she left.");
    await shot(staff.page, "desk");
    await problem.getByLabel("Your answer to both sides").fill("Get a vet check this week.");
    await problem.getByRole("button", { name: "Close the problem" }).click();
    await problem.getByRole("button", { name: "Yes, close it" }).click();
    await expect.poll(async () => (await orderRow(d.order)).problem_at).toBeNull();

    const paid = staff.page.locator("#cases > div").filter({ has: staff.page.getByRole("link", { name: `Card mare ${tag}` }) });
    await paid.getByLabel("Why? This is kept in the log.").fill("The buyer agreed on the phone.");
    await paid.getByRole("button", { name: "Release to the seller" }).click();
    await paid.getByRole("button", { name: "Yes, release it" }).click();
    await expect.poll(async () => (await orderRow(card.order)).released_at).not.toBeNull();

    await staff.page.getByRole("link", { name: "Open the reports page" }).click();
    const ad = staff.page.getByRole("region", { name: "Waiting for a decision" }).getByRole("listitem").filter({ hasText: `Card mare ${tag}` });
    await ad.getByLabel("Your reason (saved in the log)").fill("The ad checks out.");
    await ad.getByRole("button", { name: "Leave it up" }).click();
    await expect.poll(async () => (await sql<{ status: string }>("select status from horsegpt.reports where exact_kind = 'listing' and target_id = $1", [card.listing]))[0].status).toBe("no_action");
  } finally {
    await sql("delete from horsegpt.admins where user_id = $1", [staff.id]);
    await s.ctx.close();
    await staff.ctx.close();
  }
});

test("the winner of a lot gets a link to the deal", async ({ page, browser }) => {
  const s = await member(browser, "lotseller");
  const me = await userId(await signUpMember(page, "lotbuyer"));
  const d = await seedDeal(s.id, me, `Lot mare ${Date.now().toString(36)}`);
  const auction = (await sql<One>(
    `insert into horsegpt.auctions (host_id, title, starts_at, ends_at, status, terms)
     values ($1, 'Sample finished sale', now() - interval '2 days', now() - interval '1 day', 'closed', 'Sample terms') returning id`, [s.id]))[0].id;
  const lot = (await sql<One>(
    `insert into horsegpt.auction_lots (auction_id, listing_id, lot_no, opening_cents, increment_cents, current_cents, bid_count, ends_at, status)
     values ($1, $2, 1, 100000, 10000, 120000, 2, now() - interval '1 day', 'sold') returning id`, [auction, d.listing]))[0].id;
  await sql("update horsegpt.tradingpost_orders set kind = 'auction', lot_id = $2 where id = $1", [d.order, lot]);
  await page.goto(`/auctions/${auction}`);
  await expect(page.getByText("Each lot closes on its own clock.")).toBeVisible();
  await shot(page, "auction-won");
  await page.getByRole("link", { name: "Open your deal" }).click();
  await expect(page).toHaveURL(new RegExp(`/market/deals/${d.order}`));
  await s.ctx.close();
});
