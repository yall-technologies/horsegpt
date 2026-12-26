import { test, expect, type Page } from "@playwright/test";
import { createHmac } from "node:crypto";
import { checkA11y } from "./helpers";
import { MOCK, recordVideos, signedInAs } from "./w2d-helpers";

// Wave 2 group d, feature 2: barn online payments. The barn makes monthly invoices from board plans and billable expenses, sends them,
// and can mark one paid (cash or check). The client pays by card on Stripe Checkout (TEST MODE; the dev stand-in plays Stripe) and the
// webhook writes the payment down once. When the card took more or less than was owed by then, the barn is told.
recordVideos("w2d-pay");
test.use({ timezoneId: "America/Chicago" }); // the stand-in works in Chicago time, like the app default

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_mock";
const sessions = async () => (await (await fetch(`${MOCK}/__stripe/sessions`)).json()) as { id: string; amount_total: number; metadata: Record<string, string>; success_url: string }[];

test("barn owner: make the month's invoice, send it, mark it paid by cash", async ({ page }) => {
  await signedInAs(page, "barn");
  await page.goto("/barn/billing");
  await expect(page.getByRole("heading", { name: "Barn billing", level: 1 })).toBeVisible();
  await expect(page.getByText("Online payments are in test mode.")).toBeVisible();
  await expect(page.getByText(/HorseGPT's own Stripe test account/)).toBeVisible();
  await expect(page.getByText(/Stripe Connect/).first()).toBeVisible();
  await expect(page.getByText("Sample Rio for Sample C.")).toBeVisible();
  await expect(page.getByText("$650.00 a month")).toBeVisible();
  await expect(page.getByTestId("open-total")).toHaveText("$0.00");
  await checkA11y(page, "barn-billing");
  await page.getByRole("button", { name: "Make invoices" }).click();
  await expect(page.getByText(/^Made or updated 1 draft invoice\./)).toBeVisible();
  await page.reload();
  const inv = page.getByTestId("invoice").filter({ hasText: "Draft" });
  await expect(inv).toHaveCount(1);
  await expect(inv).toContainText("Sample C.");
  await expect(inv).toContainText("$700.00");
  await inv.getByText("2 lines").click();
  await expect(inv).toContainText("Monthly board - Sample Rio");
  await expect(inv).toContainText("Farrier - Sample Farrier");
  // Running it again does not double the lines.
  await page.getByRole("button", { name: "Make invoices" }).click();
  await expect(page.getByText(/^Made or updated 1 draft invoice\./)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("invoice").filter({ hasText: "Draft" })).toContainText("$700.00");
  await page.getByRole("button", { name: "Send to client" }).click();
  await expect(page.getByText(/^Sent\. The client can see it under Money, then Bills/)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("open-total")).toHaveText("$700.00");
  const sent = page.getByTestId("invoice").filter({ hasText: "Sent" });
  await expect(sent).toContainText("$700.00");
  await sent.getByRole("button", { name: "Mark paid (cash or check)" }).click();
  await expect(page.getByText(/^Marked paid on .* \(cash or check\)\./)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("open-total")).toHaveText("$0.00");
  await expect(page.getByTestId("invoice").filter({ hasText: "$700.00" })).toContainText("Paid");
  await checkA11y(page, "barn-billing-paid");
});

test("client: pay a bill by card on Stripe Checkout (test mode); the webhook marks it paid", async ({ page }) => {
  await signedInAs(page, "client");
  await page.goto("/money/bills");
  await expect(page.getByRole("heading", { name: "Bills", level: 1 })).toBeVisible();
  await expect(page.getByText("Card payments are in test mode.")).toBeVisible();
  await expect(page.getByText(/not to your barn's bank/)).toBeVisible();
  const bill = page.getByTestId("bill");
  await expect(bill).toHaveCount(1); // the draft is not shown
  await expect(bill).toContainText("Sample Barn");
  await expect(bill).toContainText("$700.00");
  await expect(bill).toContainText("Monthly board - Sample Rio");
  await expect(bill).toContainText("Farrier - Sample Farrier - Sample Rio");
  await expect(page.getByText("Not yet")).toHaveCount(0);
  await checkA11y(page, "bills");
  await bill.getByRole("button", { name: /^Pay \$700\.00 to Sample Barn/ }).click();
  await expect(page).toHaveURL(/\/__stripe\/pay\/cs_test_/);
  await expect(page.locator("#amt")).toHaveText("$700.00");
  const [s] = await sessions();
  expect(s.metadata.kind).toBe("barn_invoice");
  expect(s.metadata.invoice_id).toMatch(/^[0-9a-f-]{36}$/);
  expect(s.amount_total).toBe(70000);
  await page.getByRole("button", { name: "Pay $700.00" }).click();
  await expect(page).toHaveURL(/\/money\/bills\?paid=/);
  await expect(page.getByText(/^Thank you\. Your payment went through/)).toBeVisible();
  await expect(page.getByText("You're all paid up.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Paid", level: 2 })).toBeVisible();
  await expect(page.getByTestId("bill")).toHaveCount(0);
  await checkA11y(page, "bills-paid");
});

test("client: backing out of checkout charges nothing and the bill stays open", async ({ page }) => {
  await signedInAs(page, "client");
  await page.goto("/money/bills");
  await page.getByTestId("bill").getByRole("button", { name: /^Pay \$700\.00/ }).click();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/money\/bills\?canceled=/);
  await expect(page.getByText("Payment cancelled. Nothing was charged.")).toBeVisible();
  await expect(page.getByTestId("bill")).toHaveCount(1);
});

// The webhook is the only thing that marks a card payment paid. These send events by hand.
async function startPayment(page: Page) {
  await signedInAs(page, "client");
  await page.goto("/money/bills");
  await page.getByTestId("bill").getByRole("button", { name: /^Pay \$700\.00/ }).click();
  await expect(page).toHaveURL(/\/__stripe\/pay\//);
  return (await sessions()).at(-1)!;
}
const deliver = async (q: string) => (await (await fetch(`${MOCK}/__stripe/deliver?${q}`)).json()) as { event: string; out: { status: number; body: { result?: string } | null }[] };

test("webhook: a payment that did not finish is refused; one for less is written down and the rest stays owed", async ({ page }) => {
  const s = await startPayment(page);
  const unpaid = await deliver(`session=${s.id}&status=unpaid`);
  expect(unpaid.out[0]).toMatchObject({ status: 200, body: { result: "refused_not_paid" } });
  await page.goto("/money/bills");
  await expect(page.getByTestId("bill")).toHaveCount(1);
  await expect(page.getByTestId("bill")).toContainText("$700.00");
  const less = await deliver(`session=${s.id}&amount=10000`);
  expect(less.out[0]).toMatchObject({ status: 200, body: { result: "part" } });
  await page.goto("/money/bills");
  await expect(page.getByTestId("bill").getByRole("button", { name: /^Pay \$600\.00/ })).toBeVisible();
});

test("webhook: two card pages open for one bill: both payments are kept, and the client and the barn are told", async ({ page }) => {
  const first = await startPayment(page);
  await page.goto("/money/bills");
  await page.getByTestId("bill").getByRole("button", { name: /^Pay \$700\.00/ }).click();
  await expect(page).toHaveURL(/\/__stripe\/pay\//);
  const second = (await sessions()).at(-1)!;
  expect(second.id).not.toBe(first.id);
  expect((await deliver(`session=${first.id}`)).out[0].body?.result).toBe("paid");
  expect((await deliver(`session=${second.id}`)).out[0].body?.result).toBe("over");
  await page.goto("/notifications");
  await expect(page.getByText(/^Your card paid \$700\.00 on invoice/).first()).toBeVisible();
  await expect(page.getByText(/^\$700\.00 more than was still owed\. The barn was told\./).first()).toBeVisible();
  await signedInAs(page, "barn");
  await page.goto("/notifications");
  await expect(page.getByText(/^A card payment of \$700\.00 came in on invoice/).first()).toBeVisible();
});

test("webhook: the same event twice pays once; a bad signature is refused", async ({ page, request }) => {
  const s = await startPayment(page);
  const ok = await deliver(`session=${s.id}&times=2`);
  expect(ok.out.map((o) => o.body?.result)).toEqual(["paid", "duplicate"]);
  const again = await deliver(`session=${s.id}`); // a different event for an invoice that is already paid
  expect(again.out[0].body?.result).toBe("duplicate");
  await page.goto("/money/bills");
  await expect(page.getByTestId("bill")).toHaveCount(0);
  const raw = JSON.stringify({ id: "evt_forged123456", type: "checkout.session.completed", livemode: false, data: { object: s } });
  const bad = await request.post(`${APP}/api/stripe/webhook`, { data: raw, headers: { "content-type": "application/json", "stripe-signature": "t=1,v1=00" } });
  expect(bad.status()).toBe(400);
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", SECRET).update(`${t}.${raw}`).digest("hex");
  const unknown = await request.post(`${APP}/api/stripe/webhook`, { data: raw, headers: { "content-type": "application/json", "stripe-signature": `t=${t},v1=${sig}` } });
  expect(unknown.status()).toBe(500); // Stripe's own copy of that event doesn't exist, so nothing is written (and Stripe would retry)
});
