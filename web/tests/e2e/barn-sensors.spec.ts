import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// Barn sensors on the camera screen, against the dev stand-in for Supabase (MOCK_SUPABASE).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;
const ID = "5e000000-0000-4000-8000-000000000001";
const ago = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const put = async (table: string, rows: object[]) => {
  const saved = await fetch(`${MOCK}/rest/v1/${table}`, { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(rows) });
  expect(saved.status).toBe(201);
};

test.beforeEach(async ({ page, baseURL }, info) => {
  await fetch(`${MOCK}/__reset`);
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
});
test.afterAll(async () => { await fetch(`${MOCK}/__reset`); });

test("a member adds a sensor and gets its key once", async ({ page }) => {
  await page.goto("/connect/cameras");
  await expect(page.getByText("No sensors yet.")).toBeVisible();
  const form = page.getByRole("form", { name: "Add a sensor" });
  await form.getByLabel("Name", { exact: true }).fill("Trailer hub");
  await form.getByLabel("What it watches").fill("Trailer");
  await form.getByRole("button", { name: "Add sensor" }).click();
  await expect(form.getByText("We can't show it again.")).toBeVisible();
  await expect(form.getByText("sample-sensor-key-00000000")).toBeVisible();
});

test("a quiet sensor can be taken, and late reports show when they really happened", async ({ page }) => {
  await put("barn_sensors", [{ id: ID, name: "Mare barn", watches: "Water trough", state: "quiet", battery_pct: 12, battery_low: true, last_seen_at: ago(20), barn_id: null, taken_by: null, removed_at: null }]);
  await put("barn_sensor_alerts", [
    { id: "5e000000-0000-4000-8000-00000000000a", sensor_id: ID, seq: 1, title: "Gate open", happened_at: ago(50), received_at: ago(20) },
    { id: "5e000000-0000-4000-8000-00000000000b", sensor_id: ID, seq: 2, title: "Water low", happened_at: ago(30), received_at: ago(20) },
  ]);
  await page.goto("/connect/cameras");
  await expect(page.getByText("Quiet", { exact: true })).toBeVisible();
  await expect(page.getByText("Low battery")).toBeVisible();
  const list = page.getByRole("list", { name: "Sensor reports, newest first" }).getByRole("listitem");
  await expect(list.first()).toContainText("Water low");
  await expect(list.last()).toContainText("came in 30 minutes later, no signal");
  const sent = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/connect/cameras"));
  await page.getByRole("button", { name: "I'm on it: Mare barn" }).click();
  expect((await sent).status()).toBe(200);
  await checkA11y(page, "barn-sensors");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("the sensor door needs a key and a report it can read, not a sign-in", async ({ playwright, baseURL }) => {
  const outside = await playwright.request.newContext({ baseURL });
  expect((await outside.post("/api/sensors", { data: {} })).status()).toBe(401);
  const headers = { authorization: "Bearer sample-sensor-key-00000000" };
  expect((await outside.post("/api/sensors", { headers, data: { alerts: [{ seq: -1 }] } })).status()).toBe(400);
  await outside.dispose();
});
