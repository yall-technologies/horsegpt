import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// CounterTop, the feed and tack store, from both sides of the counter. Every step is checked in the database.
// ST-033: a sale with no signal prints a receipt and lands on the house account later.
// ST-043: feed running low becomes an order to the member's store, then an invoice in Money.
// ST-046: every screen reads in Spanish. ST-047: every screen fits a narrow phone.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const NARROW = 375;
const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0]!.id;
const newTag = () => Date.now().toString(36);

async function other(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const id = await userId(await signUpMember(page, tag));
  return { ctx, page, id };
}
async function shot(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

/** A store with a business page, tax, and two products: feed that is taxed at 7.25 percent and hay that isn't. */
async function seedStore(owner: string, tag: string) {
  const one = async (q: string, args: unknown[]) => (await sql<{ id: string }>(q, args))[0]!.id;
  const page = await one("insert into horsegpt.profiles (kind, name, slug, owner_id) values ('business', $1, $2, $3) returning id", [`Sample Feed Page ${tag}`, `sample-feed-${tag}`, owner]);
  const shop = await one("insert into horsegpt.shops (owner_id, name, how_to_pay, profile_id) values ($1, $2, 'Cash or check at the counter.', $3) returning id", [owner, `Sample Feed ${tag}`, page]);
  await sql("insert into horsegpt.store_setup (shop_id, tax_percent, terms_days, receipt_note) values ($1, 7.25, 30, 'Thank you. Sample note.')", [shop]);
  const add = async (title: string, cents: number, stock: number, taxable: boolean) => {
    const product = await one("insert into horsegpt.shop_products (shop_id, title, status) values ($1, $2, 'live') returning id", [shop, title]);
    await sql("insert into horsegpt.store_items (product_id, taxable, vendor, cost_cents) values ($1, $2, 'Sample Mill', 900)", [product, taxable]);
    return one("insert into horsegpt.shop_variants (product_id, price_cents, stock) values ($1, $2, $3) returning id", [product, cents, stock]);
  };
  return { page, shop, name: `Sample Feed ${tag}`, feed: await add(`Sweet feed ${tag}`, 2000, 50, true), hay: await add(`Grass hay ${tag}`, 1500, 40, false) };
}
type Store = Awaited<ReturnType<typeof seedStore>>;
const openAccount = async (s: Store, name: string, member: string | null = null, more: { limit?: number } = {}) =>
  (await sql<{ id: string }>("insert into horsegpt.store_accounts (shop_id, name, member_id, limit_cents) values ($1, $2, $3, $4) returning id", [s.shop, name, member, more.limit ?? null]))[0]!.id;
const pick = (s: Store, member: string) => sql("insert into horsegpt.store_members (user_id, shop_id, shown) values ($1, $2, true)", [member, s.shop]);
const owed = async (account: string) => Number((await sql<{ o: string }>("select horsegpt.store_owed($1) o", [account]))[0]!.o);
const stockOf = async (size: string) => (await sql<{ stock: number }>("select stock from horsegpt.shop_variants where id = $1", [size]))[0]!.stock;
const box = (page: Page, title: string) => page.locator("details").filter({ has: page.locator("summary", { hasText: title }) }).first();
const open = async (page: Page, title: string) => { const d = box(page, title); if (!(await d.evaluate((e) => (e as HTMLDetailsElement).open))) await d.locator("summary").first().click(); return d; };

test("set up a counter, open a house account, and sell to it with no signal", async ({ page, context }) => {
  const tag = newTag(), owner = await userId(await signUpMember(page, "ctowner")), name = `Sample Feed ${tag}`;
  await page.goto("/counter", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Open a shop first" })).toBeVisible();
  await shot(page, "counter-no-shop");
  const [shop] = await sql<{ id: string }>("insert into horsegpt.shops (owner_id, name) values ($1, $2) returning id", [owner, name]);
  const [product] = await sql<{ id: string }>("insert into horsegpt.shop_products (shop_id, title, status) values ($1, $2, 'live') returning id", [shop!.id, `Sweet feed ${tag}`]);
  const [size] = await sql<{ id: string }>("insert into horsegpt.shop_variants (product_id, price_cents, stock) values ($1, 2000, 50) returning id", [product!.id]);

  await page.goto("/counter", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Set it up" }).click();
  await page.getByLabel("Sales tax, in percent").fill("7.25");
  await page.getByLabel("Words at the bottom of a receipt").fill("Thank you. Sample note.");
  await shot(page, "setup-first");
  await page.getByRole("button", { name: "Open my counter" }).click();
  await expect.poll(async () => Number((await sql<{ tax_percent: string }>("select tax_percent from horsegpt.store_setup where shop_id = $1", [shop!.id]))[0]?.tax_percent ?? 0)).toBe(7.25);
  await page.reload({ waitUntil: "networkidle" });
  const area = await open(page, "Add an area");
  await area.getByLabel("Area", { exact: true }).fill("In town");
  await area.getByLabel("Delivery fee in dollars").fill("10");
  await area.getByLabel("Smallest order in dollars").fill("30");
  await area.getByRole("button", { name: "Save area" }).click();
  await expect.poll(async () => (await sql("select name, fee_cents, min_cents from horsegpt.store_zones where shop_id = $1", [shop!.id]))[0]).toEqual({ name: "In town", fee_cents: 1000, min_cents: 3000 });
  await expect(page.getByRole("list", { name: "Delivery areas" })).toContainText("$10");
  await shot(page, "setup");

  await page.goto("/counter/accounts", { waitUntil: "networkidle" });
  const form = await open(page, "Open a new account");
  await form.getByLabel("Name on the account").fill("Sample Ranch");
  await form.getByLabel("The most they can owe, in dollars").fill("100");
  await form.getByRole("button", { name: "Open the account" }).click();
  await expect(page.getByRole("list", { name: "House accounts" })).toContainText("Sample Ranch");
  const [account] = await sql<{ id: string }>("select id from horsegpt.store_accounts where shop_id = $1", [shop!.id]);
  await shot(page, "accounts");

  // ST-033: no signal at all from here on.
  await page.goto("/pos", { waitUntil: "networkidle" });
  await context.setOffline(true);
  const feed = page.getByRole("button", { name: new RegExp(`^Sweet feed ${tag}`) }).first();
  await feed.click();
  await feed.click();
  await page.getByLabel("Who is buying").selectOption({ label: "Sample Ranch" });
  await expect(page.getByText("$42.90").first()).toBeVisible();
  await expect(page.getByLabel("Put it on their account")).toBeChecked();
  await shot(page, "register");
  await page.getByRole("button", { name: "Finish sale" }).click();
  await expect(page.getByText("Sale kept.")).toBeVisible();
  await page.getByRole("button", { name: "Show the receipt" }).click();
  const receipt = page.getByRole("article", { name: "Receipt" });
  await expect(receipt).toContainText("On the house account of Sample Ranch");
  await expect(receipt).toContainText("$2.90");
  await expect(receipt).toContainText("Sample note.");
  // On paper only the receipt is left.
  await page.emulateMedia({ media: "print" });
  await expect(receipt).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish sale" })).toBeHidden();
  await page.emulateMedia({ media: null });
  await shot(page, "receipt");
  expect(await owed(account!.id)).toBe(0);
  await context.setOffline(false);
  await expect.poll(() => owed(account!.id), { timeout: 45_000 }).toBe(4290);
  expect(await stockOf(size!.id)).toBe(48);

  // Past the limit: the till warns, keeps the sale and marks the charge.
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: new RegExp(`^Sweet feed ${tag}`) }).first().click({ clickCount: 3 });
  await page.getByLabel("Who is buying").selectOption({ label: "Sample Ranch" });
  await expect(page.getByText("This goes past their limit of")).toBeVisible();
  await page.getByRole("button", { name: "Finish sale" }).click();
  await expect.poll(async () => (await sql("select over_limit from horsegpt.store_entries where account_id = $1 order by created_at desc limit 1", [account!.id]))[0]).toEqual({ over_limit: true });

  await page.goto(`/counter/accounts/${account!.id}`, { waitUntil: "networkidle" });
  const pay = await open(page, "Write down a payment");
  await pay.getByLabel("How much, in dollars").fill("50");
  await pay.getByLabel("Check number or note").fill("Check 101");
  await pay.getByRole("button", { name: "Save payment" }).click();
  await expect.poll(() => owed(account!.id)).toBe(4290 + 6435 - 5000);
  await expect(page.getByRole("list", { name: "On this account" })).toContainText("Check 101");
  await shot(page, "account");
  await page.goto("/counter", { waitUntil: "networkidle" });
  await expect(page.getByText("Put on accounts")).toBeVisible();
  await shot(page, "counter");
});

test("feed running low becomes an order to my store, then an invoice in Money", async ({ page, browser }) => {
  const tag = newTag(), owner = await userId(await signUpMember(page, "ctstore")), s = await seedStore(owner, tag);
  const buyer = await other(browser, "ctbuyer"), b = buyer.page;
  await b.goto("/my-store", { waitUntil: "networkidle" });
  await b.getByLabel("Find a store by name").fill(tag);
  await b.getByRole("button", { name: "Find", exact: true }).click();
  await expect(b.getByRole("link", { name: s.name })).toBeVisible();
  await shot(b, "my-store-pick");
  await b.getByRole("button", { name: "Make this my store" }).click();
  await expect.poll(async () => (await sql("select shown from horsegpt.store_members where user_id = $1 and shop_id = $2", [buyer.id, s.shop]))[0]).toEqual({ shown: true });
  const account = await openAccount(s, "Sample Ranch", buyer.id);

  await sql("insert into horsegpt.inventory_items (created_by, name, kind, unit, on_hand, use_per_day, reorder_days) values ($1, 'Barn sweet feed', 'grain', 'bag', 2, 1, 7)", [buyer.id]);
  await b.goto("/barn/stock", { waitUntil: "networkidle" });
  await expect(b.getByText("Running low and not matched to a product yet:")).toBeVisible();
  const match = await open(b, "Match my stock to what the store sells");
  await match.getByLabel("Barn sweet feed").selectOption({ label: `Sweet feed ${tag}` });
  await match.getByLabel("How many").fill("3");
  await match.getByRole("button", { name: "Save" }).click();
  await expect(b.getByRole("heading", { name: "Running low. Order more?" })).toBeVisible();
  await expect(b.getByRole("button", { name: "Send this order, $64.35" })).toBeVisible();
  expect(await sql("select id from horsegpt.shop_orders where shop_id = $1", [s.shop]), "nothing goes until they tap").toHaveLength(0);
  await shot(b, "barn-low");
  await b.getByRole("button", { name: "Send this order, $64.35" }).click();
  await expect.poll(async () => (await sql("select total_cents, tax_cents, account_id, buyer_id from horsegpt.shop_orders where shop_id = $1", [s.shop]))[0]).toEqual({ total_cents: 6435, tax_cents: 435, account_id: account, buyer_id: buyer.id });

  await page.goto("/counter/orders", { waitUntil: "networkidle" });
  await expect(page.getByRole("list", { name: "Orders to do" })).toContainText(`Sweet feed ${tag}`);
  await shot(page, "orders");
  await page.getByRole("button", { name: "They have it. Finish" }).click();
  await expect.poll(async () => (await sql("select status from horsegpt.shop_orders where shop_id = $1", [s.shop]))[0]).toEqual({ status: "done" });

  await page.goto("/counter/accounts", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Send all statements" }).click();
  await expect.poll(async () => (await sql("select i.status, horsegpt.invoice_balance(i.id)::int owed from horsegpt.client_invoices i join horsegpt.store_entries e on e.invoice_id = i.id where e.account_id = $1", [account]))[0]).toMatchObject({ status: "sent", owed: 6435 });
  // The same bill is an invoice in the store's own Money app.
  const [invoice] = await sql<{ id: string }>("select invoice_id id from horsegpt.store_entries where account_id = $1", [account]);
  await page.goto(`/money/invoices/${invoice!.id}`, { waitUntil: "networkidle" });
  await expect(page.getByText("$64.35").first()).toBeVisible();

  await b.goto("/my-store", { waitUntil: "networkidle" });
  await expect(b.getByText("You owe")).toBeVisible();
  await shot(b, "my-store");
  await b.getByRole("link", { name: /^Statement/ }).click();
  const paper = b.getByRole("article", { name: "Statement" });
  await expect(paper).toContainText("$64.35");
  await expect(paper).toContainText("Sample Ranch");
  await shot(b, "statement");

  // A stranger sees none of it.
  const stranger = await other(browser, "ctstranger");
  await stranger.page.goto(`/counter/accounts/${account}`, { waitUntil: "networkidle" });
  await expect(stranger.page.getByText("Sample Ranch")).toHaveCount(0);
  await stranger.page.goto(`/shop/${s.shop}`, { waitUntil: "networkidle" });
  await expect(stranger.page.getByRole("heading", { name: "People who shop here" })).toBeVisible();
  await expect(stranger.page.getByRole("list", { name: "People who shop here" }).getByRole("listitem")).toHaveCount(1);
  await shot(stranger.page, "store-page");
  await stranger.ctx.close();
  await buyer.ctx.close();
});

test("a basket delivered to an area, the delivery day with a photo, and a special order", async ({ page, browser }) => {
  const tag = newTag(), owner = await userId(await signUpMember(page, "ctdrive")), s = await seedStore(owner, tag);
  await sql("insert into horsegpt.store_zones (shop_id, name, fee_cents, min_cents, days) values ($1, 'In town', 1000, 3000, '{}')", [s.shop]);
  const buyer = await other(browser, "ctdriven"), b = buyer.page;
  await pick(s, buyer.id);
  await openAccount(s, "Sample Ranch", buyer.id);
  await b.goto(`/shop/${s.shop}`, { waitUntil: "networkidle" });
  await b.getByRole("link", { name: `Sweet feed ${tag}` }).first().click();
  await b.getByLabel("How many").fill("2");
  await b.getByRole("button", { name: "Add to basket" }).click();
  await expect(b.getByText("Added to your basket.")).toBeVisible();
  await b.goto(`/shop/basket?shop=${s.shop}`, { waitUntil: "networkidle" });
  await b.getByRole("radio", { name: /The store brings it/ }).check();
  await b.getByLabel("Address to bring it to").fill("12 Sample Road, Sample Town, TX 70000");
  await b.getByLabel("Put it on my house account").check();
  await expect(b.getByText("$52.90")).toBeVisible();
  await shot(b, "basket");
  await b.getByRole("button", { name: "Place the order" }).click();
  await expect(b.getByText("Order placed.")).toBeVisible();
  const [order] = await sql<{ id: string }>("select id from horsegpt.shop_orders where shop_id = $1", [s.shop]);

  await page.goto("/counter/delivery", { waitUntil: "networkidle" });
  await expect(page.getByRole("list", { name: "Waiting for a day" })).toContainText("12 Sample Road");
  await shot(page, "delivery-waiting");
  await page.getByRole("button", { name: "Put it on this day" }).click();
  await expect(page.getByRole("list", { name: "Stops" })).toContainText("12 Sample Road");
  // The spot a driver marked shows on the day's map.
  await sql("update horsegpt.store_stops set lat = 32.22, lng = -98.2 where order_id = $1", [order!.id]);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "It's all on the truck" }).click();
  await expect(page.getByRole("list", { name: "Stops" })).toContainText("On the truck");
  await shot(page, "delivery-day");
  const done = await open(page, "I delivered it");
  await done.getByLabel("Photo of where you left it").setInputFiles({ name: "proof.png", mimeType: "image/png", buffer: PNG });
  await expect(done.getByText("Photo ready.")).toBeVisible();
  await done.getByRole("button", { name: "Delivered" }).click();
  await expect.poll(async () => (await sql("select o.status, s.done_at is not null done, s.proof_path is not null proof from horsegpt.shop_orders o join horsegpt.store_stops s on s.order_id = o.id where o.id = $1", [order!.id]))[0]).toEqual({ status: "done", done: true, proof: true });
  await expect(page.getByRole("img", { name: /Where order/ })).toBeVisible();

  await page.goto("/counter/orders", { waitUntil: "networkidle" });
  const add = await open(page, "Add a special order");
  await add.getByLabel("What to order in").fill("Sample saddle pad");
  await add.getByLabel("House account").selectOption({ label: "Sample Ranch" });
  await add.getByLabel("Price for one, in dollars").fill("100");
  await add.getByLabel("Deposit paid, in dollars").fill("40");
  await add.getByRole("button", { name: "Save special order" }).click();
  await expect(page.getByRole("list", { name: "Special orders" })).toContainText("Sample saddle pad");
  await page.getByRole("button", { name: "It's here" }).click();
  await expect(page.getByText("Here, waiting for pickup")).toBeVisible();
  await shot(page, "special");
  await b.goto("/my-store", { waitUntil: "networkidle" });
  await expect(b.getByRole("list", { name: "Ordered in for me" })).toContainText("Sample saddle pad");
  const up = await open(page, "They picked it up");
  await up.getByRole("button", { name: "Picked up" }).click();
  await expect.poll(async () => (await sql("select status from horsegpt.store_specials where shop_id = $1", [s.shop]))[0]).toEqual({ status: "done" });
  await buyer.ctx.close();
});

test("stock by place, a repeat order, and switched off keeps everything saved", async ({ page, browser }) => {
  const tag = newTag(), owner = await userId(await signUpMember(page, "ctstock")), s = await seedStore(owner, tag);
  await page.goto("/counter/stock", { waitUntil: "networkidle" });
  const place = await open(page, "Add a place");
  await place.getByLabel("Name of the place").fill("Hay barn");
  await place.getByRole("button", { name: "Save place" }).click();
  await expect(page.getByRole("list", { name: "Places" })).toContainText("Hay barn");
  await page.getByLabel("Find a product").fill("Grass hay");
  await page.getByRole("button", { name: "Find", exact: true }).click();
  const change = await open(page, "Change the stock");
  await change.getByLabel("What happened").selectOption({ label: "I moved it" });
  await change.getByLabel("How many").fill("30");
  await change.getByRole("button", { name: /^Save the stock of/ }).click();
  await expect.poll(async () => (await sql("select qty from horsegpt.store_place_stock where variant_id = $1", [s.hay]))[0]).toEqual({ qty: 30 });
  expect(await stockOf(s.hay)).toBe(40);
  await expect(page.getByText("Hay barn: 30")).toBeVisible();
  await shot(page, "stock");

  const buyer = await other(browser, "ctrepeat"), b = buyer.page;
  await pick(s, buyer.id);
  await b.goto("/my-store", { waitUntil: "networkidle" });
  const form = await open(b, "Add a repeat order");
  await form.getByLabel("Name it").fill("Monthly grain");
  await form.getByLabel("Product").selectOption({ index: 1 });
  await form.getByLabel("How often").selectOption({ label: "Every 2 weeks" });
  await shot(b, "repeat-form");
  await form.getByRole("button", { name: "Save repeat order" }).click();
  const list = b.getByRole("list", { name: "Repeat orders" });
  await expect(list).toContainText("Every 2 weeks");
  await list.getByRole("button", { name: /^Send it now, / }).click();
  await expect.poll(async () => (await sql("select r.last_order_id is not null sent, o.buyer_id from horsegpt.store_repeats r left join horsegpt.shop_orders o on o.id = r.last_order_id where r.user_id = $1", [buyer.id]))[0]).toEqual({ sent: true, buyer_id: buyer.id });

  // Every screen on a narrow phone.
  const wide = page.viewportSize()!;
  await page.setViewportSize({ width: NARROW, height: wide.height });
  for (const to of ["/counter", "/pos", "/counter/orders", "/counter/accounts", "/counter/stock", "/counter/delivery", "/counter/setup"]) { await page.goto(to, { waitUntil: "networkidle" }); await checkFits(page, `${to} at ${NARROW}`); }
  await b.setViewportSize({ width: NARROW, height: wide.height });
  await b.goto("/my-store", { waitUntil: "networkidle" });
  await checkFits(b, `/my-store at ${NARROW}`);
  await page.setViewportSize(wide);

  const saved = () => sql("select (select count(*)::int from horsegpt.store_places where shop_id = $1) places, (select count(*)::int from horsegpt.store_repeats where shop_id = $1) repeats", [s.shop]);
  const before = await saved();
  await sql("update horsegpt.feature_flags set enabled = false where key = 'app_countertop'");
  try {
    for (const [p, to] of [[page, "/counter"], [page, "/counter/stock"], [b, "/my-store"]] as const) {
      await expect(async () => { await p.goto(to, { waitUntil: "networkidle" }); await expect(p.getByRole("heading", { name: "CounterTop is off right now" })).toBeVisible({ timeout: 2_000 }); }).toPass({ timeout: 60_000 });
    }
    await shot(page, "switched-off");
    expect(await saved()).toEqual(before);
  } finally { await sql("update horsegpt.feature_flags set enabled = true where key = 'app_countertop'"); }
  await expect(async () => { await page.goto("/counter/stock", { waitUntil: "networkidle" }); await expect(page.getByText("Hay barn: 30")).toBeVisible({ timeout: 2_000 }); }).toPass({ timeout: 60_000 });
  await buyer.ctx.close();
});
