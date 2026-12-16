import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import { checkA11y, signUpMember, sql } from "./helpers";

// Group c flows: spectator visit (tickets + venue map), event video, timing file import, online auction.
// Needs the local Supabase stack (CI) with the 20261216330000_horsegpt_events_extra migration.

const FIX = path.join(__dirname, "..", "fixtures");
const MAP_PNG = path.join(__dirname, "..", "..", "scripts", "mock-c-media", "venue-map.png");
const LOT_JPG = path.join(__dirname, "..", "..", "scripts", "mock-c-media", "lot-1.jpg");

async function approveProducer(email: string) {
  await sql(
    `insert into horsegpt.producer_applications (user_id, org_name, status, reviewed_at)
     select id, 'Sample Arena Shows', 'approved', now() from auth.users where email = lower($1)`, [email]);
}

// Signs up a member, makes them an approved producer and creates a draft event. Returns the event id.
async function producerWithEvent(page: Page, name: string): Promise<string> {
  const email = await signUpMember(page, "producer");
  await approveProducer(email);
  await page.goto("/event/new");
  await page.getByLabel("Event name").fill(name);
  const today = new Date().toISOString().slice(0, 10);
  await page.getByLabel("First day").fill(today);
  await page.getByLabel("Venue").fill("Sample Fairgrounds");
  await page.getByLabel("Town").fill("Sample City");
  await page.getByLabel("State").fill("OK");
  await page.getByRole("button", { name: "Make the draft" }).click();
  await expect(page).toHaveURL(/\/event\/[0-9a-f-]{36}\/manage/);
  return page.url().match(/event\/([0-9a-f-]{36})/)![1];
}

test("spectator visit: tickets, visitor info and venue map; edit and remove", async ({ page }) => {
  const id = await producerWithEvent(page, "Sample Winter Series");
  await checkA11y(page, "manage-details");
  await page.getByLabel("Venue").fill("Sample Expo Center");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText(/saved/i).first()).toBeVisible();

  await page.goto(`/event/${id}/manage?tab=tickets`);
  await page.getByLabel("Ticket name").fill("Adult day pass");
  await page.getByLabel("Price in dollars").fill("15");
  await page.getByLabel("How people buy it").selectOption("gate");
  await page.getByRole("button", { name: "Add ticket" }).click();
  await expect(page.getByText("Adult day pass", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Parking").fill("Free parking in the north lot.");
  await page.getByRole("button", { name: "Save visitor info" }).click();
  await expect(page.getByText(/saved/i).first()).toBeVisible();
  await checkA11y(page, "manage-tickets");

  await page.goto(`/event/${id}/manage?tab=map`);
  await page.getByLabel("Map picture").setInputFiles(MAP_PNG);
  await page.getByRole("button", { name: /Upload (new )?picture/ }).click();
  await expect(page.getByText("Place a pin without tapping")).toBeVisible();
  await page.getByLabel("Label", { exact: true }).fill("Main arena");
  await page.getByText("Place a pin without tapping").click();
  await page.getByLabel("Across (0 left, 100 right)").fill("40");
  await page.getByLabel("Down (0 top, 100 bottom)").fill("30");
  await page.getByRole("button", { name: "Place pin" }).click();
  await expect(page.getByRole("list", { name: "Pins on this map" })).toContainText("Main arena");
  await checkA11y(page, "manage-map");

  await page.goto(`/event/${id}?tab=visit`);
  await expect(page.getByText("Adult day pass", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Free parking in the north lot.")).toBeVisible();
  await expect(page.getByText("Main arena").first()).toBeVisible();
  await expect(page.getByText("Sample Expo Center").first()).toBeVisible();
  await checkA11y(page, "event-visit");

  await page.goto(`/event/${id}/manage?tab=tickets`);
  await page.getByRole("button", { name: "Remove Adult day pass" }).click();
  await expect(page.getByText("Ticket removed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Adult day pass" })).toHaveCount(0);
});

test("event video: add a live link, mark it live, watch it, remove it", async ({ page }) => {
  const id = await producerWithEvent(page, "Sample Video Show");
  await page.goto(`/event/${id}/manage?tab=video`);
  await page.getByLabel("Name", { exact: true }).fill("Main arena");
  await page.getByLabel("Link", { exact: true }).fill("https://www.youtube.com/watch?v=aqz-KE-bpKQ");
  await page.getByRole("button", { name: "Add video link" }).click();
  await expect(page.getByText("Main arena").first()).toBeVisible();
  await page.getByRole("button", { name: /Mark live now ?: Main arena/ }).click();
  await expect(page.getByRole("button", { name: /Mark not live ?: Main arena/ })).toBeVisible();
  await checkA11y(page, "manage-video");

  await page.goto(`/event/${id}?tab=watch`);
  await expect(page.getByText("Live now").first()).toBeVisible();
  await expect(page.locator('iframe[title="Main arena video"]')).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/aqz-KE-bpKQ/);
  await checkA11y(page, "event-watch");

  await page.goto(`/event/${id}/manage?tab=video`);
  await page.getByRole("button", { name: "Remove Main arena" }).click();
  await expect(page.getByRole("button", { name: /Mark (not )?live/ })).toHaveCount(0);
});

test("timing import: preview a timer file, save a draft, publish results, throw a draft away", async ({ page }) => {
  const id = await producerWithEvent(page, "Sample Barrel Race");
  await page.goto(`/event/${id}/manage?tab=timing`);
  await page.getByLabel("New class name").fill("Open 4D");
  await page.getByLabel("Timing file").setInputFiles(path.join(FIX, "timing", "barrels-header.csv"));
  const preview = page.getByRole("region", { name: "Preview of the rows read" });
  await expect(preview).toContainText("Sample Rider One");
  await expect(preview).toContainText("14.901");
  await checkA11y(page, "timing-preview");
  await page.getByRole("button", { name: "Save as draft results" }).click();
  const draft = page.getByRole("region", { name: /Draft rows for Open 4D/ });
  await expect(draft).toBeVisible();
  // The file has one unreadable time on purpose: publishing is refused until that row is fixed or removed.
  await page.getByLabel("Your name, to confirm you have the right to post these times").fill("Sample Producer");
  await page.getByRole("button", { name: "Publish results" }).click();
  await expect(page.getByText("Some rows are flagged. Fix or remove them, then publish.")).toBeVisible();
  await page.getByRole("button", { name: /^Remove row/ }).first().click();
  await expect(page.getByRole("button", { name: /^Remove row/ })).toHaveCount(0);

  await page.getByLabel("Your name, to confirm you have the right to post these times").fill("Sample Producer");
  await page.getByRole("button", { name: "Publish results" }).click();
  await expect(page.getByRole("link", { name: "See results on the event page" })).toBeVisible();
  await page.goto(`/event/${id}`);
  await expect(page.getByText("Sample Rider One").first()).toBeVisible();

  await page.goto(`/event/${id}/manage?tab=timing`);
  await page.getByLabel("Class", { exact: true }).selectOption({ label: "A new class…" });
  await page.getByLabel("New class name").fill("Youth 3D");
  await page.getByLabel("Timing file").setInputFiles(path.join(FIX, "timing", "poles-semicolon.csv"));
  await page.getByRole("button", { name: "Save as draft results" }).click();
  await expect(page.getByRole("region", { name: /Draft rows for Youth 3D/ })).toBeVisible();
  await page.getByRole("button", { name: "Throw away draft" }).click();
  await expect(page.getByRole("region", { name: /Draft rows for Youth 3D/ })).toHaveCount(0);
});

test("online auction: list a lot, another member bids, rules hold, seller edits and the lot closes", async ({ page, browser }) => {
  await signUpMember(page, "seller");
  await page.goto("/event-auctions/new");
  await page.getByLabel("What you're selling").selectOption("item");
  await page.getByLabel("Title", { exact: true }).fill("Sample roping saddle");
  await page.getByLabel("Description", { exact: true }).fill("Used two seasons.");
  await page.getByLabel("Photos (up to 8)").setInputFiles(LOT_JPG);
  await page.getByLabel("Starting bid ($)").fill("500");
  await page.getByLabel("Bid step ($)").fill("25");
  await checkA11y(page, "lot-new");
  await page.getByRole("button", { name: "List it" }).click();
  await expect(page).toHaveURL(/\/event-auctions\/[0-9a-f-]{36}/);
  const lotId = page.url().match(/event-auctions\/([0-9a-f-]{36})/)![1];
  // Bidding may open later today; open it now for the test.
  await sql(`update horsegpt.event_auction_lots set starts_at = now() - interval '1 minute' where id = $1`, [lotId]);

  // The seller can't bid on their own lot (checked in the app and in the database).
  await page.reload();
  await expect(page.getByRole("button", { name: "Place bid" })).toHaveCount(0);
  await page.getByLabel("Description", { exact: true }).fill("Used two seasons. Fresh latigos.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Fresh latigos.").first()).toBeVisible();

  const ctx = await browser.newContext();
  const bidder = await ctx.newPage();
  await signUpMember(bidder, "bidder");
  await bidder.goto(`/event-auctions/${lotId}`);
  await expect(bidder.getByRole("heading", { name: "Sample roping saddle" })).toBeVisible();
  await bidder.getByLabel("Your bid").fill("100");
  await bidder.getByRole("button", { name: "Place bid" }).click();
  await expect(bidder.getByText("The lowest bid now is $500.")).toBeVisible();
  await bidder.getByLabel("Your bid").fill("500");
  await bidder.getByRole("button", { name: "Place bid" }).click();
  await expect(bidder.getByText(/^You're the high bidder/).first()).toBeVisible();
  await checkA11y(bidder, "lot-bid");
  const [row] = await sql<{ high_bid_cents: number; bid_count: number }>(
    `select high_bid_cents::int as high_bid_cents, bid_count from horsegpt.event_auction_lots where id = $1`, [lotId]);
  expect(row).toEqual({ high_bid_cents: 50000, bid_count: 1 });

  // After a bid the seller can't take the lot down.
  await page.reload();
  await expect(page.getByRole("button", { name: "Take the lot down" })).toHaveCount(0);

  // End it: the winner and seller see the result and each other's member page.
  await sql(`select set_config('horsegpt.auction_internal', 'on', false);
             update horsegpt.event_auction_lots set ends_at = now() - interval '1 second' where id = '${lotId}'`);
  await bidder.reload();
  await expect(bidder.getByText(/You won/i).first()).toBeVisible();
  await page.goto("/event-auctions?tab=mine");
  await expect(page.getByText("Sample roping saddle").first()).toBeVisible();
  await ctx.close();
});
