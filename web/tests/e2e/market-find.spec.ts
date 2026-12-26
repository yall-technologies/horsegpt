import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Finding in the marketplace: every filter, distance, sold prices, group boards, saved searches and ads, wanted ads.
// Place search is the stand-in (scripts/mock-riding.mjs): any place is "Sample Town", "nowhere" is not found.
test.setTimeout(150_000);

const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0].id;

async function other(browser: Browser, tag: string) {
  const use = test.info().project.use as BrowserContextOptions;
  const ctx = await browser.newContext({ ...use, baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const email = await signUpMember(page, tag);
  return { ctx, page, id: await userId(email) };
}

async function ad(seller: string, title: string, cents: number, more: { color?: string; sire?: string; video?: boolean; lat?: number; lng?: number } = {}) {
  const [row] = await sql<{ id: string }>(
    `insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, state, city, sex, breed, foal_year, color, sire, video_url, lat, lng, photos)
     values ($1, 'horse_sale', 'active', $2, $3, 'fixed', 'TX', 'Sample Town', 'mare', 'Quarter Horse', 2017, $4, $5, $6, $7, $8, $9::jsonb) returning id`,
    [seller, title, cents, more.color ?? null, more.sire ?? null, more.video ? "https://youtu.be/abcdefghijk" : null, more.lat ?? null, more.lng ?? null,
      JSON.stringify([{ path: `${seller}/sample/1-photo.jpg`, alt: null }])]);
  return row.id;
}

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const openFilters = async (page: Page) => {
  if ((page.viewportSize()?.width ?? 1366) < 768) await page.getByText("Filters and sort").click();
  return page.getByRole("search", { name: "Filter ads" }).filter({ visible: true });
};

test("browse: more filters, distance, price drop, sold prices and a group's board", async ({ page, browser }) => {
  const s = await other(browser, "findsell");
  await s.ctx.close();
  const tag = Date.now().toString(36);
  const near = await ad(s.id, `Near sorrel ${tag}`, 1_000_000, { color: "Sorrel", sire: "Sample Drifter", video: true, lat: 32.76, lng: -97.8 });
  await ad(s.id, `Far bay ${tag}`, 1_200_000, { color: "Bay", lat: 44.9, lng: -93.2 });
  const sold = await ad(s.id, `Sold mare ${tag}`, 900_000);
  await sql("update horsegpt.listings set price_cents = 800000 where id = $1", [near]);
  await sql("update horsegpt.listings set status = 'sold', hide_sold_price = true where id = $1", [sold]);

  const me = await userId(await signUpMember(page, "findbuy"));
  await page.goto(`/market?q=${tag}`);
  const form = await openFilters(page);
  await form.getByText("More filters").click();
  await form.getByLabel("Color").fill("sorrel");
  await form.getByLabel("Sire or dam").fill("Drifter");
  await form.getByLabel("Has a video").check();
  await form.getByLabel("Price dropped").check();
  await form.getByLabel("Town or ZIP").fill("76086");
  await form.getByLabel("Miles", { exact: true }).selectOption("50");
  await form.getByLabel("Sort").selectOption("near");
  await form.getByRole("button", { name: "Show ads" }).click();
  await expect(page).toHaveURL(/near=76086/);
  const ads = page.getByRole("list", { name: "Ads", exact: true });
  await expect(ads.getByRole("link", { name: `Near sorrel ${tag}` })).toBeVisible();
  await expect(ads.getByRole("link", { name: `Far bay ${tag}` })).toHaveCount(0);
  await expect(ads).toContainText("was $10,000");
  await expect(ads).toContainText(/miles? away/);
  await expect(ads).toContainText("Video");
  await checkA11y(page, "market-find-filtered");
  await shot(page, "market-find-filtered");

  await page.goto(`/market?q=${tag}&near=nowhere`);
  await expect(page.getByText("We couldn’t find that place.")).toBeVisible();
  await expect(page.getByRole("link", { name: `Far bay ${tag}` })).toBeVisible();

  await page.goto(`/market?q=${tag}&sold=1`);
  await expect(page.getByText("Showing ads that have sold.")).toBeVisible();
  await expect(page.getByRole("link", { name: `Sold mare ${tag}` })).toBeVisible();
  await expect(page.getByText("Price not shown")).toBeVisible();
  await checkA11y(page, "market-find-sold");
  await shot(page, "market-find-sold");

  const [{ id: group }] = await sql<{ id: string }>(
    "insert into horsegpt.groups (owner_id, name, slug, kind, join_rule, visibility) values ($1, 'Sample Riders', $2, 'club', 'open', 'members') returning id", [me, `sample-riders-${tag}`]);
  await sql("insert into horsegpt.group_members (group_id, user_id, role, status) values ($1, $2, 'owner', 'active') on conflict (group_id, user_id) do update set status = 'active'", [group, me]);
  await sql("insert into horsegpt.listing_groups (listing_id, group_id) values ($1, $2)", [near, group]);
  await page.goto(`/market?group=${group}`);
  await expect(page.getByText("Showing one group’s sale board.")).toBeVisible();
  await expect(page.getByRole("link", { name: `Near sorrel ${tag}` })).toBeVisible();
  await expect(page.getByRole("link", { name: `Far bay ${tag}` })).toHaveCount(0);
  await page.getByRole("link", { name: "Show all ads" }).click();
  await expect(page).not.toHaveURL(/group=/);
});

test("saved: a distance search, how often, rename, note, special price, compare, stop watching", async ({ page, browser }) => {
  const s = await other(browser, "savesell");
  await s.ctx.close();
  const tag = Date.now().toString(36);
  const one = await ad(s.id, `Saved one ${tag}`, 1_000_000, { color: "Sorrel", lat: 32.76, lng: -97.8 });
  const two = await ad(s.id, `Saved two ${tag}`, 2_000_000, { color: "Bay", lat: 32.76, lng: -97.8 });

  const me = await userId(await signUpMember(page, "saver"));
  await page.goto(`/market?q=${tag}&near=76086&miles=100`);
  await page.getByRole("button", { name: `Save: Saved one ${tag}` }).click();
  await expect(page.getByRole("button", { name: `Saved: Saved one ${tag}` })).toBeVisible();
  await page.getByRole("button", { name: `Save: Saved two ${tag}` }).click();
  await expect(page.getByRole("button", { name: `Saved: Saved two ${tag}` })).toBeVisible();
  await page.getByRole("button", { name: "Tell me about new matches" }).first().click();
  await expect(page.getByText(/^Saved\. New ads that match/).first()).toBeVisible();
  const [alert] = await sql<{ id: string; filters: { lat?: number; near?: string; miles?: number } }>("select id, filters from horsegpt.listing_alerts where owner_id = $1", [me]);
  expect(alert.filters).toMatchObject({ lat: 32.7593, near: "76086", miles: 100 });
  const saved = () => sql<{ how_often: string; label: string }>("select how_often, label from horsegpt.listing_alerts where id = $1", [alert.id]);

  await sql("update horsegpt.listings set price_cents = 900000 where id = $1", [one]);
  await sql("insert into horsegpt.market_saver_prices (listing_id, amount_cents, expires_at) values ($1, 850000, now() + interval '2 days')", [one]);

  await page.goto("/market/saved");
  const searches = page.getByRole("list", { name: "Saved searches" });
  await searches.getByLabel("Tell me").selectOption("weekly");
  await searches.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await saved())[0].how_often).toBe("weekly");
  await searches.getByRole("button", { name: "Pause" }).click();
  await expect.poll(async () => (await saved())[0].how_often).toBe("off");
  await searches.getByText("Rename", { exact: true }).click();
  await searches.getByLabel("Name of this search").fill("Close by mares");
  await searches.getByRole("button", { name: "Save name" }).click();
  await expect.poll(async () => (await saved())[0].label).toBe("Close by mares");

  const cards = page.getByRole("list", { name: "Saved ads" });
  const first = cards.getByRole("listitem").filter({ has: page.getByRole("link", { name: `Saved one ${tag}` }) });
  await expect(first.getByText("Price dropped")).toBeVisible();
  await expect(first).toContainText("$8,500");
  await expect(first.getByRole("link", { name: "Buy at this price" })).toHaveAttribute("href", `/market/${one}`);
  await first.getByText("Add a private note").click();
  await first.getByLabel("Your note").fill("Ask about her feet");
  await first.getByRole("button", { name: `Save note: Saved one ${tag}` }).click();
  await expect.poll(async () => (await sql<{ note: string | null }>("select note from horsegpt.listing_saves where user_id = $1 and listing_id = $2", [me, one]))[0].note).toBe("Ask about her feet");
  await checkA11y(page, "market-find-saved");
  await shot(page, "market-find-saved");

  await page.getByLabel(`Compare: Saved one ${tag}`).check();
  await page.getByLabel(`Compare: Saved two ${tag}`).check();
  await page.getByRole("button", { name: "Compare ticked ads" }).click();
  const table = page.getByRole("table");
  await expect(table).toContainText("Sorrel");
  await expect(table).toContainText("Bay");
  await checkA11y(page, "market-find-compare");
  await shot(page, "market-find-compare");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(two).toBeTruthy();

  await page.goto(`/market/saved?open=${alert.id}`);
  await expect(page).toHaveURL(/near=76086/);
  await expect.poll(async () => (await sql<{ seen: boolean }>("select last_matched_at is not null as seen from horsegpt.listing_alerts where id = $1", [alert.id]))[0].seen).toBe(true);

  await page.goto("/market/saved");
  await page.getByRole("button", { name: /Stop watching: Close by mares/i }).click();
  await page.getByRole("button", { name: /Stop watching: Close by mares/i }).click();
  await expect.poll(async () => (await saved()).length).toBe(0);
});

test("wanted: post, change, see matches, answer with my ad, found it", async ({ page, browser }) => {
  const buyer = await other(browser, "wanter");
  const tag = Date.now().toString(36);
  const me = await userId(await signUpMember(page, "answerer"));
  const mine = await ad(me, `My answer mare ${tag}`, 700_000);

  await buyer.page.goto("/market/wanted");
  await buyer.page.getByText("Post a wanted ad").click();
  await buyer.page.getByLabel("What you're looking for").fill(`Looking for a mare ${tag}`);
  await buyer.page.getByLabel("Section").first().selectOption("horse_sale");
  await buyer.page.getByLabel("Price up to, in dollars").first().fill("8000");
  await buyer.page.getByRole("button", { name: "Post wanted ad" }).click();
  await expect(buyer.page.getByText("Your wanted ad is up.")).toBeVisible();
  const want = () => sql<{ id: string; status: string; title: string; filters: Record<string, unknown> }>("select id, status, title, filters from horsegpt.market_wants where user_id = $1", [buyer.id]);
  expect((await want())[0].filters).toMatchObject({ kind: "horse_sale", maxPrice: 8000 });
  await buyer.page.reload();
  const own = buyer.page.getByRole("list", { name: "Your wanted ads" });
  await expect(own.getByRole("link", { name: /See the ads that match/ })).toBeVisible();
  await own.getByText("Change it", { exact: true }).click();
  await own.getByLabel("More about it").fill("Quiet on trails.");
  await own.getByRole("button", { name: "Save changes" }).click();
  await expect(own.getByText("Your wanted ad is up to date.")).toBeVisible();
  await checkA11y(buyer.page, "market-find-wanted-mine");
  await shot(buyer.page, "market-find-wanted-mine");

  await page.goto("/market/wanted");
  const search = page.getByRole("search", { name: "Find wanted ads" });
  await search.getByLabel("Words").fill(tag);
  await search.getByRole("button", { name: "Search wanted" }).click();
  const list = page.getByRole("list", { name: "Wanted ads", exact: true });
  await list.getByText("Send one of your ads").click();
  await list.getByLabel("Your ad").selectOption(mine);
  await list.getByLabel("A line to go with it").fill("She is quiet on trails.");
  await list.getByRole("button", { name: "Send my ad" }).click();
  await expect(list.getByRole("link", { name: "Open the conversation" })).toBeVisible();
  expect(await sql("select kind from horsegpt.market_notices where user_id = $1 and about = $2", [buyer.id, mine])).toEqual([{ kind: "want" }]);
  await checkA11y(page, "market-find-wanted-answer");
  await shot(page, "market-find-wanted-answer");

  const found = buyer.page.getByRole("button", { name: /I found it: Looking for a mare/ });
  await found.click();
  await found.click();
  await expect.poll(async () => (await want())[0].status).toBe("found");
  await buyer.ctx.close();
});
