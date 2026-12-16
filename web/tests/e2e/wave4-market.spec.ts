import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Wave 4 marketplace flows, phone and laptop: browse and filter horses for sale (232), post an ad / sell a horse (254),
// contact a seller / request a trial (249). Runs against a local Supabase with every migration, including
// 20261217050000_horsegpt_wave4_market.sql (listings, saves, alerts, inquiries, reviews, private bucket `listings`).

async function userId(email: string) {
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  return u.id;
}

// A second member (the seller) in their own browser, signed up through the real invite flow.
async function seller(browser: Browser) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const email = await signUpMember(page, "seller");
  return { ctx, page, id: await userId(email) };
}

type Seed = { kind: string; title: string; price_cents: number | null; price_mode?: string; state: string; sex?: string; breed?: string; foal_year?: number; disciplines?: string[] };
async function seedListing(sellerId: string, s: Seed) {
  const [row] = await sql<{ id: string }>(
    `insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, state, city, sex, breed, foal_year, disciplines, photos, description)
     values ($1, $2, 'active', $3, $4, $5, $6, 'Sample Town', $7, $8, $9, $10, $11::jsonb, 'Sample ad for the click-through test.') returning id`,
    [sellerId, s.kind, s.title, s.price_cents, s.price_mode ?? "fixed", s.state, s.sex ?? null, s.breed ?? null, s.foal_year ?? null, s.disciplines ?? [],
      JSON.stringify([{ path: `${sellerId}/sample/1-photo.jpg`, alt: null }])]);
  return row.id;
}

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1366) < 768;
async function openFilters(page: Page) {
  if (isPhone(page)) await page.getByText("Filters and sort").click();
  return page.getByRole("search", { name: "Filter ads" }).filter({ visible: true });
}

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("browse and filter horses for sale, save a search", async ({ page, browser }) => {
  const s = await seller(browser);
  const tag = Date.now().toString(36);
  await seedListing(s.id, { kind: "horse_sale", title: `Texas barrel mare ${tag}`, price_cents: 1_500_000, state: "TX", sex: "mare", breed: "Quarter Horse", foal_year: 2017, disciplines: ["Barrel racing"] });
  await seedListing(s.id, { kind: "horse_sale", title: `Oklahoma gelding ${tag}`, price_cents: null, price_mode: "call", state: "OK", sex: "gelding", breed: "Quarter Horse", foal_year: 2012 });
  await seedListing(s.id, { kind: "tack", title: `Barrel saddle ${tag}`, price_cents: 120_000, state: "TX" });
  await s.ctx.close();

  await signUpMember(page, "buyer");
  await page.goto("/market");
  await expect(page.getByRole("heading", { level: 1, name: "Marketplace" })).toBeVisible();
  await expect(page.getByRole("link", { name: `Texas barrel mare ${tag}` })).toBeVisible();
  await checkA11y(page, "market-browse");

  await page.getByRole("navigation", { name: "What you're looking for" }).getByRole("link", { name: "Horses", exact: true }).click();
  await expect(page).toHaveURL(/kind=horse_sale/);
  await expect(page.getByRole("link", { name: `Barrel saddle ${tag}` })).toHaveCount(0);
  await expect(page.getByText("Call for price").first()).toBeVisible();

  const form = await openFilters(page);
  await form.getByLabel("Search").fill(tag);
  await form.getByLabel("State").selectOption("TX");
  await form.getByLabel("Sex").selectOption("mare");
  await form.getByLabel("Sort").selectOption("price_low");
  await form.getByRole("button", { name: "Show ads" }).click();
  await expect(page).toHaveURL(/state=TX/);
  await expect(page).toHaveURL(/sex=mare/);
  await expect(page.getByRole("link", { name: `Texas barrel mare ${tag}` })).toBeVisible();
  await expect(page.getByRole("link", { name: `Oklahoma gelding ${tag}` })).toHaveCount(0);
  await expect(page.getByText("$15,000").first()).toBeVisible();
  await checkA11y(page, "market-filtered");

  // Filters live in the address: reloading keeps them.
  await page.reload();
  await expect(page.getByRole("link", { name: `Texas barrel mare ${tag}` })).toBeVisible();

  // Heart saves at once and shows up under Saved; the search is saved too.
  await page.getByRole("button", { name: `Save: Texas barrel mare ${tag}` }).click();
  await expect(page.getByRole("button", { name: `Saved: Texas barrel mare ${tag}` })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Tell me about new matches" }).first().click();
  await expect(page.getByText(/^Saved\. New ads that match/).first()).toBeVisible();
  await page.getByRole("navigation", { name: "Marketplace" }).getByRole("link", { name: "Saved", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saved searches" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Horse for sale · .*Mare · TX/ })).toBeVisible();
  await expect(page.getByRole("link", { name: `Texas barrel mare ${tag}` })).toBeVisible();
  await checkA11y(page, "market-saved");

  // No match: plain empty state with a way out.
  await page.goto("/market?kind=property&max=1");
  await expect(page.getByRole("heading", { name: "No ads match these filters" })).toBeVisible();
  await checkA11y(page, "market-no-match");
});

test("post an ad: sell a horse with a photo, write my ad, tack without a photo, then mark sold", async ({ page }) => {
  const email = await signUpMember(page, "poster");
  const me = await userId(email);
  await page.goto("/market/new");
  await checkA11y(page, "market-new-pick");
  await page.getByRole("link", { name: /^Horse for sale/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Post: horse for sale" })).toBeVisible();

  // Publishing with nothing filled says what's missing in plain words.
  await page.getByRole("button", { name: "Publish ad" }).click();
  await expect(page.getByText("A few things need fixing")).toBeVisible();
  await expect(page.getByText(/at least one photo/).first()).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: "lucy.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: /New photo 1/ })).toBeVisible();
  await page.getByLabel(/^Title/).fill("Fast Lane Lucy");
  await page.getByLabel("Breed", { exact: true }).fill("Quarter Horse");
  await page.getByLabel("Sex").selectOption("mare");
  await page.getByLabel("Year foaled").fill("2017");
  await page.getByLabel("Sire").fill("FURYOFTHEWIND");
  await page.getByText("Barrel racing").click();
  await page.getByLabel("Price in dollars").fill("45000");
  await page.getByLabel("State").selectOption("TX");
  await page.getByRole("button", { name: "Write my ad" }).click();
  await expect(page.getByLabel("What buyers should know")).not.toHaveValue("", { timeout: 40_000 });
  await expect(page.getByText(/Read it and/)).toBeVisible();
  await page.getByLabel("What buyers should know").fill("Lucy runs 1D and hauls quietly. Trials welcome.");
  await page.getByRole("button", { name: /^Preview/ }).click();
  await expect(page.getByRole("heading", { name: "How buyers see it" })).toBeVisible();
  await checkA11y(page, "market-new-form");
  await page.getByRole("button", { name: "Publish ad" }).click();
  await expect(page).toHaveURL(/\/market\/[0-9a-f-]{36}\?posted=1/, { timeout: 30_000 });
  await expect(page.getByText("Your ad is live.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Fast Lane Lucy" })).toBeVisible();
  await expect(page.getByText("$45,000")).toBeVisible();
  await checkA11y(page, "market-posted");
  const [ad] = await sql<{ status: string; photos: { path: string }[]; seller_id: string }>(
    `select status, photos, seller_id from horsegpt.listings where title = 'Fast Lane Lucy' and seller_id = $1`, [me]);
  expect(ad.status).toBe("active");
  expect(ad.photos[0].path.startsWith(`${me}/`)).toBe(true);

  // Tack goes live without a photo.
  await page.goto("/market/new?kind=tack");
  await page.getByLabel("Title").fill("Martin barrel saddle");
  await page.getByLabel("Category").selectOption("Saddle");
  await page.getByLabel("Condition").selectOption("Good");
  await page.getByLabel("Price in dollars").fill("2850");
  await page.getByLabel("State").selectOption("TX");
  await page.getByRole("button", { name: "Publish ad" }).click();
  await expect(page.getByText("Your ad is live.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Saddle", { exact: true })).toBeVisible();

  // My ads: both ads, then mark the horse sold.
  await page.goto("/market/mine");
  await expect(page.getByRole("link", { name: "Fast Lane Lucy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Martin barrel saddle" })).toBeVisible();
  await checkA11y(page, "market-mine");
  const lucy = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Fast Lane Lucy" }) });
  await lucy.getByRole("button", { name: "Mark sold" }).click();
  await expect(lucy.getByText("Marked sold.")).toBeVisible();
  const [sold] = await sql<{ status: string }>(`select status from horsegpt.listings where title = 'Fast Lane Lucy' and seller_id = $1`, [me]);
  expect(sold.status).toBe("sold");
});

test("contact a seller: request a trial ride, open the conversation, seller sees the lead, buyer reviews", async ({ page, browser }) => {
  const s = await seller(browser);
  const tag = Date.now().toString(36);
  const id = await seedListing(s.id, { kind: "horse_sale", title: `Trial mare ${tag}`, price_cents: 2_200_000, price_mode: "obo", state: "OK", sex: "mare", breed: "Quarter Horse", foal_year: 2016 });

  await signUpMember(page, "asker");
  await page.goto(`/market/${id}`);
  await expect(page.getByRole("heading", { level: 1, name: `Trial mare ${tag}` })).toBeVisible();
  await expect(page.getByText("$22,000 or best offer").first()).toBeVisible();
  await expect(page.getByText("HorseGPT doesn't take payment; you pay the seller directly.").first()).toBeVisible();
  await checkA11y(page, "market-listing");

  await page.getByRole("button", { name: "Request a trial ride" }).click();
  await expect(page.getByLabel("Message to the seller")).toHaveValue(/try Trial mare/);
  await page.getByLabel("Message to the seller").fill("Could I ride her Saturday morning?");
  await checkA11y(page, "market-contact-form");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Trial ride request sent.")).toBeVisible();
  await checkA11y(page, "market-contact-sent");
  const [q] = await sql<{ kind: string; dm_thread_id: string | null }>(`select kind, dm_thread_id from horsegpt.listing_inquiries where listing_id = $1`, [id]);
  expect(q.kind).toBe("trial");
  await page.getByRole("link", { name: /Open the conversation|Go to Messages/ }).click();
  await expect(page).toHaveURL(/\/messages(\/[0-9a-f-]{36})?$/);
  await expect(page.getByText("Could I ride her Saturday morning?").first()).toBeVisible();

  // Seller: the lead is in My ads, with a status they can move along.
  await s.page.goto("/market/mine?tab=leads");
  await expect(s.page.getByText("Trial ride request").first()).toBeVisible();
  await expect(s.page.getByText("Could I ride her Saturday morning?")).toBeVisible();
  await checkA11y(s.page, "market-leads");
  const status = s.page.getByRole("combobox", { name: /^Status/ }).first();
  if (await status.count()) {
    await status.selectOption("visit");
    await s.page.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect(s.page.getByText("Saved.").first()).toBeVisible();
  }
  await s.ctx.close();

  // Buyer: after contacting, can review the seller once.
  await page.goto(`/market/sellers/${s.id}?l=${id}`);
  await expect(page.getByRole("heading", { name: "Review this seller" })).toBeVisible();
  await page.getByText("5 stars").click();
  await page.getByLabel(/What should other buyers know/).fill("Quick replies and an honest ad.");
  await page.getByRole("button", { name: "Post review" }).click();
  await expect(page.getByText("Your review is posted.")).toBeVisible();
  await checkA11y(page, "market-review");
});
