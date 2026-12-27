import { test, expect } from "@playwright/test";
import { createHmac, randomUUID } from "node:crypto";
import http from "node:http";
import { pageAlert, signUpMember, sql } from "./helpers";
import { flag, linkParent, makeTeen, other, sellsTickets, staffPage, unlinkParent, userId } from "./pay-seller-helpers";

// A seller leaves for Stripe's sign-up, comes back, and sees where they stand; Stripe's signed notices change it later.
// Stripe here is made up: this file answers in its place at MADE_UP_STRIPE. Start the app with STRIPE_API_BASE set to the
// same address, STRIPE_MODE=test, STRIPE_SECRET_KEY=sk_test_x and STRIPE_CONNECT_WEBHOOK_SECRET=whsec_mock.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

const AT = process.env.MADE_UP_STRIPE ?? "http://127.0.0.1:4020";
const APP = process.env.BASE_URL ?? "http://localhost:3000";
const SECRET = process.env.STRIPE_CONNECT_WEBHOOK_SECRET ?? "whsec_mock";
type Account = { id: string; metadata: Record<string, string>; country: string | null; [more: string]: unknown };
const accounts = new Map<string, Account>(), byKey = new Map<string, string>(), events = new Map<string, object>();
const links: URLSearchParams[] = [];
let down = false, checkouts = 0;
const YES = { charges_enabled: true, payouts_enabled: true, details_submitted: true, capabilities: { card_payments: "active", transfers: "active" }, requirements: { currently_due: [], disabled_reason: null } };

const server = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const sent = new URLSearchParams(Buffer.concat(chunks).toString()), path = new URL(req.url!, AT).pathname;
  const json = (code: number, body: object) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (path.startsWith("/sign-up/")) {
    const link = links[Number(path.split("/")[2])]!;
    res.writeHead(200, { "content-type": "text/html" });
    return void res.end(`<!doctype html><html lang="en"><title>Made-up Stripe</title><h1>Made-up Stripe sign-up</h1><p><a href="${link.get("return_url")}">Done</a></p><p><a href="${link.get("refresh_url")}">This link ran out</a></p>`);
  }
  if (down) return json(500, { error: { message: "down" } });
  if (path === "/v1/accounts" && req.method === "POST") {
    const key = String(req.headers["idempotency-key"]);
    if (!byKey.has(key)) {
      const id = `acct_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
      byKey.set(key, id);
      accounts.set(id, { id, country: sent.get("country"), metadata: { app: sent.get("metadata[app]")!, pay_account: sent.get("metadata[pay_account]")!, opened_by: sent.get("metadata[opened_by]")! }, charges_enabled: false, details_submitted: false });
    }
    return json(200, accounts.get(byKey.get(key)!)!);
  }
  if (path === "/v1/checkout/sessions") { checkouts += 1; return json(200, { id: `cs_test_${checkouts}`, url: `${AT}/checkout` }); }
  if (path === "/v1/account_links") { links.push(sent); return json(200, { url: `${AT}/sign-up/${links.length - 1}` }); }
  const account = accounts.get(path.replace("/v1/accounts/", ""));
  if (account) return json(200, account);
  const event = events.get(`${req.headers["stripe-account"]} ${path}`);
  return event ? json(200, event) : json(404, { error: { message: "nothing here" } });
});
test.beforeAll(() => new Promise<void>((ok) => { server.listen(Number(new URL(AT).port), "127.0.0.1", ok); }));
test.afterAll(() => new Promise<void>((ok) => { server.closeAllConnections(); server.close(() => ok()); }));
test.beforeEach(async () => { down = false; await flag("seller_signup", true); });
test.afterEach(() => flag("seller_signup", false));

/** Stripe's signed notice that this account changed. */
async function notice(account: string, secret = SECRET) {
  const event = { id: `evt_${randomUUID().replace(/-/g, "").slice(0, 20)}`, type: "account.updated", livemode: false, account, data: { object: { id: account } } };
  events.set(`${account} /v1/events/${event.id}`, event);
  const raw = JSON.stringify(event), ts = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${ts}.${raw}`).digest("hex");
  return (await fetch(`${APP}/api/webhooks/stripe`, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": `t=${ts},v1=${v1}` }, body: raw })).status;
}
const saved = async (owner: string) => (await sql<{ stripe_account_id: string; stripe_state: string; opened_by: string | null }>("select stripe_account_id, stripe_state, opened_by from horsegpt.pay_accounts where owner_id = $1 and kind = 'seller'", [owner]))[0];
const old = (owner: string) => sql("update horsegpt.pay_accounts set stripe_asked_at = stripe_asked_at - interval '1 hour' where owner_id = $1", [owner]);
const picture = (name: string) => ({ path: test.info().outputPath(`${name}.png`), fullPage: true });

test("sign up, leave half way, come back, be cleared, and be closed", async ({ page }) => {
  const me = await userId(await signUpMember(page, "stripeseller"));
  await page.goto("/pay/seller", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Set up with Stripe" }).click();
  await expect(page.getByRole("heading", { name: "Made-up Stripe sign-up" })).toBeVisible();
  const { stripe_account_id: id } = (await saved(me))!;
  expect(accounts.get(id)).toMatchObject({ country: "US" });

  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByText("You’re back from Stripe. This is where things stand now.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Finish signing up" })).toBeVisible();
  await page.screenshot(picture("stripe-back-not-finished"));

  // The link ran out: Stripe sends them to us and we send them straight on with a fresh one, for the same account.
  await page.getByRole("button", { name: "Go on with Stripe" }).click();
  const before = links.length;
  await page.getByRole("link", { name: "This link ran out" }).click();
  await expect.poll(() => links.length).toBe(before + 1);
  await expect(page.getByRole("heading", { name: "Made-up Stripe sign-up" })).toBeVisible();
  expect((await saved(me))!.stripe_account_id).toBe(id);

  Object.assign(accounts.get(id)!, YES);
  await old(me);
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByRole("heading", { name: "You can be paid by card", exact: true })).toBeVisible();
  await page.screenshot(picture("stripe-back-cleared"));

  // Coming back proves nothing by itself, and neither does a notice with a wrong signature.
  Object.assign(accounts.get(id)!, { charges_enabled: false, requirements: { disabled_reason: "rejected.other" } });
  expect(await notice(id, "whsec_wrong")).toBe(400);
  expect((await saved(me))!.stripe_state).toBe("ready");
  expect(await notice(id)).toBe(200);
  await page.goto("/pay/seller", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "You can't be paid by card", exact: true })).toBeVisible();
  await expect(page.locator('form[action="/pay/seller/open"]')).toHaveCount(0);
  await page.goto("/pay/seller/open");
  await expect(pageAlert(page)).toHaveText("Stripe has closed this account, so the sign-up can't be opened.");
  await page.screenshot(picture("stripe-closed"));
});

test("Stripe not answering is said plainly, and nothing is lost", async ({ page }) => {
  const me = await userId(await signUpMember(page, "stripedown"));
  await page.goto("/pay/seller", { waitUntil: "networkidle" });
  down = true;
  await page.getByRole("button", { name: "Set up with Stripe" }).click();
  await expect(pageAlert(page)).toHaveText("Stripe's sign-up didn't open. Try again in a minute.");
  await page.screenshot(picture("stripe-down"));
  down = false;
  await page.getByRole("button", { name: "Set up with Stripe" }).click();
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByRole("heading", { name: "Finish signing up" })).toBeVisible();
  down = true;
  await old(me);
  await page.goto("/pay/seller", { waitUntil: "networkidle" });
  await expect(page.getByText(/^Stripe didn’t answer just now/)).toBeVisible();
  await page.screenshot(picture("stripe-old-answer"));
});

test("a linked parent does the sign-up for a teen; a stranger who posts the teen's id gets nowhere", async ({ page, browser }) => {
  const parent = await userId(await signUpMember(page, "stripeparent")), teen = await other(browser, "stripeteen"), stranger = await other(browser, "stripestranger");
  await makeTeen(teen.id);
  await linkParent(parent, teen.id);
  const press = (p: typeof page) => p.evaluate((child) => {
    const f = document.createElement("form");
    f.method = "post"; f.action = "/pay/seller/open";
    f.innerHTML = `<input name="child" value="${child}">`;
    document.body.append(f); f.submit();
  }, teen.id);
  await stranger.page.goto("/pay/seller", { waitUntil: "networkidle" });
  await press(stranger.page);
  await expect(stranger.page).toHaveURL(/problem=not_yours/);
  await teen.page.goto("/pay/seller", { waitUntil: "networkidle" });
  await press(teen.page);
  await expect(pageAlert(teen.page)).toHaveText("A parent or guardian does this step from their own account.");
  expect(await saved(teen.id)).toBeUndefined();

  await page.goto(`/pay/seller?child=${teen.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Set up with Stripe" }).click();
  await expect(page.getByRole("heading", { name: "Made-up Stripe sign-up" })).toBeVisible();
  const row = (await saved(teen.id))!;
  expect(row.opened_by).toBe(parent);
  Object.assign(accounts.get(row.stripe_account_id)!, YES);
  await old(teen.id);
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page).toHaveURL(new RegExp(`child=${teen.id}`));
  await expect(page.getByRole("heading", { name: "You can be paid by card", exact: true })).toBeVisible();
  await page.screenshot(picture("stripe-parent-cleared"));
  await teen.page.goto("/pay/seller", { waitUntil: "networkidle" });
  await expect(teen.page.getByRole("heading", { name: "You can be paid by card", exact: true })).toBeVisible();
  await teen.page.screenshot(picture("stripe-teen-cleared"));

  // The first parent is unlinked and another one takes over: a new account at Stripe, never a link to the first one's.
  const next = await other(browser, "stripeparent2");
  await linkParent(next.id, teen.id);
  await unlinkParent(parent, teen.id);
  await next.page.goto(`/pay/seller?child=${teen.id}`, { waitUntil: "networkidle" });
  await expect(next.page.getByRole("heading", { name: "Card payments need setting up again" })).toBeVisible();
  const linksBefore = links.length;
  await next.page.getByRole("button", { name: "Set up with Stripe" }).click();
  await expect(next.page.getByRole("heading", { name: "Made-up Stripe sign-up" })).toBeVisible();
  const now = (await saved(teen.id))!;
  expect(now.stripe_account_id).not.toBe(row.stripe_account_id);
  expect(links.slice(linksBefore).map((l) => l.get("account"))).toEqual([now.stripe_account_id]);
  await next.page.getByRole("link", { name: "Done" }).click();
  await expect(next.page.getByRole("heading", { name: "Finish signing up" })).toBeVisible();
  await next.page.screenshot(picture("stripe-second-parent"));
  await next.ctx.close();
  await teen.ctx.close(); await stranger.ctx.close();
});

test("tickets, Learn and gifts: a page left open can't start a card sale once the seller isn't cleared", async ({ page, browser }) => {
  const seller = await userId(await signUpMember(page, "ticketseller")), buyer = await other(browser, "ticketbuyer"), b = buyer.page;
  const at = await sellsTickets(seller);
  const pay = b.getByRole("button", { name: /^Pay by card/ }), buy = b.getByRole("button", { name: "Buy for $15.00" });
  await flag("seller_signup", false);
  await b.goto(at.event, { waitUntil: "networkidle" });
  await expect(pay).toBeVisible();
  await flag("seller_signup", true);
  await pay.click();
  await expect(b.getByText("The producer can't take cards right now. Buy at the gate, or ask them.")).toBeVisible();
  await b.reload({ waitUntil: "networkidle" });
  await expect(pay).toHaveCount(0);
  await expect(b.getByText("The producer can’t take cards right now. Buy at the gate, or ask them.")).toBeVisible();
  await b.screenshot(picture("ticket-not-cleared"));

  await flag("seller_signup", false);
  await b.goto(at.course, { waitUntil: "networkidle" });
  await expect(buy).toBeVisible();
  await flag("seller_signup", true);
  const before = checkouts;
  await buy.click();
  await expect(b).toHaveURL(/problem=nocards/);
  await expect(b.getByText("This creator can’t take cards right now, so this can’t be bought yet.")).toBeVisible();
  expect(checkouts).toBe(before);

  // Off again: the sale starts as it always did.
  await flag("seller_signup", false);
  await b.goto(at.course, { waitUntil: "networkidle" });
  await buy.click();
  await expect(b).toHaveURL(`${AT}/checkout`);
  expect(checkouts).toBe(before + 1);

  // Gifts to a fundraiser ask the same question.
  const give = b.getByRole("button", { name: "Give now" });
  await b.goto(at.fundraiser, { waitUntil: "networkidle" });
  await flag("seller_signup", true);
  await give.click();
  await expect(b.getByText("Card gifts are paused for this fundraiser. Nothing was charged.")).toBeVisible();
  expect(checkouts).toBe(before + 1);
  await b.reload({ waitUntil: "networkidle" });
  await expect(give).toHaveCount(0);
  await expect(b.getByText("Card gifts are paused for this fundraiser.", { exact: true })).toBeVisible();
  await b.screenshot(picture("gift-not-cleared"));
  await b.context().addCookies([{ name: "hg_lang", value: "es", url: APP }]);
  for (const [path, words] of [[at.fundraiser, "Las donaciones con tarjeta están en pausa para esta colecta."],
    [at.event, "El organizador no puede aceptar tarjetas ahora. Compra en la entrada o pregúntale."],
    [at.course, "Este creador no puede aceptar tarjetas ahora, así que esto todavía no se puede comprar."]] as const) {
    await b.goto(path, { waitUntil: "networkidle" });
    await expect(b.getByText(words)).toBeVisible();
    await b.screenshot(picture(`not-cleared-es-${path.split("/")[1]}`));
  }
  await b.context().clearCookies({ name: "hg_lang" });
  await flag("seller_signup", false);
  await b.goto(at.fundraiser, { waitUntil: "networkidle" });
  await give.click();
  await expect(b).toHaveURL(`${AT}/checkout`);
  expect(checkouts).toBe(before + 2);
  await buyer.ctx.close();
});

test("staff let a closed seller start over: a new account at Stripe, and the reason is kept", async ({ page, browser }) => {
  const seller = await userId(await signUpMember(page, "startover"));
  await page.goto("/pay/seller", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Set up with Stripe" }).click();
  await expect(page.getByRole("heading", { name: "Made-up Stripe sign-up" })).toBeVisible();
  const first = (await saved(seller))!.stripe_account_id;
  Object.assign(accounts.get(first)!, { charges_enabled: false, requirements: { disabled_reason: "rejected.other" } });
  expect(await notice(first)).toBe(200);

  const staff = await staffPage(browser, "startoverstaff", seller), s = staff.page;
  await s.goto(staff.at, { waitUntil: "networkidle" });
  await s.locator("#seller-reason").fill("Stripe wrote that they may sign up again");
  await s.getByRole("button", { name: "Let them start over" }).click();
  await s.getByRole("button", { name: "Tap again to start over" }).click();
  await expect.poll(async () => (await saved(seller))!.stripe_account_id).toBeNull();
  await s.reload({ waitUntil: "networkidle" });
  await expect(s.getByText("Stripe wrote that they may sign up again")).toBeVisible();
  await expect(s.getByRole("button", { name: "Let them start over" })).toHaveCount(0);
  await s.screenshot(picture("staff-started-over"));

  await page.goto("/pay/seller", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Set up with Stripe" }).click();
  await expect(page.getByRole("heading", { name: "Made-up Stripe sign-up" })).toBeVisible();
  const second = (await saved(seller))!.stripe_account_id;
  expect(second).not.toBe(first);
  expect(links.at(-1)!.get("account")).toBe(second);
  await sql("delete from horsegpt.admins where user_id = $1", [staff.id]);
  await staff.ctx.close();
});
