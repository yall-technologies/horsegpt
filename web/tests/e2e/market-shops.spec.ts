import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// A shop from opening it to a paid-for sale: set it up and add a product, a buyer finds it and orders, the shop sends
// it, and the booth sells with and without signal. Every step is checked in the database.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0]!.id;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

async function other(browser: Browser, tag: string, more: BrowserContextOptions = {}) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), ...more, baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const email = await signUpMember(page, tag);
  return { ctx, page, id: await userId(email) };
}

async function shot(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

/** A shop with one counted product, put straight in the database. */
async function seedShop(owner: string, tag: string) {
  const [shop] = await sql<{ id: string }>("insert into horsegpt.shops (owner_id, name, how_to_pay) values ($1, $2, 'Cash at pickup.') returning id", [owner, `Sample Tack ${tag}`]);
  const [product] = await sql<{ id: string }>("insert into horsegpt.shop_products (shop_id, title, status) values ($1, $2, 'live') returning id", [shop!.id, `Lead rope ${tag}`]);
  const [variant] = await sql<{ id: string }>("insert into horsegpt.shop_variants (product_id, price_cents, stock) values ($1, 1250, 10) returning id", [product!.id]);
  return { shop: shop!.id, product: product!.id, variant: variant!.id };
}
const stockOf = async (variant: string) => (await sql<{ stock: number }>("select stock from horsegpt.shop_variants where id = $1", [variant]))[0]!.stock;

test("open a shop, sell to a buyer, send the order and set a reminder", async ({ page, browser }) => {
  const tag = Date.now().toString(36);
  const owner = await userId(await signUpMember(page, "shopowner"));

  await page.goto("/shop/manage", { waitUntil: "networkidle" });
  await page.getByLabel("Shop name").fill(`Sample Tack ${tag}`);
  await page.getByLabel("I ship it").check();
  await page.getByLabel("Shipping price, in dollars").fill("8.50");
  await page.getByLabel("How people pay you").fill("Cash or check.");
  await shot(page, "shop-open");
  await page.getByRole("button", { name: "Open my shop" }).click();
  await expect(page.getByRole("heading", { name: "Orders to do" })).toBeVisible();
  const [shop] = await sql<{ id: string; ship_cents: number; ships: boolean }>("select id, ship_cents, ships from horsegpt.shops where owner_id = $1", [owner]);
  expect(shop).toMatchObject({ ship_cents: 850, ships: true });

  await page.getByRole("link", { name: "Add a product" }).click();
  await page.getByLabel("Name of the product").fill(`Halter ${tag}`);
  await page.getByLabel("Category").fill("Tack");
  await page.getByLabel("Add photos").setInputFiles({ name: "halter.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel("What differs between them").fill("Size");
  await page.getByLabel("Size or kind").fill("Horse");
  await page.getByLabel("Price in dollars").fill("25");
  await page.getByLabel("How many you have").fill("5");
  await shot(page, "shop-product-form");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByText("Product saved.")).toBeVisible({ timeout: 20_000 });
  const [variant] = await sql<{ id: string; product_id: string; price_cents: number; stock: number }>(
    "select v.id, v.product_id, v.price_cents, v.stock from horsegpt.shop_variants v join horsegpt.shop_products p on p.id = v.product_id where p.shop_id = $1", [shop!.id]);
  expect(variant).toMatchObject({ price_cents: 2500, stock: 5 });

  await page.getByLabel("New code").fill("SPRING10");
  await page.getByLabel("How much off").fill("10");
  await page.getByRole("button", { name: "Save code" }).click();
  await expect.poll(async () => (await sql("select percent_off from horsegpt.shop_codes where shop_id = $1 and code = 'SPRING10'", [shop!.id]))[0]).toEqual({ percent_off: 10 });
  await shot(page, "shop-manage");

  const buyer = await other(browser, "shopbuyer");
  const b = buyer.page;
  await b.goto("/shop", { waitUntil: "networkidle" });
  const find = b.getByRole("search", { name: "Find in shops" });
  await find.getByLabel("Search").fill(tag);
  await find.getByRole("button", { name: "Search" }).click();
  await expect(b.getByRole("link", { name: `Halter ${tag}` })).toBeVisible();
  // The buyer sees the shop's photo, not an empty box.
  await expect(b.getByRole("img", { name: `Halter ${tag}` })).toBeVisible();
  await shot(b, "shop-find");
  await b.getByRole("link", { name: `Halter ${tag}` }).click();
  await expect(b.getByText("Only a few left:")).toHaveCount(0);
  await b.getByLabel("How many").fill("2");
  await b.getByRole("button", { name: "Add to basket" }).click();
  await expect(b.getByText("Added to your basket.")).toBeVisible();
  await shot(b, "shop-product");
  await b.getByRole("link", { name: /^Basket/ }).click();
  await expect(b.getByText("$50").first()).toBeVisible();
  await b.getByLabel("Discount code").fill("spring10");
  await b.getByRole("button", { name: "Use code" }).click();
  await expect(b.getByText("Code takes off")).toBeVisible();
  await b.getByLabel("Have it shipped").check();
  await b.getByLabel("Address to send it to").fill("12 Sample Road, Sample Town, TX 70000");
  await expect(b.getByText("$53.50")).toBeVisible();
  await shot(b, "shop-basket");
  await b.getByRole("button", { name: "Place the order" }).click();
  await expect(b.getByText("Order placed.")).toBeVisible();
  const [order] = await sql<{ id: string; status: string; total_cents: number; off_cents: number; ship_cents: number; deal_id: string }>(
    "select id, status, total_cents, off_cents, ship_cents, deal_id from horsegpt.shop_orders where shop_id = $1", [shop!.id]);
  expect(order).toMatchObject({ status: "new", total_cents: 5350, off_cents: 500, ship_cents: 850 });
  expect(order!.deal_id).toBeTruthy();
  expect(await stockOf(variant!.id)).toBe(3);

  await page.goto("/shop/manage", { waitUntil: "networkidle" });
  await page.getByLabel("Carrier").fill("Sample Post");
  await page.getByLabel("Tracking number").fill("TRACK-1");
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await expect.poll(async () => (await sql("select status, tracking from horsegpt.shop_orders where id = $1", [order!.id]))[0]).toEqual({ status: "sent", tracking: "TRACK-1" });
  await page.getByLabel("How many of Horse").fill("12");
  await page.getByRole("button", { name: "Set stock of Horse" }).click();
  await expect.poll(() => stockOf(variant!.id)).toBe(12);

  await b.goto("/shop/orders", { waitUntil: "networkidle" });
  await expect(b.getByText("On its way")).toBeVisible();
  await expect(b.getByText("Sample Post TRACK-1")).toBeVisible();
  await expect(b.getByRole("link", { name: "Payment, finishing and problems" })).toHaveAttribute("href", `/market/deals/${order!.deal_id}`);
  await shot(b, "shop-orders");

  await b.goto(`/shop/product/${variant!.product_id}`, { waitUntil: "networkidle" });
  await b.getByLabel("Remind me to buy again").selectOption("30");
  await b.getByRole("button", { name: "Save reminder" }).click();
  await expect.poll(async () => (await sql("select every_days from horsegpt.shop_reorders where user_id = $1", [buyer.id]))[0]).toEqual({ every_days: 30 });
  await b.goto(`/shop/${shop!.id}`);
  await expect(b.getByRole("heading", { name: "How it works" })).toBeVisible();
  await shot(b, "shop-page");
  await buyer.ctx.close();
});

test("the booth sells with and without signal, once each, and undoes the last sale", async ({ page, context, browser }) => {
  const tag = Date.now().toString(36);
  const owner = await userId(await signUpMember(page, "booth"));
  const seeded = await seedShop(owner, tag);
  const sales = async () => sql<{ status: string; total_cents: number }>("select status, total_cents from horsegpt.shop_orders where shop_id = $1 and kind = 'booth' order by number", [seeded.shop]);

  // A ticket left on the phone by the old booth must not get in the way.
  await page.goto("/shop/manage");
  await page.evaluate(() => new Promise<void>((done, fail) => {
    const open = indexedDB.open("horsegpt-countertop", 1);
    open.onupgradeneeded = () => { open.result.createObjectStore("tickets", { keyPath: "offlineKey" }); };
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("tickets", "readwrite");
      tx.objectStore("tickets").put({ offlineKey: "old-ticket", quoteCents: 500, status: "quoted" });
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }));

  await page.goto("/pos", { waitUntil: "networkidle" });
  const rope = page.getByRole("button", { name: new RegExp(`Lead rope ${tag}`) }).first();
  await rope.click();
  await rope.click();
  await page.getByLabel("Cash given, in dollars").fill("40");
  await expect(page.getByText("$15", { exact: true })).toBeVisible();
  await shot(page, "booth-sale");
  await page.getByRole("button", { name: "Finish sale" }).click();
  await expect.poll(sales).toEqual([{ status: "done", total_cents: 2500 }]);
  expect(await stockOf(seeded.variant)).toBe(8);

  await context.setOffline(true);
  await rope.click();
  await page.getByRole("button", { name: "Finish sale" }).click();
  await expect(page.getByText("sale waiting to send")).toBeVisible();
  await shot(page, "booth-waiting");
  expect(await sales()).toHaveLength(1);
  await context.setOffline(false);
  await expect.poll(sales, { timeout: 45_000 }).toHaveLength(2);
  await expect(page.getByText("sale waiting to send")).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  expect(await sales()).toHaveLength(2);
  expect(await stockOf(seeded.variant)).toBe(7);

  await page.getByRole("button", { name: "Undo last sale" }).click();
  await page.getByRole("button", { name: "Yes, undo it" }).click();
  await expect.poll(async () => (await sales()).map((s) => s.status)).toEqual(["done", "cancelled"]);
  expect(await stockOf(seeded.variant)).toBe(8);

  // Sold with no signal, then the price goes up and the product comes down: the sale is still kept, at what was paid.
  await context.setOffline(true);
  await rope.click();
  await page.getByRole("button", { name: "Finish sale" }).click();
  await expect(page.getByText("sale waiting to send")).toBeVisible();
  await sql("update horsegpt.shop_variants set price_cents = 4000 where id = $1", [seeded.variant]);
  await sql("update horsegpt.shop_products set status = 'gone' where id = $1", [seeded.product]);
  await context.setOffline(false);
  await expect.poll(sales, { timeout: 45_000 }).toHaveLength(3);
  expect((await sales())[2]).toEqual({ status: "done", total_cents: 1250 });

  // A sale the shop refuses stays on the phone, says why, and can be tried again.
  await sql("update horsegpt.shop_products set status = 'live' where id = $1", [seeded.product]);
  await page.reload({ waitUntil: "networkidle" });
  await context.setOffline(true);
  await rope.click();
  await page.getByRole("button", { name: "Finish sale" }).click();
  await expect(page.getByText("sale waiting to send")).toBeVisible();
  const stranger = await other(browser, "boothother");
  await sql("update horsegpt.shops set owner_id = $2 where id = $1", [seeded.shop, stranger.id]);
  await context.setOffline(false);
  await expect(page.getByText("Not sent:")).toBeVisible({ timeout: 45_000 });
  await shot(page, "booth-refused");
  await sql("update horsegpt.shops set owner_id = $2 where id = $1", [seeded.shop, owner]);
  await page.getByRole("button", { name: "Try this sale again" }).click();
  await expect.poll(sales).toHaveLength(4);
  await expect(page.getByText("Not sent:")).toHaveCount(0);
  await stranger.ctx.close();
});

test("a code works through its last day, and dates follow the reader's own clock", async ({ browser }) => {
  const zone = "America/Los_Angeles";
  const tag = Date.now().toString(36);
  const { page, id, ctx } = await other(browser, "shopzone", { timezoneId: zone });
  const s = await seedShop(id, tag);
  // 9:30 PM on March 1 for this member, already March 2 on the server and in Chicago just before midnight.
  await sql("insert into horsegpt.shop_orders (shop_id, number, kind, pay_how, items_cents, total_cents, paid, status, placed_at, sold_at) values ($1, 1, 'online', 'direct', 1250, 1250, false, 'new', now(), '2026-03-02T05:30:00Z')", [s.shop]);

  // My own product shows its price and stock, and the picked tab is in sight on a phone too.
  await page.goto(`/shop/product/${s.product}`, { waitUntil: "networkidle" });
  await expect(page.getByLabel("Prices and stock")).toContainText("$12.50");
  await expect(page.getByLabel("Prices and stock")).toContainText("Left: 10");
  await expect(page.getByRole("navigation", { name: "Marketplace" }).getByRole("link", { name: "Shops" })).toBeInViewport({ ratio: 0.9 });

  await page.goto("/shop/manage", { waitUntil: "networkidle" });
  await expect(page.getByText("Mar 1, 2026")).toBeVisible();
  const [soon] = await sql<{ day: string; words: string }>("select to_char(d, 'YYYY-MM-DD') as day, to_char(d, 'Mon FMDD, YYYY') as words from (select (now() at time zone $1)::date + 3 as d) x", [zone]);
  await page.getByLabel("New code").fill("LASTDAY");
  await page.getByLabel("How much off").fill("10");
  await page.getByLabel("Last day (not required)").fill(soon!.day);
  await page.getByRole("button", { name: "Save code" }).click();
  await expect(page.getByLabel("Your codes")).toContainText(`Ends ${soon!.words}`);
  // Still the same day when the page comes fresh from the server, which runs on another clock.
  const html = await (await page.request.get("/shop/manage")).text();
  expect(html).toContain(soon!.words);
  const [row] = await sql<{ at: string }>("select to_char(ends_at at time zone $2, 'YYYY-MM-DD HH24:MI') as at from horsegpt.shop_codes where shop_id = $1 and code = 'LASTDAY'", [s.shop, zone]);
  expect(row!.at).toBe(`${soon!.day} 23:59`);
  await ctx.close();
});
