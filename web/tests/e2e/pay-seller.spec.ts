import { test, expect, type Page } from "@playwright/test";
import { pageAlert, signUpMember, sql } from "./helpers";
import { bothLanguages, flag, linkParent, makeAdult, makeTeen, other, sellsTickets, staffPage, unlinkParent, userId } from "./pay-seller-helpers";

// The seller's card payments page in every state, in English and Spanish, and what a buyer sees at a shop Stripe has or
// hasn't cleared. What Stripe said is made up and put straight in the database; the trip to Stripe and back is in
// pay-seller-stripe.spec.ts, and every rule is tried in supabase/test/rls_seller_signup.mjs.
test.setTimeout(240_000);
test.use({ actionTimeout: 15_000 });
test.afterEach(async () => { await flag("seller_signup", false); await flag("market_card_pay", false); });

let made = 0;
/** What we last heard from a made-up Stripe about this seller. `by` opened the account: the seller, or a parent. */
async function heard(owner: string, state: string, needs: string[] = [], due: string | null = null, by: string = owner) {
  made += 1;
  await sql(`insert into horsegpt.pay_accounts (owner_id, kind, stripe_account_id, stripe_state, stripe_needs, stripe_due_at, stripe_asked_at, opened_by)
             values ($1, 'seller', $2, $3, $4, $5, now() + interval '1 hour', $6)
             on conflict (owner_id, kind) do update set stripe_account_id = coalesce(pay_accounts.stripe_account_id, excluded.stripe_account_id),
               stripe_state = excluded.stripe_state, stripe_needs = excluded.stripe_needs, stripe_due_at = excluded.stripe_due_at, stripe_asked_at = excluded.stripe_asked_at, opened_by = excluded.opened_by`,
  [owner, `acct_sample${Date.now()}${made}`, state, needs, due, by]);
}
const title = (page: Page, name: string) => expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
const toStripe = (page: Page, name: string) => page.locator('form[action="/pay/seller/open"]').getByRole("button", { name, exact: true });

test("switched off, the page says it isn't open and offers no way to Stripe", async ({ page }) => {
  const me = await userId(await signUpMember(page, "selleroff"));
  await page.goto("/pay/seller", { waitUntil: "networkidle" });
  await title(page, "Not open yet");
  await expect(page.locator('form[action="/pay/seller/open"]')).toHaveCount(0);
  await bothLanguages(page, "seller-off");
  await heard(me, "ready");
  await page.reload();
  await title(page, "Not open yet");
  await expect(page.getByRole("heading", { name: "You can be paid by card" })).toHaveCount(0);
});

test("each thing Stripe can say has its own words and only the button that helps", async ({ page }) => {
  await flag("seller_signup", true);
  const me = await userId(await signUpMember(page, "seller"));
  const see = async (heading: string, button: string | null, name: string) => {
    await page.goto("/pay/seller", { waitUntil: "networkidle" });
    await title(page, heading);
    if (button) await expect(toStripe(page, button)).toBeVisible();
    else await expect(page.locator('form[action="/pay/seller/open"]')).toHaveCount(0);
    await bothLanguages(page, name);
  };
  await see("Get paid by card", "Set up with Stripe", "seller-start");
  await heard(me, "started");
  await see("Finish signing up", "Go on with Stripe", "seller-started");
  await heard(me, "needs", ["external_account", "individual.dob.day", "individual.dob.month"], "2027-03-01T18:00:00Z");
  await see("Stripe needs something more", "Finish it with Stripe", "seller-needs");
  await expect(page.locator("main li").filter({ hasText: "Your date of birth" })).toHaveCount(1);
  await expect(page.getByText(/2027/)).toBeVisible();
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);
  await page.reload();
  await expect(page.getByText("1 mar 2027")).toBeVisible();
  await page.context().clearCookies({ name: "hg_lang" });
  await heard(me, "checking");
  await see("Stripe is checking your details", null, "seller-checking");
  await heard(me, "ready");
  await see("You can be paid by card", null, "seller-ready");
  await heard(me, "ready", ["individual.verification.document"], "2027-03-01T18:00:00Z");
  await see("You can be paid by card", "Finish it with Stripe", "seller-ready-more");
  await heard(me, "blocked");
  await see("You can't be paid by card", null, "seller-closed");
  await page.goto("/pay/seller?problem=limit");
  await expect(pageAlert(page)).toHaveText("You've opened this many times today. Try again tomorrow.");
  await bothLanguages(page, "seller-problem");
});

test("a teen asks, their linked parent sees the child's page, and nobody else does", async ({ page, browser }) => {
  await flag("seller_signup", true);
  const parent = await userId(await signUpMember(page, "sellerparent")), teen = await other(browser, "sellerteen");
  await makeTeen(teen.id);
  await teen.page.goto("/pay/seller", { waitUntil: "networkidle" });
  await expect(teen.page.getByRole("link", { name: "Link a parent or guardian" })).toBeVisible();
  await bothLanguages(teen.page, "seller-teen-no-parent");
  await linkParent(parent, teen.id);
  await teen.page.goto("/pay/seller", { waitUntil: "networkidle" });
  await expect(teen.page.locator('form[action="/pay/seller/open"]')).toHaveCount(0);
  await teen.page.getByRole("button", { name: "Ask my parent or guardian" }).click();
  await expect(teen.page.getByText("We told your parent or guardian.")).toBeVisible();
  await expect(teen.page.getByText("You asked them. They have a notice about it.")).toBeVisible();
  await bothLanguages(teen.page, "seller-teen-asked");
  const [notice] = await sql<{ link: string }>("select link from horsegpt.notifications where user_id = $1 and title like 'Your child wants to be paid by card%'", [parent]);
  expect(notice!.link).toBe(`/pay/seller?child=${teen.id}`);

  await page.goto(notice!.link, { waitUntil: "networkidle" });
  await expect(page.getByText(/^You’re doing this for your child\./)).toBeVisible();
  await expect(toStripe(page, "Set up with Stripe")).toBeVisible();
  await bothLanguages(page, "seller-parent");

  const stranger = await other(browser, "sellerstranger");
  await stranger.page.goto(notice!.link, { waitUntil: "networkidle" });
  await title(stranger.page, "This isn't your child's account");
  await bothLanguages(stranger.page, "seller-not-yours");
  await stranger.ctx.close();
  await teen.ctx.close();
});

test("when a parent is unlinked or the seller turns 18, the page asks for a new sign-up and says whose it was", async ({ page, browser }) => {
  await flag("seller_signup", true);
  const parent = await userId(await signUpMember(page, "firstparent")), teen = await other(browser, "holderteen"), next = await other(browser, "secondparent");
  await makeTeen(teen.id);
  await linkParent(parent, teen.id);
  await linkParent(next.id, teen.id);
  await heard(teen.id, "ready", ["individual.ssn_last_4"], "2027-03-01T18:00:00Z", parent);
  const child = `/pay/seller?child=${teen.id}`;
  await next.page.goto(child, { waitUntil: "networkidle" });
  await title(next.page, "Another parent or guardian set this up");
  await expect(next.page.getByText("Your child can be paid by card.")).toBeVisible();
  await expect(next.page.getByText("What Stripe still needs")).toHaveCount(0);
  await expect(next.page.getByText(/^You’re doing this for your child/)).toHaveCount(0);
  await expect(next.page.locator('form[action="/pay/seller/open"]')).toHaveCount(0);
  await bothLanguages(next.page, "seller-other-parent");

  await unlinkParent(parent, teen.id);
  await next.page.goto(child, { waitUntil: "networkidle" });
  await title(next.page, "Card payments need setting up again");
  await expect(toStripe(next.page, "Set up with Stripe")).toBeVisible();
  await expect(next.page.getByText("You can be paid by card")).toHaveCount(0);
  await bothLanguages(next.page, "seller-again-parent");
  await teen.page.goto("/pay/seller", { waitUntil: "networkidle" });
  await title(teen.page, "Card payments need setting up again");
  await expect(teen.page.getByRole("button", { name: "Ask my parent or guardian" })).toBeVisible();
  await bothLanguages(teen.page, "seller-again-teen");

  await makeAdult(teen.id);
  await teen.page.goto("/pay/seller", { waitUntil: "networkidle" });
  await expect(teen.page.getByText(/^You're 18 now\./)).toBeVisible();
  await expect(toStripe(teen.page, "Set up with Stripe")).toBeVisible();
  await bothLanguages(teen.page, "seller-again-18");
  await teen.ctx.close(); await next.ctx.close();
});

test("a buyer can pick a card only at a shop Stripe has cleared", async ({ page, browser }) => {
  await flag("seller_signup", true);
  await flag("market_card_pay", true);
  const seller = await userId(await signUpMember(page, "cardshop")), buyer = await other(browser, "cardbuyer");
  const [shop] = await sql<{ id: string }>("insert into horsegpt.shops (owner_id, name, how_to_pay) values ($1, 'Sample Card Tack', 'Cash at pickup.') returning id", [seller]);
  const [product] = await sql<{ id: string }>("insert into horsegpt.shop_products (shop_id, title, status) values ($1, 'Lead rope', 'live') returning id", [shop!.id]);
  await sql("insert into horsegpt.shop_variants (product_id, price_cents, stock) values ($1, 1250, 10)", [product!.id]);

  await page.goto("/shop/manage", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "See my card payments" }).click();
  await title(page, "Get paid by card");

  const b = buyer.page;
  await b.goto(`/shop/product/${product!.id}`, { waitUntil: "networkidle" });
  await b.getByRole("button", { name: "Add to basket" }).click();
  await expect(b.getByText("Added to your basket.")).toBeVisible();
  await b.getByRole("link", { name: /^Basket/ }).click();
  await expect(b.getByRole("button", { name: "Place the order" })).toBeEnabled();
  await expect(b.getByText("Cash at pickup.")).toBeVisible();
  await expect(b.getByText("Pay by card (test cards only)")).toHaveCount(0);
  await b.screenshot({ path: test.info().outputPath("basket-not-cleared.png"), fullPage: true });
  await heard(seller, "ready");
  await b.reload({ waitUntil: "networkidle" });
  await b.getByText("Pay by card (test cards only)").click();
  await b.screenshot({ path: test.info().outputPath("basket-cleared.png"), fullPage: true });
  // Stripe closes the account while the basket is open: the order is refused in plain words and nothing is saved.
  await heard(seller, "blocked");
  await b.getByRole("button", { name: "Place the order" }).click();
  await expect(b.getByText("This shop can't take cards right now. Pay the shop directly.")).toBeVisible();
  expect((await sql("select 1 from horsegpt.shop_orders where shop_id = $1", [shop!.id])).length).toBe(0);
  await b.screenshot({ path: test.info().outputPath("basket-refused.png"), fullPage: true });
  // What shows as picked is what is sent, so picking the other one gets the order in.
  await expect(b.getByRole("radio", { name: "Pay by card (test cards only)" })).toBeChecked();
  await b.getByText("Pay the shop directly", { exact: true }).click();
  await b.getByRole("button", { name: "Place the order" }).click();
  await expect(b.getByText("Order placed.")).toBeVisible();
  expect(await sql("select pay_how from horsegpt.shop_orders where shop_id = $1", [shop!.id])).toEqual([{ pay_how: "direct" }]);
  await buyer.ctx.close();
});

test("a paid course can be bought only while its creator can take cards", async ({ page, browser }) => {
  const creator = await userId(await signUpMember(page, "cardcreator")), buyer = await other(browser, "coursebuyer");
  const { course } = await sellsTickets(creator), b = buyer.page;
  const buy = b.getByRole("button", { name: "Buy for $15.00" }), no = b.getByText("This creator can’t take cards right now, so this can’t be bought yet.");
  const see = async (open: boolean) => {
    await b.goto(course, { waitUntil: "networkidle" });
    await expect(open ? buy : no).toBeVisible();
    await expect(open ? no : buy).toHaveCount(0);
  };
  await see(true); // sign-up is off: as before
  await flag("seller_signup", true);
  await see(false);
  await b.screenshot({ path: test.info().outputPath("course-not-cleared.png"), fullPage: true });
  await heard(creator, "ready");
  await see(true);
  await buyer.ctx.close();
});

test("staff see where a seller stands, and can only start over one Stripe has closed; while Stripe can't be asked, nothing changes", async ({ page, browser }) => {
  await flag("seller_signup", true);
  const seller = await userId(await signUpMember(page, "overseller")), staff = await staffPage(browser, "overstaff", seller), s = staff.page;
  const part = s.locator("section").filter({ has: s.getByRole("heading", { name: "Card payments as a seller" }) });
  await s.goto(staff.at, { waitUntil: "networkidle" });
  await expect(s.getByRole("heading", { level: 1 }).last()).toBeVisible();
  await expect(part).toHaveCount(0); // never sold by card
  await heard(seller, "ready");
  await s.reload({ waitUntil: "networkidle" });
  await expect(part.getByText("Cleared by Stripe.")).toBeVisible();
  await expect(part.getByRole("button")).toHaveCount(0);
  await heard(seller, "blocked");
  await s.reload({ waitUntil: "networkidle" });
  await expect(part.getByText("Stripe has closed their account.")).toBeVisible();
  await part.getByLabel(/^Reason/).fill("They wrote to support");
  await part.getByRole("button", { name: "Let them start over" }).click();
  await part.getByRole("button", { name: "Tap again to start over" }).click();
  await expect(part.getByRole("alert")).toHaveText("Stripe didn't answer, so nothing changed. Try again in a minute.");
  await s.screenshot({ path: test.info().outputPath("staff-seller-closed.png"), fullPage: true });
  expect((await sql<{ stripe_state: string }>("select stripe_state from horsegpt.pay_accounts where owner_id = $1", [seller]))[0]!.stripe_state).toBe("blocked");
  await sql("delete from horsegpt.admins where user_id = $1", [staff.id]);
  await staff.ctx.close();
});
