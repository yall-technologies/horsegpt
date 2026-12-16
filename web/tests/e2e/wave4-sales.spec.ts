import { test, expect, type Browser, type Page } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Wave 4: sales and online auctions.
//   Flow 233 "Research a sale horse, sire or race record" (sale results, price history, price and prospect score,
//            catalog notes), the registry name check, and flow 250 "Bid in an online auction" (host a sale from a
//            listing, bid with a top bid, get outbid by another member, see it on the next refresh).
// HorseGPT APP rows are seeded here with sql(); sale results and the name check come from the registry stand-in
// (scripts/mock-wave4/sales.mjs via scripts/mock-services.mjs).

const REGISTRY = process.env.REGISTRY_SUPABASE_URL ?? "http://localhost:4010";
const registryMode = (mode: string) => fetch(`${REGISTRY}/rest/v1/rpc/__w4sales`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode }),
}).catch(() => undefined);

test.beforeEach(async () => { await registryMode("normal"); });

async function open(page: Page, path: string, label: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await checkA11y(page, label);
}

test("flow 233: research a sale horse and sire, price a prospect, keep catalog notes", async ({ page }) => {
  const email = await signUpMember(page, "sales");

  // A horse's sale record, reachable from horse pages as /sales?q=<name>.
  await open(page, "/sales?q=GUNS%20R%20FOR%20THUNDER", "sales-horse");
  await expect(page.getByRole("link", { name: "GUNS R FOR THUNDER" }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("$18,500").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Heritage Place/ }).filter({ visible: true }).first()).toHaveAttribute("href", /^https:\/\//);

  // Search by sire: price history by year, then results with sold / RNA, sorted by price.
  await page.goto("/sales");
  await page.getByLabel("Sire").fill("FAMOUS LIL JET");
  await page.getByText("More filters").click();
  await page.getByLabel("Sort by").selectOption("price");
  await page.getByRole("button", { name: "Search sales" }).click();
  await expect(page).toHaveURL(/sire=FAMOUS/);
  await expect(page.getByRole("heading", { name: /Price history: offspring of FAMOUS LIL JET/ })).toBeVisible();
  await expect(page.getByText("RNA").filter({ visible: true }).first()).toBeVisible();
  await checkA11y(page, "sales-sire");

  // Euros stay euros (Arqana).
  await page.goto("/sales?platform=arqana");
  await expect(page.getByText(/€/).filter({ visible: true }).first()).toBeVisible();

  // Nothing found: an empty state with a way back.
  await page.goto("/sales?q=ZZZ%20NOT%20A%20HORSE");
  await expect(page.getByRole("heading", { name: "No sale results match" })).toBeVisible();
  await page.getByRole("link", { name: "Clear the search" }).click();
  await expect(page).toHaveURL(/\/sales$/);

  // Price a prospect from a result: range per currency, prospect score with weights, comparables.
  await page.goto("/sales?sire=FAMOUS%20LIL%20JET");
  await page.getByRole("link", { name: "FAMOUS JETS LADY" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/sales\/price\?/);
  await expect(page.getByRole("heading", { name: "Likely price range" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prospect score" })).toBeVisible();
  await expect(page.getByText(/\/ 100/)).toBeVisible();
  await expect(page.getByText(/not an appraisal/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Comparable sales: by FAMOUS LIL JET/ })).toBeVisible();
  await checkA11y(page, "sales-price");

  // Pick from the registry instead: the sire comes from the pedigree.
  await page.goto("/sales/price?find=acres");
  await page.getByRole("link", { name: /ACRES OF DOCSANNA/ }).click();
  await expect(page.getByText(/By ACRES OF RED out of DOCASANNA/)).toBeVisible();

  // Catalog notes: rate a lot, save a private note, find it under My notes.
  await open(page, "/sales/catalogs", "sales-catalogs");
  await page.getByRole("link", { name: /Heritage Place Fall Sale 2026/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Heritage Place Fall Sale 2026" })).toBeVisible();
  const lot = page.locator("#hip-118");
  await lot.getByRole("button", { name: "Rate or add a note for hip 118" }).click();
  await lot.locator("label", { hasText: /^4 of 5$/ }).click();
  await lot.getByLabel("My note (only you see it)").fill("Pretty mover. Ask about the hocks.");
  await lot.getByRole("button", { name: "Save note" }).click();
  await expect(lot.getByText("Note saved. Only you can see it.")).toBeVisible();
  await checkA11y(page, "sales-catalog");
  const [n] = await sql<{ rating: number; note: string; horse_name: string }>(
    `select n.rating, n.note, n.horse_name from horsegpt.sale_notes n join auth.users u on u.id = n.owner_id
      where u.email = $1 and n.sale_name = 'Heritage Place Fall Sale 2026' and n.lot = '118'`, [email]);
  expect(n).toMatchObject({ rating: 4, note: "Pretty mover. Ask about the hocks.", horse_name: "JETTIN TO FAME" });
  await page.getByRole("link", { name: /^My notes/ }).click();
  await expect(page.locator("#hip-118")).toBeVisible();
  await expect(page.locator("#hip-112")).toHaveCount(0);
  await checkA11y(page, "sales-catalog-mine");
});

test("flow 233: sale records trouble shows an error state, never a crash", async ({ page }) => {
  await signUpMember(page, "sales-err");
  await registryMode("fail");
  await page.goto("/sales");
  await expect(pageAlert(page)).toContainText("Sale results can't be read right now");
  await checkA11y(page, "sales-error");
  await registryMode("missing");
  await page.goto("/sales/catalogs");
  await expect(page.getByRole("heading", { name: "Sale catalogs aren't switched on yet" })).toBeVisible();
});

test("registry name check: taken, close spellings, rules and checked name ideas", async ({ page }) => {
  await signUpMember(page, "names");
  await open(page, "/sales/name-check", "name-check");
  await page.getByLabel("Name to check").fill("Famous Babe");
  await page.getByLabel("Sire (for ideas)").fill("FAMOUS LIL JET");
  await page.getByLabel("Dam (for ideas)").fill("SIX MOVES BABE");
  await page.getByRole("button", { name: "Check name" }).click();
  await expect(page.getByText("Taken in the registry copy: 2 horses")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Name ideas from FAMOUS LIL JET and SIX MOVES BABE/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /JETS BABE/ })).toContainText("Taken");
  await expect(page.getByRole("link", { name: "Check with your breed association" })).toHaveAttribute("href", /aqha\.com/);
  await checkA11y(page, "name-taken");

  // Too long and with a mark the rules don't allow.
  await page.goto("/sales/name-check?name=Sir%20Reginald%20Thunderbolt%27s");
  await expect(page.getByText("Check the rules")).toBeVisible();
  await expect(page.getByText(/the limit is 20, counting spaces/)).toBeVisible();
  await expect(page.getByText(/Use letters, numbers and spaces only/)).toBeVisible();
});

// Another signed-in member in their own browser (same phone or laptop settings and app address as this test).
async function member(browser: Browser, tag: string) {
  const use = test.info().project.use;
  const ctx = await browser.newContext({ baseURL: use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000", viewport: use.viewport, isMobile: use.isMobile, hasTouch: use.hasTouch, userAgent: use.userAgent });
  const page = await ctx.newPage();
  const email = await signUpMember(page, tag);
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  return { ctx, page, email, id: u.id };
}

test("flow 250: host an online sale, bid with a top bid, get outbid on the next refresh", async ({ page, browser }) => {
  test.setTimeout(180_000);
  // The host has an active listing (photo in their own folder) and hosts a sale from it.
  const host = await member(browser, "host");
  const saleName = `Sample Ranch Winter Prospect Sale ${Date.now().toString(36)}`; // the same database serves the phone and laptop runs
  const [listing] = await sql<{ id: string }>(
    `insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, photos)
     values ($1, 'horse_sale', 'active', '2025 sorrel filly by FAMOUS LIL JET', 1800000, 'auction', $2::jsonb) returning id`,
    [host.id, JSON.stringify([{ path: `${host.id}/filly.jpg`, alt: "Sorrel filly" }])]);
  await open(host.page, "/auctions/new", "auction-new");
  await host.page.getByLabel("Sale name").fill(saleName);
  await host.page.getByRole("checkbox", { name: /FAMOUS LIL JET/ }).check();
  await host.page.getByLabel("Opening bid ($)").fill("5000");
  await host.page.getByLabel("Bid step ($)").fill("250");
  await host.page.getByLabel("Reserve ($, optional)").fill("6000");
  await host.page.getByRole("checkbox", { name: /honor winning bids/ }).check();
  await host.page.getByRole("button", { name: /^Publish sale/ }).click();
  await expect(host.page.getByText("Your sale is published.")).toBeVisible();
  const auctionId = /\/auctions\/([0-9a-f-]{36})/.exec(host.page.url())![1];
  const [lot] = await sql<{ id: string; reserve_cents: string }>(
    `select l.id, r.reserve_cents from horsegpt.auction_lots l left join horsegpt_lockbox.auction_reserves r on r.lot_id = l.id
      where l.auction_id = $1 and l.listing_id = $2`, [auctionId, listing.id]);
  expect(Number(lot.reserve_cents)).toBe(600000);
  await expect(host.page.getByText(/This is your sale/)).toBeVisible();
  await expect(host.page.getByRole("button", { name: /^Bid / })).toHaveCount(0);
  // The default start is the next hour: open bidding now for the test.
  await sql(`update horsegpt.auctions set starts_at = now() - interval '1 minute' where id = $1`, [auctionId]);

  // A bidder finds the live sale, reads the binding-offer sheet and bids with a top bid.
  await signUpMember(page, "bidder");
  await open(page, "/auctions", "auctions");
  await page.getByRole("link", { name: saleName }).click();
  await expect(page.getByRole("heading", { level: 1, name: saleName })).toBeVisible();
  await expect(page.getByText("Reserve not met")).toBeVisible();
  await checkA11y(page, "auction");
  await page.getByRole("button", { name: "Bid $5,000 on lot 1" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("This is a binding offer.")).toBeVisible();
  await expect(sheet.getByText(/HorseGPT doesn't take payment; you pay the seller directly/)).toBeVisible();
  await expect(sheet.getByText("Bids in the last 2 minutes add 2 minutes.")).toBeVisible();
  await expect(sheet.getByLabel("Your bid in dollars")).toHaveValue("5000");
  await checkA11y(page, "bid-sheet");
  await sheet.getByLabel("Top bid (optional)").fill("6500");
  await sheet.getByRole("button", { name: "Place bid $5,000" }).click();
  // A top bid of $6,500 reaches the $6,000 hidden reserve, so the price jumps to the reserve (as at a live sale).
  await expect(sheet.getByText(/You're winning at \$6,000/)).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("You're winning", { exact: true })).toBeVisible();

  // Too low is refused in plain words.
  await page.getByRole("button", { name: /^Bid \$6,250 on lot 1/ }).click();
  await sheet.getByLabel("Your bid in dollars").fill("100");
  await sheet.getByRole("button", { name: /^Place bid \$/ }).click();
  await expect(sheet.getByRole("alert")).toContainText("lowest bid now is $6,250");
  await sheet.getByRole("button", { name: "Cancel" }).click();

  // A second bidder goes over the first bidder's top bid; the first bidder's page shows Outbid on its next refresh.
  const rival = await member(browser, "rival");
  await rival.page.goto(`/auctions/${auctionId}`);
  await rival.page.getByRole("button", { name: /^Bid .* on lot 1$/ }).click();
  await rival.page.getByRole("dialog").getByLabel("Your bid in dollars").fill("7000");
  await rival.page.getByRole("dialog").getByRole("button", { name: "Place bid $7,000" }).click();
  await expect(rival.page.getByRole("dialog").getByText(/You're winning at/)).toBeVisible();
  await expect(page.getByText("Outbid", { exact: true })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("Reserve met")).toBeVisible();
  const bids = await sql<{ n: string }>(`select count(*) n from horsegpt.auction_bids where lot_id = $1`, [lot.id]);
  expect(Number(bids[0].n)).toBeGreaterThanOrEqual(2);

  // Anti-snipe: a bid in the last 2 minutes pushes the close out to 2 minutes from now.
  // (Run as the database owner, so the lot guard lets the test move the clock.)
  await sql(`update horsegpt.auction_lots set ends_at = now() + interval '50 seconds' where id = $1`, [lot.id]);
  await page.reload();
  await expect(page.getByText("Bids in the last 2 minutes add 2 minutes.").first()).toBeVisible();
  await page.getByRole("button", { name: /^Bid .* on lot 1$/ }).click();
  await sheet.getByRole("button", { name: /^Place bid \$/ }).click();
  await expect(sheet.getByText(/Bid placed/)).toBeVisible();
  const [after] = await sql<{ left: number }>(`select extract(epoch from ends_at - now())::int as left from horsegpt.auction_lots where id = $1`, [lot.id]);
  expect(after.left).toBeGreaterThan(100);

  await host.ctx.close();
  await rival.ctx.close();
});

test("flow 250: no sales yet shows a next step; auction trouble shows an error, never a crash", async ({ page }) => {
  await signUpMember(page, "auctions-empty");
  await page.goto("/auctions?tab=closed");
  await expect(page.getByRole("link", { name: "Host a sale" }).first()).toBeVisible();
  await checkA11y(page, "auctions-closed");
  await page.goto("/auctions/00000000-0000-4000-8000-0000000000ff");
  await expect(page.getByRole("heading", { name: "No sale here" })).toBeVisible();
  await page.goto("/auctions/new");
  await expect(page.getByRole("heading", { name: "Post a listing first" })).toBeVisible();
  await checkA11y(page, "auction-new-empty");
});

test("flow 250: a bid link opens the bid sheet with the lot and amount filled in; confirm saves the bid", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const host = await member(browser, "bidlink-host");
  const [listing] = await sql<{ id: string }>(
    `insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, photos)
     values ($1, 'horse_sale', 'active', '2024 bay colt by FAMOUS LIL JET', 500000, 'auction', $2::jsonb) returning id`,
    [host.id, JSON.stringify([{ path: `${host.id}/colt.jpg`, alt: "Bay colt" }])]);
  const [auction] = await sql<{ id: string }>(
    `insert into horsegpt.auctions (host_id, title, starts_at, ends_at, status)
     values ($1, $2, now() - interval '1 hour', now() + interval '2 days', 'live') returning id`,
    [host.id, `Sample Ranch Bid Link Sale ${Date.now().toString(36)}`]);
  const [lot] = await sql<{ id: string }>(
    `insert into horsegpt.auction_lots (auction_id, listing_id, lot_no, opening_cents, increment_cents, ends_at)
     values ($1, $2, 1, 500000, 25000, now() + interval '2 days') returning id`, [auction.id, listing.id]);
  await host.ctx.close();

  const email = await signUpMember(page, "bidlink");
  const [me] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);

  // The link a sentence like "bid $5,500 on lot 1" makes: the sheet is already open, amount in, nothing sent yet.
  await page.goto(`/auctions/${auction.id}?lot=1&bid=5500`);
  const sheet = page.getByRole("dialog", { name: "Bid on lot 1" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("2024 bay colt by FAMOUS LIL JET")).toBeVisible();
  await expect(sheet.getByLabel("Your bid in dollars")).toHaveValue("5500");
  await expect(sheet.getByText("This is a binding offer.")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Place bid $5,500" })).toBeVisible();
  const before = await sql<{ n: string }>(`select count(*) n from horsegpt.auction_bids where lot_id = $1`, [lot.id]);
  expect(Number(before[0].n)).toBe(0);
  await checkA11y(page, "bid-link-sheet");

  // Confirm: one bid row, mine, at the amount in the link.
  await sheet.getByRole("button", { name: "Place bid $5,500" }).click();
  await expect(sheet.getByText(/Bid placed\. You're winning at \$/)).toBeVisible();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("You're winning", { exact: true })).toBeVisible();
  const bids = await sql<{ bidder_id: string; amount_cents: string }>(`select bidder_id, amount_cents from horsegpt.auction_bids where lot_id = $1`, [lot.id]);
  expect(bids.map((b) => [b.bidder_id, Number(b.amount_cents)])).toEqual([[me.id, 550000]]);

  // An amount below what the lot takes is not used: the sheet starts at the lowest bid instead.
  await page.goto(`/auctions/${auction.id}?lot=1&bid=100`);
  await expect(page.getByRole("dialog", { name: "Bid on lot 1" }).getByLabel("Your bid in dollars")).toHaveValue("5750");
});
