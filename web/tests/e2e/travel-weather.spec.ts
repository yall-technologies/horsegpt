import { test, expect } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
import { checkA11y, inDays, noSideScroll, shot, userId } from "./wave6-travel-helpers";
// Weather: add a place, the forecast and the weather service's own warnings, the rain and ground log. The weather service is a stand-in.
const MOCK = "http://127.0.0.1:4010";

test.describe.configure({ mode: "serial" });
test.afterEach(async ({ request }) => { await request.get(`${MOCK}/__weather?mode=normal`); });

test("add a place, see its weather and an official warning, then take it off", async ({ page, request }, info) => {
  const email = await signUpMember(page, "weather");
  await page.goto("/weather");
  await checkA11y(page, "weather-empty");
  await page.getByLabel("US ZIP code or town").fill("nowhere at all");
  await page.getByRole("button", { name: "Add this place" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /find/i })).toBeVisible();
  await request.get(`${MOCK}/__weather?mode=warning`);
  await page.getByLabel("US ZIP code or town").fill("76086");
  await page.getByLabel("Name for it (optional)").fill("Show grounds");
  await page.getByRole("button", { name: "Add this place" }).click();
  await expect(page.getByLabel("US ZIP code or town")).toHaveValue("");
  await page.goto("/weather");
  await expect(page.getByRole("heading", { name: "Weather: Show grounds" })).toBeVisible();
  await expect(page.getByText("Severe Thunderstorm Warning", { exact: false }).first()).toBeVisible();
  await page.locator("summary", { hasText: /what to do/i }).first().click();
  await expect(page.getByText(/Move to a sturdy building/)).toBeVisible();
  await noSideScroll(page);
  await checkA11y(page, "weather-warning");
  await shot(page, info, "weather");
  await page.getByRole("button", { name: "Remove this place" }).click();
  await page.getByRole("button", { name: "Tap again to remove this place" }).click();
  await expect(page.getByRole("heading", { name: "Weather at the barn" }).first()).toBeVisible();
  expect((await sql("select 1 from horsegpt.weather_places where owner_id = $1", [await userId(email)])).length).toBe(0);
});

test("the weather service being down says so; the log keeps rain and ground notes", async ({ page, request }, info) => {
  const email = await signUpMember(page, "ground");
  await sql("insert into horsegpt.weather_places (owner_id, label, lat, lng) values ($1, 'Back pasture', 32.1, -97.1)", [await userId(email)]);
  await request.get(`${MOCK}/__weather?mode=down`);
  await page.goto("/weather");
  await expect(page.getByText(/didn.t (answer|load)|can.t (reach|get)|isn.t answering/i).first()).toBeVisible();
  await request.get(`${MOCK}/__weather?mode=normal`);
  const log = page.getByRole("region", { name: "Rain and ground log" });
  await log.getByLabel("What is it about?").selectOption("rain");
  await log.getByLabel("Inches that fell (optional)").fill("0.75");
  await log.getByRole("button", { name: "Add to log" }).click();
  await expect(log.getByText("0.75 in", { exact: true }).first()).toBeVisible();
  await expect(log.getByLabel("Inches that fell (optional)")).toHaveValue("");
  await log.getByLabel("What is it about?").selectOption("ground");
  await log.getByLabel("Where (optional)").fill("North pasture");
  await log.getByLabel("Day").fill(inDays(-1));
  await log.getByLabel("Note", { exact: true }).fill("Slick by the gate");
  await log.getByRole("button", { name: "Add to log" }).click();
  await expect(log.getByText("Slick by the gate")).toBeVisible();
  await checkA11y(page, "weather-log");
  await shot(page, info, "weather-log");
  const note = log.getByRole("list", { name: "Log" }).getByRole("listitem").filter({ hasText: "Slick by the gate" });
  await note.getByRole("button", { name: "Delete note" }).click();
  await note.getByRole("button", { name: "Tap again to delete this note" }).click();
  await expect(note).toHaveCount(0);
});
