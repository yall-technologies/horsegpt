import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// A seller under 18: an agreed price is a deal only after a linked parent says yes. Told from the teen, the buyer and the parent, in English and Spanish.
test.setTimeout(240_000);
test.use({ actionTimeout: 15_000 });

const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));
const base = () => test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0]!.id;
async function person(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: base() });
  const page = await ctx.newPage();
  return { ctx, page, id: await userId(await signUpMember(page, tag)) };
}
const loud = (text: string) => sql(`set session_replication_role = replica; ${text}; set session_replication_role = origin;`);
/** A teen whose parent said yes to the ad, that parent, and a buyer. Offers start in the database; what is tested is pressed on the screens. */
async function sale(browser: Browser, cents = 500_000) {
  const [teen, parent, buyer] = [await person(browser, "steen"), await person(browser, "sparent"), await person(browser, "sbuyer")];
  await loud(`update horsegpt.accounts set age_group = '13_17', is_18_plus = false where user_id = '${teen.id}'`);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
             select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent.id, teen.id]);
  const title = `Sample saddle ${Date.now().toString(36)}`;
  const [l] = await sql<{ id: string }>(`insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, state, city, photos, description)
    values ($1, 'horse_sale', 'active', $2, $3, 'obo', 'TX', 'Sample Town', $4::jsonb, 'Sample ad.') returning id`, [teen.id, title, cents, JSON.stringify([{ path: `${teen.id}/sample/1-photo.jpg`, alt: null }])]);
  return { teen, parent, buyer, title, ad: l!.id, end: async () => { for (const p of [teen, parent, buyer]) await p.ctx.close(); } };
}
type Sale = Awaited<ReturnType<typeof sale>>;
const adYes = (s: Sale) => loud(`update horsegpt.listings set parent_ok = 'yes', live_at = now() where id = '${s.ad}'`);
const offered = async (s: Sale, cents: number, fromBuyer = true) => (await sql<{ id: string }>(`insert into horsegpt.market_offers (listing_id, buyer_id, seller_id, amount_cents, note, from_buyer, status, expires_at, sent_at)
  values ($1, $2, $3, $4, 'I can pick it up Saturday.', $5, 'open', now() + interval '2 days', now()) returning id`, [s.ad, s.buyer.id, s.teen.id, cents, fromBuyer]))[0]!.id;
const waits = async (s: Sale, cents: number) => (await sql<{ id: string }>(`insert into horsegpt.market_offers (listing_id, buyer_id, seller_id, amount_cents, status, expires_at, sent_at)
  values ($1, $2, $3, $4, 'waiting_seller_parent', now() + interval '2 days', now()) returning id`, [s.ad, s.buyer.id, s.teen.id, cents]))[0]!.id;
const state = async (offer: string) => (await sql<{ status: string }>("select status from horsegpt.market_offers where id = $1", [offer]))[0]!.status;
const deals = async (s: Sale) => (await sql<{ cents: number }>("select amount_cents::int as cents from horsegpt.tradingpost_orders where listing_uuid = $1", [s.ad])).map((d) => d.cents);
const minute = () => sql("select horsegpt.market_minute_run()");
const go = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });
const sure = async (at: Page | Locator, label: string, confirm: string) => {
  await at.getByRole("button", { name: label, exact: true }).click();
  await at.getByRole("button", { name: confirm, exact: true }).click();
};
/** The same words on the screen in English, then in Spanish, with a picture of each. */
async function both(page: Page, name: string, words: string[]) {
  const look = async (lang: string, say: (w: string) => string) => {
    for (const w of words) await expect(page.getByText(say(w), { exact: false }).first(), `${name} ${lang}: ${w}`).toBeVisible();
    await checkA11y(page, `${name}-${lang}`);
    await checkFits(page, `${name}-${lang}`);
    await page.screenshot({ path: test.info().outputPath(`${name}-${lang}.png`), fullPage: true });
  };
  await look("en", (w) => w);
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: base() }]);
  await page.reload({ waitUntil: "networkidle" });
  for (const w of words) expect(ES[w], `no Spanish for: ${w}`).toBeTruthy();
  await look("es", (w) => ES[w]!);
  await page.context().clearCookies({ name: "hg_lang" });
  await page.reload({ waitUntil: "networkidle" });
}

test("the teen accepts, the parent says yes, and only then there is a deal", async ({ browser }) => {
  const s = await sale(browser);
  await adYes(s);
  const o = await offered(s, 400_000);

  await go(s.teen.page, "/market/offers");
  await both(s.teen.page, "teen-turn", ["You’re under 18, so your parent or guardian has to say yes too before it’s a deal."]);
  await sure(s.teen.page, "Accept", "Yes, accept it");
  await expect(s.teen.page.getByText("Your yes is saved. It's a deal once the seller's parent or guardian says yes. We told them.").or(s.teen.page.getByText("You and the buyer agree on the price.")).first()).toBeVisible();
  await expect.poll(() => state(o)).toBe("waiting_seller_parent");
  expect(await deals(s)).toEqual([]);
  await go(s.teen.page, "/market/offers");
  await both(s.teen.page, "teen-waits", ["You and the buyer agree on the price. It’s a deal once your parent or guardian says yes. We told them.", "Waiting for your parent or guardian to say yes"]);
  await expect(s.teen.page.getByRole("button", { name: "Accept", exact: true })).toHaveCount(0);

  await go(s.buyer.page, "/market/offers");
  await both(s.buyer.page, "buyer-waits", ["You both agree on the price. It’s a deal once the seller’s parent or guardian says yes. Don’t pay before then.", "Waiting for the seller's parent or guardian to say yes"]);

  await go(s.parent.page, "/market/parent");
  await both(s.parent.page, "parent-asked", ["Wants to accept an offer", "Buyer said", "If you say yes, a deal opens at this price. Until then nothing is agreed."]);
  const card = s.parent.page.getByRole("listitem", { name: s.title });
  await expect(card.getByText("$4,000")).toBeVisible();
  await sure(card, "Say yes", "Confirm yes");
  await expect(s.parent.page.getByText("You said yes.")).toBeVisible();
  expect(await deals(s)).toEqual([400_000]);
  await go(s.buyer.page, "/market/offers");
  await expect(s.buyer.page.getByRole("link", { name: "Open the deal" }).first()).toBeVisible();
  for (const p of [s.teen, s.buyer, s.parent]) await go(p.page, "/notifications");
  await both(s.parent.page, "parent-notices", ["Your child wants to accept an offer. Say yes or no"]);
  await both(s.teen.page, "teen-notices", ["Your parent said yes. Your deal is open"]);
  await both(s.buyer.page, "buyer-notices", ["The seller's parent or guardian has to say yes to this offer"]);
  await s.end();
});

test("the buyer takes the teen's counter price, and the parent says no", async ({ browser }) => {
  const s = await sale(browser);
  await adYes(s);
  const o = await offered(s, 450_000, false);
  await go(s.buyer.page, "/market/offers");
  await sure(s.buyer.page, "Accept", "Yes, accept it");
  await expect.poll(() => state(o)).toBe("waiting_seller_parent");
  await go(s.parent.page, "/market/parent");
  await sure(s.parent.page.getByRole("listitem", { name: s.title }), "Say no", "Confirm no");
  await expect(s.parent.page.getByText("You said no.")).toBeVisible();
  expect(await deals(s)).toEqual([]);
  await go(s.teen.page, "/market/offers");
  await both(s.teen.page, "teen-no", ["Your parent or guardian said no"]);
  await go(s.buyer.page, "/market/offers");
  await both(s.buyer.page, "buyer-no", ["The seller's parent or guardian said no"]);
  await go(s.buyer.page, "/notifications");
  await both(s.buyer.page, "buyer-no-notice", ["The seller's parent or guardian said no to this offer"]);
  await s.end();
});

test("a special price waits for the parent, and either side can take it back", async ({ browser }) => {
  const s = await sale(browser);
  await adYes(s);
  await sql("insert into horsegpt.listing_saves (listing_id, user_id) values ($1, $2)", [s.ad, s.buyer.id]);
  await go(s.teen.page, "/market/mine");
  await s.teen.page.getByText("Special price for people who saved it").click();
  await s.teen.page.getByLabel("Special price in dollars").fill("3000");
  await s.teen.page.getByRole("button", { name: "Send the special price" }).click();
  await expect.poll(async () => (await sql("select 1 from horsegpt.market_saver_prices where listing_id = $1", [s.ad])).length).toBe(1);
  await go(s.buyer.page, `/market/${s.ad}`);
  await sure(s.buyer.page, "Buy at the special price", "Yes, I am buying it");
  await expect(s.buyer.page).toHaveURL(/\/market\/offers\?done=parent/);
  await both(s.buyer.page, "buyer-special", ["You said yes to the price. It’s a deal once the seller’s parent or guardian says yes too."]);
  expect(await deals(s)).toEqual([]);
  await go(s.buyer.page, `/market/${s.ad}`);
  await expect(s.buyer.page.getByText("You have an offer on this ad for")).toBeVisible();
  await go(s.teen.page, "/market/offers");
  await sure(s.teen.page, "Take it back", "Yes, take it back");
  await expect.poll(async () => (await sql<{ status: string }>("select status from horsegpt.market_offers where listing_id = $1", [s.ad]))[0]!.status).toBe("taken_back");
  await go(s.parent.page, "/market/parent");
  await expect(s.parent.page.getByText("Nothing is waiting for you")).toBeVisible();
  await s.end();
});

test("the teen changes the price while the parent has the page open: the parent reads it again", async ({ browser }) => {
  const s = await sale(browser);
  await go(s.parent.page, "/market/parent");
  const card = s.parent.page.getByRole("listitem", { name: s.title });
  await expect(card.getByText("$5,000")).toBeVisible();
  await sql("update horsegpt.listings set price_cents = 100 where id = $1", [s.ad]);
  await sure(card, "Say yes", "Confirm yes");
  await expect(s.parent.page.getByText("The ad changed while you had this open. Read it again, then answer.")).toBeVisible();
  await expect(card.getByText("$1", { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "Say yes", exact: true })).toBeVisible(); // the two taps start over
  await s.parent.page.screenshot({ path: test.info().outputPath("parent-ad-changed.png"), fullPage: true });
  const ok = async () => (await sql<{ ok: string }>("select parent_ok as ok from horsegpt.listings where id = $1", [s.ad]))[0]!.ok;
  expect(await ok()).toBe("waiting");
  await go(s.parent.page, "/market/parent");
  await sure(card, "Say yes", "Confirm yes");
  await expect.poll(ok).toBe("yes");
  await s.end();
});

test("nobody answers, the parent link ends, or the teen turns 18", async ({ browser }) => {
  const s = await sale(browser);
  await adYes(s);
  const late = await waits(s, 300_000);
  await sql("update horsegpt.market_offers set expires_at = now() - interval '1 minute' where id = $1", [late]);
  await minute();
  expect(await state(late)).toBe("expired");
  await go(s.buyer.page, "/market/offers");
  await both(s.buyer.page, "buyer-ran-out", ["Ran out of time"]);

  await waits(s, 350_000);
  await sql(`update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'removed' where minor_link = (select link_id from horsegpt_lockbox.links where user_id = $1)`, [s.teen.id]);
  await minute();
  await go(s.teen.page, `/market/${s.ad}`);
  await both(s.teen.page, "teen-ad-hidden", ["This ad is hidden because no parent or guardian is linked to your account. Link one, then change the ad to ask them."]);
  await go(s.teen.page, "/notifications");
  await both(s.teen.page, "teen-hidden-notices", ["Your ad is hidden. You have no parent or guardian linked", "This offer is closed. You have no parent or guardian linked", "The offer ran out before your parent or guardian answered"]);
  await go(s.buyer.page, "/notifications");
  await both(s.buyer.page, "buyer-closed-notices", ["This offer is closed. The seller has no parent or guardian linked", "The offer ran out before the seller's parent or guardian answered"]);
  await s.end();

  const t = await sale(browser);
  await adYes(t);
  const o = await offered(t, 400_000);
  await sql("update horsegpt.market_offers set status = 'waiting_seller_parent' where id = $1", [o]);
  await loud(`update horsegpt.accounts set age_group = '18_plus', is_18_plus = true, adult_on = current_date where user_id = '${t.teen.id}'`);
  await minute();
  expect(await state(o)).toBe("open");
  await go(t.teen.page, "/notifications");
  await both(t.teen.page, "turned-18-notice", ["You are 18 now, so you answer this offer yourself"]);
  await go(t.teen.page, "/market/offers");
  await expect(t.teen.page.getByText("You’re under 18")).toHaveCount(0);
  await sure(t.teen.page, "Accept", "Yes, accept it");
  await expect.poll(() => deals(t)).toEqual([400_000]);
  await t.end();
});
