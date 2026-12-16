import { test, expect, type Locator, type Page } from "@playwright/test";

// Quick log and one-tap rounds: counts the taps each barn flow takes on a phone (390 x 844) and checks them against the design targets.
// Typing the sentence is not a tap (the teardown counts it as typing time). Run against the dev stand-in:
//   node scripts/mock-w2b-server.mjs ; NEXT_PUBLIC_SUPABASE_URL=http://localhost:55701 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock SUPABASE_SECRET_KEY=mock-secret-key npx next dev -p 55702
//   MOCK_SUPABASE=http://localhost:55701 BASE_URL=http://localhost:55702 PW_EXECUTABLE_PATH=/opt/pw-browsers/chromium npx playwright test -c playwright.mock.config.ts quick-log.spec.ts
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55701";
const results: { flow: string; before: number; target: number; now: number }[] = [];
let taps = 0;
const tap = async (l: Locator) => { await expect(l).toBeVisible(); await l.click(); taps++; };
const rows = async (table: string) => (await (await fetch(`${MOCK}/rest/v1/${table}`)).json()) as Record<string, unknown>[];

async function member(page: Page) {
  await fetch(`${MOCK}/__care?mode=normal`);
  await fetch(`${MOCK}/__ql?client=1`);
  const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  const base = test.info().project.use.baseURL ?? "http://localhost:55702";
  await page.context().addCookies([{ name: c.name, value: c.value, url: base }, { name: "tz", value: "America/Chicago", url: base }]);
  taps = 0;
}
async function say(page: Page, sentence: string, from = "/today") {
  await page.goto(from);
  await page.locator("#quick-log-input").fill(sentence); // typing, not a tap
  taps = 0;
  await tap(page.getByRole("button", { name: "Go", exact: true }));
  await expect(page.getByRole("region", { name: "Confirm" })).toBeVisible();
}
const save = (page: Page, label: string | RegExp) => tap(page.getByRole("button", { name: label }));
const done = (flow: string, before: number, target: number) => { results.push({ flow, before, target, now: taps }); expect(taps, flow).toBeLessThanOrEqual(target); };

test.afterAll(() => {
  console.log("\nflow | taps before | target | taps now");
  for (const r of results) console.log(`${r.flow} | ${r.before} | ${r.target} | ${r.now}`);
});

test("log vitals: say it, Go, Save (2 taps), flagged, Undo removes it", async ({ page }) => {
  await member(page);
  await say(page, "Pepper 103.4, pulse 38, resp 12, 1100 lb");
  await expect(page.getByRole("alert").filter({ hasText: "Temperature" })).toContainText("Call your vet now");
  await save(page, "Save vitals");
  await expect(page.getByRole("status").filter({ hasText: "Saved vitals for Pepper" })).toBeVisible();
  done("Log daily wellness or vitals", 7, 2);
  const have = (await rows("care_records")).filter((r) => r.kind === "measurement" && (r.details as { pulse?: number }).pulse === 38);
  expect(have.length).toBe(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone. It's gone.")).toBeVisible();
  expect((await rows("care_records")).filter((r) => r.kind === "measurement" && (r.details as { pulse?: number }).pulse === 38).length).toBe(0);
});

test("log a care record for two horses with a cost and the usual next due day", async ({ page }) => {
  await member(page);
  await say(page, "farrier for Rio and Pepper yesterday $85", "/barn");
  const card = page.getByRole("region", { name: "Confirm" });
  await expect(card).toContainText("$85 each ($170 total)");
  await expect(card).toContainText("Yesterday");
  await expect(card).toContainText("(the usual)");
  await save(page, "Save record");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  done("Log a health or care record", 7, 2);
  const farrier = (await rows("care_records")).filter((r) => r.kind === "farrier" && r.title === "Trim");
  expect(farrier.length).toBe(2);
  expect((await rows("expenses")).filter((e) => e.amount_cents === 8500 && e.notes === "Trim").length).toBe(2);
});

test("set up feeding from one sentence", async ({ page }) => {
  await member(page);
  await say(page, "Rio: 6 lb Senior, 2 flakes, SmartPak at night");
  await expect(page.getByRole("region", { name: "Confirm" })).toContainText("SmartPak");
  await save(page, "Add to feed plan");
  await expect(page.getByRole("status").filter({ hasText: "feeding chart" })).toBeVisible();
  done("Set up or check feeding", 9, 2);
  const items = (await rows("feed_items")).filter((i) => i.product === "SmartPak");
  expect(items.length).toBe(1);
});

test("set a reminder, plain and repeating", async ({ page }) => {
  await member(page);
  await say(page, "remind me Friday to call the farrier");
  await expect(page.getByRole("region", { name: "Confirm" })).toContainText("Call the farrier");
  await save(page, "Save reminder");
  await expect(page.getByRole("status").filter({ hasText: "Reminder set" })).toBeVisible();
  done("Set a reminder", 8, 2);
  expect((await rows("calendar_events")).filter((e) => e.title === "Call the farrier").length).toBe(1);
  await say(page, "every 8 weeks farrier for Pepper");
  await expect(page.getByRole("region", { name: "Confirm" })).toContainText("Every 8 weeks");
});

test("money: log an expense, bill an existing client, refuse a client who doesn't exist", async ({ page }) => {
  await member(page);
  await say(page, "spent $85 on farrier for Pepper");
  await save(page, "Save expense");
  await expect(page.getByRole("status").filter({ hasText: "Expense saved" })).toBeVisible();
  done("Log money: expense", 8, 2);
  expect((await rows("expenses")).filter((e) => e.amount_cents === 8500 && !e.care_record_id).length).toBe(1);
  await say(page, "bill Jo $450 for December training");
  await expect(page.getByRole("region", { name: "Confirm" })).toContainText("Jo Rivera");
  await save(page, "Make draft bill");
  await expect(page.getByRole("status").filter({ hasText: "Draft bill made for Jo Rivera" })).toBeVisible();
  done("Bill a client", 4, 2);
  expect((await rows("client_invoices")).length).toBe(1);
  await page.goto("/log?q=" + encodeURIComponent("bill Ana $200 for lessons"));
  await expect(page.getByRole("alert")).toContainText("Add them as a client first");
  await expect(page.getByRole("link", { name: "Add a client" })).toBeVisible();
});

test("share a horse's health with an expiring link", async ({ page }) => {
  await member(page);
  await say(page, "share Pepper's health with Dr. Lee for 7 days");
  await expect(page.getByRole("region", { name: "Confirm" })).toContainText("7 days");
  await save(page, "Make link");
  await expect(page.getByRole("textbox", { name: "Share link" })).toHaveValue(/\/api\/care-share\//);
  done("Share records or give someone access", 9, 2);
});

test("a sentence it can't read shows examples, saves nothing", async ({ page }) => {
  await member(page);
  await page.goto("/log?q=" + encodeURIComponent("hello there"));
  await expect(page.getByRole("alert")).toContainText("didn't understand");
  await expect(page.getByRole("button", { name: /^Save/ })).toHaveCount(0);
});

test("rounds: one tap per chore, one tap for Fed all", async ({ page }) => {
  await member(page);
  await page.goto("/today");
  const card = page.getByRole("region", { name: "Today's rounds" });
  taps = 0;
  const chore = card.getByRole("checkbox", { name: "Fresh water in every trough" });
  await tap(chore);
  await expect(chore).toHaveAttribute("aria-checked", "true");
  done("Do daily care rounds: tick a chore", 5, 1);
  const before = (await rows("feed_ticks")).length;
  taps = 0;
  await tap(card.getByRole("button", { name: "Fed all" }));
  await expect(card.getByText(/Ticked \d+ feeding|Everything was already/)).toBeVisible();
  done("Do daily care rounds: Fed all", 5, 1);
  expect((await rows("feed_ticks")).length).toBeGreaterThan(before);
  await expect(card.getByRole("button", { name: "Everyone is fed" })).toBeDisabled();
});

test("the box is on Today, the barn hub and a horse's care page", async ({ page }) => {
  await member(page);
  for (const path of ["/today", "/barn", "/care/11111111-1111-4111-8111-000000000003"]) {
    await page.goto(path);
    await expect(page.locator("#quick-log-input"), path).toBeVisible();
  }
  // on a horse's page, a sentence without a name means that horse
  await page.locator("#quick-log-input").fill("temp 99.9 pulse 36");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page.getByRole("region", { name: "Confirm" })).toContainText("Pepper");
});
