import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// Calling off a deal takes both sides once money moved, a parent reads and writes for their child, and people pay
// the price they saw. Every click is checked in the database.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const SECRET = "The girth is torn, call me";
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0]!.id;
async function other(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  return { ctx, page, id: await userId(await signUpMember(page, tag)) };
}
/** Members can't change their own age group, so the test sets it with that guard off, as the other child tests do. */
async function makeChild(child: string, parent: string) {
  await sql(`set session_replication_role = replica;
    update horsegpt.accounts set age_group = '13_17', is_18_plus = false where user_id = '${child}';
    set session_replication_role = origin;`);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
             select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, child]);
}
async function seedAd(seller: string, title: string, cents = 1_000_000) {
  const { id } = (await sql<One>(
    `insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, state, city, photos, description)
     values ($1, 'horse_sale', 'active', $2, $3, 'obo', 'TX', 'Sample Town', $4::jsonb, 'Sample ad for the click-through test.') returning id`,
    [seller, title, cents, JSON.stringify([{ path: `${seller}/sample/1-photo.jpg`, alt: null }])]))[0]!;
  return id;
}
const openDeal = async (listing: string, buyer: string) => (await sql<One>("select horsegpt.market_deal_open($1, $2, 1000000, 'ad', null, null, null, null) as id", [listing, buyer]))[0]!.id;
const deal = async (id: string) => (await sql<{ cancel_asked_at: Date | null; cancelled_at: Date | null; problem_at: Date | null }>("select cancel_asked_at, cancelled_at, problem_at from horsegpt.tradingpost_orders where id = $1", [id]))[0]!;
const sure = async (page: Page, label: string, confirm: string) => {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("button", { name: confirm, exact: true }).click();
};
async function shot(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("after the buyer paid, calling off is asked and agreed, and the deal can still be reported", async ({ page, browser }) => {
  const s = await other(browser, "askseller");
  const me = await userId(await signUpMember(page, "askbuyer"));
  const id = await openDeal(await seedAd(s.id, `Asked mare ${Date.now().toString(36)}`), me);
  await page.goto(`/market/deals/${id}`);
  await sure(page, "I sent the payment", "Yes, that's right");
  await expect(page.getByText("Ask to call off this deal")).toBeVisible();

  await s.page.goto(`/market/deals/${id}`);
  await s.page.getByText("Ask to call off this deal").click();
  await s.page.getByLabel("Why are you calling it off?").fill("I decided to keep her.");
  await sure(s.page, "Ask the other side", "Yes, ask them");
  await expect(s.page.getByText("You asked to call off this deal. The other side has to agree.")).toBeVisible();
  await expect(s.page.getByLabel("Why are you calling it off?")).toHaveCount(0);
  expect((await deal(id)).cancelled_at).toBeNull();
  await shot(s.page, "deal-asked");

  await page.reload();
  await expect(page.getByText("The other side asks to call off this deal.")).toBeVisible();
  await expect(page.getByText("I decided to keep her.")).toBeVisible();
  await page.getByText("Agree to call it off").click();
  await shot(page, "deal-agree");
  await sure(page, "Agree and call it off", "Yes, call it off");
  await expect(page.getByText("This deal was called off.")).toBeVisible();
  expect((await deal(id)).cancelled_at).not.toBeNull();

  await page.getByText("Report a problem").click();
  await page.getByLabel("What went wrong?").fill("My money didn't come back.");
  await page.getByRole("button", { name: "Send the problem" }).click();
  await expect.poll(async () => (await deal(id)).problem_at).not.toBeNull();
  await expect(page.getByText("Called off, with a problem open.")).toBeVisible();
  await shot(page, "deal-off-reported");
  await s.ctx.close();
});

test("an adult's words on a child's deal and visit are read and answered by the parent", async ({ page, browser }) => {
  const parent = await userId(await signUpMember(page, "wparent"));
  const child = await other(browser, "wchild");
  const buyer = await other(browser, "wbuyer");
  await makeChild(child.id, parent);
  const tag = Date.now().toString(36);
  const ads = { deal: await seedAd(child.id, `Youth pony ${tag}`), visit: await seedAd(child.id, `Youth cart ${tag}`) };
  for (const a of Object.values(ads)) await sql(`do $$ begin perform set_config('horsegpt.market_parent', 'on', true); update horsegpt.listings set parent_ok = 'yes' where id = '${a}'; end $$`);
  const id = await openDeal(ads.deal, buyer.id);

  // The adult reports a problem and asks to come and see another ad.
  await buyer.page.goto(`/market/deals/${id}`);
  await buyer.page.getByText("Report a problem").click();
  await buyer.page.getByLabel("What went wrong?").fill(SECRET);
  await buyer.page.getByRole("button", { name: "Send the problem" }).click();
  await expect(buyer.page.getByText(SECRET)).toBeVisible();
  await buyer.page.goto(`/market/${ads.visit}`, { waitUntil: "networkidle" });
  await buyer.page.getByText("Ask for a visit, trial or vet check").click();
  await buyer.page.getByLabel("Day and time").fill(new Date(Date.now() + 172_800_000).toISOString().slice(0, 16));
  await buyer.page.locator("#v-note").fill(`${SECRET} about the visit`);
  await buyer.page.getByRole("button", { name: "Send the request" }).click();
  await expect(buyer.page.getByText("Sent. You'll be told when the seller answers.")).toBeVisible();

  // The child sees that there is a message, never the words, and has no box to write in.
  await child.page.goto(`/market/deals/${id}`);
  await expect(child.page.getByText("your parent or guardian reads and writes the messages on this deal", { exact: false })).toBeVisible();
  await expect(child.page.getByText("Your parent has this message").first()).toBeVisible();
  await expect(child.page.getByText(SECRET)).toHaveCount(0);
  await expect(child.page.getByRole("main").getByRole("textbox")).toHaveCount(0);
  await expect(child.page.getByRole("link", { name: "Message them" })).toHaveCount(0);
  await shot(child.page, "deal-child");
  await child.page.goto("/market/offers");
  await expect(child.page.getByRole("listitem", { name: `Youth cart ${tag}` })).toContainText("Your parent has this message");
  await expect(child.page.getByText(SECRET)).toHaveCount(0);
  await expect(child.page.getByLabel("Note back (optional)")).toHaveCount(0);
  await shot(child.page, "offers-child");

  // The parent reads both, answers both, and finds the deal from their own page.
  await page.goto("/market/parent", { waitUntil: "networkidle" });
  const visit = page.getByRole("listitem", { name: `Youth cart ${tag}` });
  await expect(visit).toContainText(`${SECRET} about the visit`);
  await visit.getByLabel("Note back (optional)").fill("I will meet you there.");
  await visit.getByRole("button", { name: "Say yes" }).click();
  await expect.poll(async () => (await sql<{ answer: string | null }>("select answer from horsegpt.market_visits where listing_id = $1", [ads.visit]))[0]!.answer).toBe("I will meet you there.");
  await page.locator("#activity a").first().click();
  const did = page.getByRole("list", { name: "What your child does here" });
  await did.getByRole("link", { name: `Youth pony ${tag}` }).first().waitFor();
  const asked = did.getByRole("listitem").filter({ hasText: `${SECRET} about the visit` });
  await expect(asked).toContainText(`Buyer said${SECRET} about the visit`);
  await expect(asked).toContainText("Seller saidI will meet you there.");
  await shot(page, "market-parent-child");
  await page.locator(`#activity a[href="/market/deals/${id}"]`).click();
  await expect(page.getByText(/This is your child.s deal/)).toBeVisible();
  await expect(page.getByText(SECRET)).toBeVisible();
  await page.getByLabel("Write about the problem").fill("We will send a new girth.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("We will send a new girth.")).toBeVisible();
  await shot(page, "deal-parent");
  await buyer.page.goto(`/market/deals/${id}`);
  await expect(buyer.page.getByText("We will send a new girth.")).toBeVisible();
  await child.ctx.close();
  await buyer.ctx.close();
});

test("a price that moved is refused and shown, for an ad and for a basket", async ({ page, browser }) => {
  const s = await other(browser, "moveseller");
  const me = await userId(await signUpMember(page, "movebuyer"));
  const tag = Date.now().toString(36);
  const ad = await seedAd(s.id, `Moved mare ${tag}`);
  const deals = async () => (await sql<{ amount_cents: number }>("select amount_cents from horsegpt.tradingpost_orders where buyer_id = $1", [me])).map((d) => d.amount_cents);
  await page.goto(`/market/${ad}`, { waitUntil: "networkidle" });
  await sql("update horsegpt.listings set price_cents = 1200000 where id = $1", [ad]);
  await sure(page, "Buy at this price", "Yes, I am buying it");
  await expect(page.getByText("The price changed while you had this open.", { exact: false })).toBeVisible();
  expect(await deals()).toEqual([]);
  await expect(page.getByText("This opens a deal with the seller at", { exact: false })).toContainText("$12,000");
  await shot(page, "ad-price-moved");
  await sure(page, "Buy at this price", "Yes, I am buying it");
  await expect(page).toHaveURL(/\/market\/deals\//);
  expect(await deals()).toEqual([1_200_000]);

  const shop = (await sql<One>("insert into horsegpt.shops (owner_id, name, how_to_pay) values ($1, $2, 'Cash at pickup.') returning id", [s.id, `Moving Tack ${tag}`]))[0]!.id;
  const product = (await sql<One>("insert into horsegpt.shop_products (shop_id, title, status) values ($1, $2, 'live') returning id", [shop, `Bridle ${tag}`]))[0]!.id;
  await sql("insert into horsegpt.shop_variants (product_id, price_cents, stock) values ($1, 5000, 10)", [product]);
  await page.goto(`/shop/product/${product}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add to basket" }).click();
  await page.goto(`/shop/basket?shop=${shop}`, { waitUntil: "networkidle" });
  const total = page.locator("dl").filter({ hasText: "Total" });
  await expect(total).toContainText("$50");
  await sql("update horsegpt.shop_variants set price_cents = 6000 where product_id = $1", [product]);
  await page.getByRole("button", { name: "Place the order" }).click();
  await expect(page.getByText("The price changed while you had this open.", { exact: false })).toBeVisible();
  await expect(total).toContainText("$60");
  await shot(page, "basket-price-moved");
  expect(await sql("select 1 from horsegpt.shop_orders where shop_id = $1", [shop])).toHaveLength(0);

  // The next member on this phone starts with an empty basket.
  await page.context().clearCookies();
  await signUpMember(page, "nextmember");
  await page.goto(`/shop/basket?shop=${shop}`, { waitUntil: "networkidle" });
  await expect(page.getByText("Your basket is empty")).toBeVisible();
  await s.ctx.close();
});
