import { test, expect, type Page } from "@playwright/test";
import { createHmac, randomUUID } from "node:crypto";
import http from "node:http";
import { signUpMember, sql } from "./helpers";
import { flag, other, sellsTickets, staffPage, userId } from "./pay-seller-helpers";

// A buyer presses the real buttons for each kind of card sale, pays on a made-up Stripe page, and comes back. Checked here: whose
// account Stripe was asked to pay, and that the sale is on the books once. Start the app as pay-seller-stripe.spec.ts says, with
// STRIPE_WEBHOOK_SECRET=whsec_mock and CRON_SECRET=cron_mock as well.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

const AT = process.env.MADE_UP_STRIPE ?? "http://127.0.0.1:4020", APP = process.env.BASE_URL ?? "http://localhost:3000";
const SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_mock";
type CardPage = { id: string; sent: URLSearchParams; status: string };
const pages: CardPage[] = [], byKey = new Map<string, CardPage>(), things = new Map<string, object>();
const DAY = 86_400, MONTH = 30 * DAY;

const metaOf = (sent: URLSearchParams, start: string) => Object.fromEntries([...sent].filter(([k]) => k.startsWith(`${start}[`)).map(([k, v]) => [k.slice(start.length + 1, -1), v]));
const total = (sent: URLSearchParams) => [...sent].filter(([k]) => k.endsWith("[unit_amount]")).reduce((sum, [k, v]) => sum + Number(v) * Number(sent.get(k.replace("[price_data][unit_amount]", "[quantity]"))), 0);
function asStripeSays(p: CardPage) {
  const done = p.status === "complete", monthly = p.sent.get("mode") === "subscription";
  const sub = { id: `sub_${p.id}`, status: "active", metadata: metaOf(p.sent, "subscription_data[metadata]"), latest_invoice: `in_${p.id}`, current_period_end: Math.floor(Date.now() / 1000) + MONTH };
  things.set(`/v1/subscriptions/${sub.id}`, sub);
  return {
    id: p.id, object: "checkout.session", mode: p.sent.get("mode"), status: p.status, url: p.status === "open" ? `${AT}/card/${p.id}` : null, livemode: false,
    payment_status: done ? "paid" : "unpaid", amount_total: total(p.sent), currency: "usd", metadata: metaOf(p.sent, "metadata"), client_reference_id: p.sent.get("client_reference_id"),
    ...(done && monthly ? { subscription: sub, invoice: sub.latest_invoice, payment_intent: null } : { payment_intent: done ? `pi_${p.id}` : null }),
  };
}
const server = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const sent = new URLSearchParams(Buffer.concat(chunks).toString()), path = new URL(req.url!, AT).pathname;
  const json = (code: number, body: object) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  const paid = /^\/(card|paid)\/(cs_test_\w+)$/.exec(path), known = /^\/v1\/checkout\/sessions\/(cs_test_\w+)(\/expire)?$/.exec(path);
  const page = pages.find((p) => p.id === (paid?.[2] ?? known?.[1]));
  if (paid && page) {
    if (paid[1] === "paid") {
      page.status = "complete";
      res.writeHead(303, { location: page.sent.get("success_url")!.replace("{CHECKOUT_SESSION_ID}", page.id) });
      return void res.end();
    }
    res.writeHead(200, { "content-type": "text/html" });
    return void res.end(`<!doctype html><html lang="en"><title>Made-up Stripe</title><h1>Made-up card page</h1><p><a href="/paid/${page.id}">Pay</a></p>`);
  }
  if (path === "/v1/checkout/sessions" && req.method === "POST") {
    const key = String(req.headers["idempotency-key"] ?? randomUUID());
    if (!byKey.has(key)) { const made = { id: `cs_test_${randomUUID().replace(/-/g, "").slice(0, 20)}`, sent, status: "open" }; byKey.set(key, made); pages.push(made); }
    return json(200, asStripeSays(byKey.get(key)!));
  }
  if (page && known?.[2]) { if (page.status !== "open") return json(400, { error: { message: "not open" } }); page.status = "expired"; }
  if (page) return json(200, asStripeSays(page));
  const thing = things.get(path);
  return thing ? json(200, thing) : json(404, { error: { message: "nothing here" } });
});
test.beforeAll(() => new Promise<void>((ok) => { server.listen(Number(new URL(AT).port), "127.0.0.1", ok); }));
test.afterAll(() => new Promise<void>((ok) => { server.closeAllConnections(); server.close(() => ok()); }));
test.afterEach(() => flag("seller_signup", false));

/** Stripe's signed notice that a page was paid. Answers what the app said. */
async function notice(page: CardPage) {
  const event = { id: `evt_${randomUUID().replace(/-/g, "").slice(0, 20)}`, type: "checkout.session.completed", created: Math.floor(Date.now() / 1000), livemode: false, data: { object: asStripeSays(page) } };
  things.set(`/v1/events/${event.id}`, event);
  const raw = JSON.stringify(event), ts = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", SECRET).update(`${ts}.${raw}`).digest("hex");
  const res = await fetch(`${APP}/api/stripe/webhook`, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": `t=${ts},v1=${v1}` }, body: raw });
  return (await res.json() as { result?: string }).result;
}
const picture = (name: string) => ({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const goingTo = (p: CardPage) => p.sent.get("payment_intent_data[transfer_data][destination]") ?? p.sent.get("subscription_data[transfer_data][destination]");

/** A cleared seller with one of each thing to sell, and a buyer with a bill from them. */
async function stand(page: Page, buyerId: string, tag: string) {
  const seller = await userId(await signUpMember(page, tag)), at = await sellsTickets(seller), account = `acct_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await sql("insert into horsegpt.pay_accounts (owner_id, kind, stripe_account_id, stripe_state, stripe_asked_at, opened_by) values ($1, 'seller', $2, 'ready', now(), $1) on conflict do nothing", [seller, account]);
  await sql("insert into horsegpt.learn_creator_plans (creator_id, monthly_cents) values ($1, 900)", [seller]);
  const mark = `sample-members-${Date.now()}`;
  const [course] = await sql<{ id: string }>("insert into horsegpt.learn_courses (title, slug, author_id, status) values ('Sample members course', $1, $2, 'published') returning id", [mark, seller]);
  await sql("insert into horsegpt.learn_prices (item_kind, item_id, creator_id, access) values ('course', $1, $2, 'members')", [course!.id, seller]);
  const bill = randomUUID();
  await sql(`set session_replication_role = replica;
    insert into horsegpt.client_invoices (id, barn_id, client_user_id, created_by, status, due_on) select '${bill}', p.id, '${buyerId}', '${seller}', 'sent', current_date + 10 from horsegpt.profiles p where p.owner_id = '${seller}' and p.name = 'Sample Card Barn';
    set session_replication_role = origin;`);
  await sql("insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'Board', 40000)", [bill]);
  return { ...at, seller, account, members: `/learn/courses/${mark}`, bill };
}
const books = (seller: string) => sql<{ kind: string; state: string; amount_cents: number; stripe_account: string }>("select kind, state, amount_cents, stripe_account from horsegpt.seller_charges where seller_id = $1 order by created_at", [seller]);

test("a membership, a bill and a gift pay the seller's own Stripe account, and each is on the books once", async ({ page, browser }) => {
  const buyer = await other(browser, "chargebuyer"), b = buyer.page, s = await stand(page, buyer.id, "chargeseller");
  await flag("seller_signup", true);
  const pay = async (press: () => Promise<void>) => {
    await press();
    await expect(b.getByRole("heading", { name: "Made-up card page" })).toBeVisible();
    const card = pages.at(-1)!;
    expect(goingTo(card)).toBe(s.account);
    return { card, finish: () => b.getByRole("link", { name: "Pay" }).click() };
  };

  const join = b.getByRole("button", { name: /membership \$9\/month$/ });
  await b.goto(s.members, { waitUntil: "networkidle" });
  await b.screenshot(picture("join"));
  const member = await pay(() => join.click());
  expect(member.card.sent.get("subscription_data[application_fee_percent]")).toBe("20");
  // Back, and pressed again: the same card page.
  const before = pages.length;
  await b.goto(s.members, { waitUntil: "networkidle" });
  await join.click();
  await expect(b).toHaveURL(`${AT}/card/${member.card.id}`);
  expect(pages.length).toBe(before);
  await member.finish();
  await expect(b.getByRole("heading", { name: "You're in" })).toBeVisible();
  await b.screenshot(picture("joined"));
  expect(await notice(member.card)).toBe("learn_duplicate");

  await b.goto("/money/bills", { waitUntil: "networkidle" });
  await expect(b.getByText("Use the Stripe test card 4242 4242 4242 4242. No real money moves.", { exact: true })).toBeVisible();
  await page.goto("/barn/billing", { waitUntil: "networkidle" });
  await expect(page.getByText(/^No real money moves, so nothing reaches your bank yet/)).toBeVisible();
  await page.screenshot(picture("barn-billing"));
  const bill = await pay(() => b.getByRole("button", { name: /^Pay \$400\.00 to/ }).click());
  await bill.finish();
  await expect(b.getByText(/^Thank you. Your payment went through/)).toBeVisible();
  expect(await notice(bill.card)).toBe("paid");
  expect(await notice(bill.card)).toBe("duplicate");
  await b.reload({ waitUntil: "networkidle" });
  await expect(b.getByRole("button", { name: /^Pay \$400\.00 to/ })).toHaveCount(0);
  await b.screenshot(picture("bill-paid"));

  await b.goto(s.fundraiser, { waitUntil: "networkidle" });
  const gift = await pay(() => b.getByRole("button", { name: "Give now" }).click());
  expect(gift.card.sent.get("submit_type")).toBe("donate");
  await gift.finish();
  await expect(b.getByRole("heading", { name: "Thank you!" })).toBeVisible();
  await b.reload();
  await expect(b.getByRole("heading", { name: "Thank you!" })).toBeVisible();
  await b.screenshot(picture("gift-thanks"));

  expect(await books(s.seller)).toEqual([
    { kind: "membership", state: "paid", amount_cents: 900, stripe_account: s.account },
    { kind: "bill", state: "paid", amount_cents: 40000, stripe_account: s.account },
    { kind: "gift", state: "paid", amount_cents: total(gift.card.sent), stripe_account: s.account },
  ]);
  await buyer.ctx.close();
});

test("a ticket and a course do too; a seller who isn't cleared any more is never paid; switched off, HorseGPT is paid as always", async ({ page, browser }) => {
  const buyer = await other(browser, "chargebuyer2"), b = buyer.page, s = await stand(page, buyer.id, "chargeseller2");
  await flag("seller_signup", true);
  await b.goto(s.event, { waitUntil: "networkidle" });
  await b.getByRole("button", { name: /^Pay by card/ }).click();
  await b.getByRole("link", { name: "Pay" }).click();
  await expect(b).toHaveURL(/\/event\/.+paid=cs_test_/);
  expect(await notice(pages.at(-1)!)).toBe("ticket_recorded"); // the event page itself only ever asks the real Stripe
  await b.goto(s.course, { waitUntil: "networkidle" });
  await b.getByRole("button", { name: "Buy for $15.00" }).click();
  await b.getByRole("link", { name: "Pay" }).click();
  await expect(b.getByRole("heading", { name: "You're in" })).toBeVisible();
  expect((await books(s.seller)).map((c) => [c.kind, c.state])).toEqual([["ticket", "paid"], ["course", "paid"]]);

  // The fundraiser's page was open already when the seller stopped being cleared.
  const opened = pages.length;
  await b.goto(s.fundraiser, { waitUntil: "networkidle" });
  await sql("update horsegpt.pay_accounts set stripe_state = 'blocked' where owner_id = $1 and kind = 'seller'", [s.seller]);
  await b.getByRole("button", { name: "Give now" }).click();
  await expect(b.getByText("Card gifts are paused for this fundraiser. Nothing was charged.")).toBeVisible();
  expect(pages.length).toBe(opened);

  await flag("seller_signup", false);
  await b.goto("/money/bills", { waitUntil: "networkidle" });
  await b.getByRole("button", { name: /^Pay \$400\.00 to/ }).click();
  await expect(b.getByRole("heading", { name: "Made-up card page" })).toBeVisible();
  const { sent } = pages.at(-1)!;
  expect([goingTo(pages.at(-1)!), sent.get("expires_at"), sent.get("metadata[seller_charge]")]).toEqual([null, null, null]);
  await buyer.ctx.close();
});

test("staff put a seller on hold, and an event changes hands: the card pages buyers have open are closed", async ({ page, browser }) => {
  const buyer = await other(browser, "chargebuyer3"), b = buyer.page, s = await stand(page, buyer.id, "chargeseller3");
  const staff = await staffPage(browser, "chargestaff3", s.seller);
  await flag("seller_signup", true);
  const open = async () => {
    await b.goto(s.event, { waitUntil: "networkidle" });
    await b.getByRole("button", { name: /^Pay by card/ }).click();
    await expect(b.getByRole("heading", { name: "Made-up card page" })).toBeVisible();
    return pages.at(-1)!;
  };
  const timer = (secret: string) => fetch(`${APP}/api/cron/seller-pages`, { headers: { authorization: `Bearer ${secret}` } });

  // Nobody reports this one: the timer finds it.
  const first = await open();
  await sql(`set session_replication_role = replica;
    update horsegpt.events set owner_id = '${staff.id}' where owner_id = '${s.seller}';
    set session_replication_role = origin;`);
  expect((await timer("wrong")).status).toBe(401);
  expect(first.status).toBe("open");
  expect((await timer(process.env.CRON_SECRET ?? "cron_mock")).status).toBe(200);
  expect(first.status).toBe("expired");
  await sql(`set session_replication_role = replica;
    update horsegpt.events set owner_id = '${s.seller}' where owner_id = '${staff.id}';
    set session_replication_role = origin;`);

  const second = await open();
  await staff.page.goto(staff.at, { waitUntil: "networkidle" });
  const hold = staff.page.locator("form").filter({ has: staff.page.getByRole("button", { name: "Put on hold" }) });
  await hold.getByRole("textbox").fill("Trying the hold");
  await hold.getByRole("button", { name: "Put on hold" }).click();
  await staff.page.getByRole("button", { name: "Tap again to put on hold" }).click();
  await expect.poll(() => second.status).toBe("expired");
  await expect.poll(async () => (await books(s.seller)).map((c) => c.state)).toEqual(["closed", "closed"]);
  await staff.ctx.close();
  await buyer.ctx.close();
});
