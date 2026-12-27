import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// From an ad to a deal: questions, reports, offers and counters, visits, the seller's tools, several ads at once, a parent's yes.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0].id;
async function other(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const id = await userId(await signUpMember(page, tag));
  return { ctx, page, id };
}
const seed = async (seller: string, title: string, cents = 1_000_000) => (await sql<{ id: string }>(
  `insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, state, city, photos, description)
   values ($1, 'horse_sale', 'active', $2, $3, 'obo', 'TX', 'Sample Town', $4::jsonb, 'Sample ad. Pay by wire transfer only.') returning id`,
  [seller, title, cents, JSON.stringify([{ path: `${seller}/sample/1-photo.jpg`, alt: null }])]))[0].id;
async function shot(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}
const sure = async (page: Page, label: string, confirm: string) => {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("button", { name: confirm, exact: true }).click();
};

test("a question, a report and a trial on an ad", async ({ page, browser }) => {
  const buyer = await userId(await signUpMember(page, "obuyer"));
  const s = await other(browser, "oseller");
  const title = `Offer mare ${Date.now().toString(36)}`;
  const ad = await seed(s.id, title);

  await page.goto(`/market/${ad}`, { waitUntil: "networkidle" });
  await expect(page.getByText("words that scammers often use")).toBeVisible();
  await page.getByLabel("Ask a question everyone can read").fill("Does she haul well?");
  await page.getByRole("button", { name: "Post the question" }).click();
  await expect(page.getByText("Your question is on the ad.")).toBeVisible();
  await expect.poll(async () => (await sql("select 1 from horsegpt.listing_questions where listing_id = $1 and asked_by = $2", [ad, buyer])).length).toBe(1);

  await page.getByText("Ask for a visit, trial or vet check").click();
  await page.getByLabel("What you're asking for").selectOption("trial");
  await page.getByLabel("Day and time").fill("2027-06-01T10:00");
  await page.getByLabel(/^Until/).fill("2027-06-08T10:00");
  await page.getByRole("button", { name: "Send the request" }).click();
  await expect(page.getByText("You'll be told when the seller answers.")).toBeVisible();

  await page.getByText("Report", { exact: true }).click();
  await page.getByRole("radio", { name: "Something else" }).check();
  await page.getByLabel("Note for the admin (optional)").fill("The height is wrong.");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent.", { exact: false })).toBeVisible();
  await expect.poll(async () => (await sql<{ reason: string; note: string }>("select reason, note from horsegpt.reports where exact_kind = 'listing' and target_id = $1 and reporter is not null", [ad]))[0]).toEqual({ reason: "other", note: "The height is wrong." });
  await shot(page, "market-ad-buyer");

  await s.page.goto(`/market/${ad}`, { waitUntil: "networkidle" });
  await s.page.getByLabel("Your answer").fill("Yes, she walks right on.");
  await s.page.getByRole("button", { name: "Post the answer" }).click();
  await expect.poll(async () => (await sql<{ answer: string | null }>("select answer from horsegpt.listing_questions where listing_id = $1", [ad]))[0].answer).toBe("Yes, she walks right on.");

  await s.page.goto("/market/offers#visits", { waitUntil: "networkidle" });
  await s.page.getByRole("button", { name: "Say yes" }).click();
  await expect(s.page.getByRole("link", { name: "Read and sign the trial paper" })).toBeVisible();
  // The seller reads the time the buyer picked, not the server's clock.
  await expect(s.page.getByText("Tue, Jun 1, 10:00 AM")).toBeVisible();
  await expect.poll(async () => (await sql<{ status: string }>("select status from horsegpt.market_visits where listing_id = $1", [ad]))[0].status).toBe("yes");
  await shot(s.page, "market-visits");
  await s.ctx.close();
});

test("too low, then an offer, a counter and a deal", async ({ page, browser }) => {
  await signUpMember(page, "cbuyer");
  const s = await other(browser, "cseller");
  const title = `Counter gelding ${Date.now().toString(36)}`;
  const ad = await seed(s.id, title);

  await s.page.goto("/market/mine", { waitUntil: "networkidle" });
  await s.page.getByText("Private settings", { exact: true }).click();
  await s.page.getByLabel(/^Lowest offer/).fill("5000");
  await s.page.getByRole("button", { name: "Save private settings" }).click();
  await expect(s.page.getByText("Only you can see these.")).toBeVisible();

  await page.goto(`/market/${ad}`, { waitUntil: "networkidle" });
  await page.getByText("Make an offer", { exact: true }).click();
  await page.getByLabel("Your offer in dollars").fill("100");
  await page.getByRole("button", { name: "Send the offer" }).click();
  await expect(page.getByText("The seller isn't taking offers that low.")).toBeVisible();
  await expect(page.getByText("$5,000")).toHaveCount(0);
  await page.getByLabel("Your offer in dollars").fill("8000");
  await page.getByRole("button", { name: "Send the offer" }).click();
  await expect(page.getByText("Offer sent.")).toBeVisible();

  await s.page.goto("/market/offers", { waitUntil: "networkidle" });
  const theirs = s.page.getByRole("listitem", { name: title });
  await theirs.getByText("Name another price").click();
  await theirs.getByLabel("Your price in dollars").fill("9000");
  await theirs.getByRole("button", { name: "Send your price" }).click();
  await expect(s.page.getByText("Your price is sent.")).toBeVisible();
  await shot(s.page, "market-offers-seller");

  await page.goto("/market/offers", { waitUntil: "networkidle" });
  await sure(page, "Accept", "Yes, accept it");
  await expect(page.getByRole("link", { name: "Open the deal" }).first()).toBeVisible();
  await expect.poll(async () => (await sql<{ amount_cents: number }>("select amount_cents from horsegpt.tradingpost_orders where listing_uuid = $1", [ad]))[0]?.amount_cents).toBe(900_000);
  await shot(page, "market-offers-buyer");
  await s.ctx.close();
});

test("still for sale, a special price, and several ads from a list", async ({ page }) => {
  const me = await userId(await signUpMember(page, "lister"));
  const title = `Still mare ${Date.now().toString(36)}`;
  const ad = await seed(me, title);

  await page.goto(`/market/mine?ask=${ad}`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Is this still for sale?" })).toBeVisible();
  await shot(page, "market-mine-ask");
  await page.getByRole("button", { name: "Yes, it is" }).click();
  await expect(page).toHaveURL(/done=yes/);
  await expect.poll(async () => (await sql<{ ok: boolean }>("select checked_at is not null as ok from horsegpt.listings where id = $1", [ad]))[0].ok).toBe(true);

  await page.getByText("Special price for people who saved it").click();
  await page.getByLabel("Special price in dollars").fill("9500");
  await page.getByRole("button", { name: "Send the special price" }).click();
  await expect(page.getByText("nobody has saved this ad yet")).toBeVisible();
  await expect.poll(async () => (await sql("select 1 from horsegpt.market_saver_prices where listing_id = $1", [ad])).length).toBe(1);

  await page.goto("/market/new", { waitUntil: "networkidle" });
  await page.getByText("Add several ads from a list").click();
  await page.getByLabel("Your list, one ad on each line").fill("Barrel saddle, 850, Austin TX\nRoping saddle, 1,200, OK");
  await page.getByRole("button", { name: "Save as drafts" }).click();
  await expect(page.getByText("Saved as drafts.")).toBeVisible();
  await expect.poll(async () => await sql("select title, price_cents::int as cents, state from horsegpt.listings where seller_id = $1 and status = 'draft' order by title", [me]))
    .toEqual([{ title: "Barrel saddle", cents: 85_000, state: "TX" }, { title: "Roping saddle", cents: 120_000, state: "OK" }]);
  await shot(page, "market-add-list");
  await page.goto("/market/new?section=feed", { waitUntil: "networkidle" });
  await expect(page.getByLabel("Category")).toHaveValue("Hay and feed");
});

test("a parent says yes to a child's ad", async ({ page, browser }) => {
  const parent = await userId(await signUpMember(page, "oparent"));
  const child = await other(browser, "ochild");
  // Members can't change their own age group, so the test sets it with that guard off, as the other child tests do.
  await sql(`set session_replication_role = replica;
    update horsegpt.accounts set age_group = '13_17', is_18_plus = false where user_id = '${child.id}';
    set session_replication_role = origin;`);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
             select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, child.id]);
  const title = `Youth saddle ${Date.now().toString(36)}`;
  const ad = await seed(child.id, title, 50_000);
  await child.page.goto(`/market/${ad}?posted=1`, { waitUntil: "networkidle" });
  await expect(child.page.getByText("A parent has to say yes before this ad shows.")).toBeVisible();

  await page.goto("/market/parent", { waitUntil: "networkidle" });
  await expect(page.getByRole("listitem", { name: title })).toBeVisible();
  await shot(page, "market-parent");
  await sure(page, "Say yes", "Confirm yes");
  await expect(page.getByText("You said yes.")).toBeVisible();
  await expect.poll(async () => (await sql<{ parent_ok: string }>("select parent_ok from horsegpt.listings where id = $1", [ad]))[0].parent_ok).toBe("yes");
  await child.ctx.close();
});
