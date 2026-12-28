import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signUpMember, sql } from "./helpers";

// The calculators: every one by real clicks, the answers saved on a horse's record, and the database row afterwards.

async function screen(page: Page, name: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("[class*='-mx-1'][class*='overflow-y-auto']").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${name}: ${v.id} ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}
async function memberWithHorse(page: Page, tag: string) {
  const email = await signUpMember(page, tag);
  const [u] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  const [h] = await sql<{ id: string }>(
    "insert into horsegpt.animals (owner_id, name, barn_name, breed, color, sex, foal_year) values ($1, 'Hollywood Dun It', 'Dunny', 'Quarter Horse', 'Dun', 'gelding', 2016) returning id", [u.id]);
  return h.id;
}
const results = (horse: string, kind: string) =>
  sql<{ result: string }>("select details->>'result' as result from horsegpt.care_records where animal_id = $1 and kind = $2 order by created_at", [horse, kind]);
const answer = (page: Page) => page.getByTestId("calc-answer");

test("weight three ways, saved on the horse, then fills in the hay calculator", async ({ page }) => {
  const horse = await memberWithHorse(page, "calc-weight");
  await page.goto("/tools");
  await screen(page, "hub");
  await expect(page.getByRole("link", { name: /Payout calculator/ })).toHaveAttribute("href", "/tools/payout");
  await page.getByRole("link", { name: /Weight tape/ }).click();
  await page.getByLabel("For which horse? (optional)").selectOption(horse);
  await page.getByRole("button", { name: "Foal up to 90 days" }).click();
  await page.getByLabel("Heart girth (in)").fill("32");
  await page.getByLabel("Age in days").fill("10");
  await expect(answer(page)).toContainText("100 lb");
  await page.getByRole("button", { name: "By type of horse" }).click();
  await page.getByLabel("Type of horse").selectOption("stock");
  await page.getByLabel("Heart girth (in)").fill("74");
  await page.getByLabel("Body length (in)").fill("64");
  await page.getByLabel("Height at the withers (in)").fill("60");
  await page.getByLabel("Neck around (in)").fill("38");
  await expect(answer(page)).toContainText("Ideal weight for this height and length: 1,171 lb");
  await screen(page, "weight-by-type");
  await page.getByRole("button", { name: "Tape, two measurements" }).click();
  await page.getByLabel("Heart girth (in)").fill("72");
  await page.getByLabel("Body length (in)").fill("66");
  await expect(answer(page)).toContainText("About 1,037 lb");
  await page.getByRole("button", { name: "Save on Dunny's record" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Weight saved on Dunny's record." })).toBeVisible();
  expect((await results(horse, "weight")).map((r) => r.result)).toEqual(["1037 lb"]);

  await page.getByRole("link", { name: "Hay per day" }).click();
  await expect(page.getByRole("heading", { name: "Hay per day", level: 1 })).toBeVisible();
  await page.getByLabel("For which horse? (optional)").selectOption(horse);
  await expect(page.getByLabel("Body weight (lb)")).toHaveValue("1037");
  await page.getByLabel("Body weight (lb)").fill("1000");
  await expect(answer(page)).toContainText("20 lb of hay a day");
  await expect(page.getByLabel("Hay a horse eats a day (lb)")).toHaveValue("20");
  await page.getByLabel("Number of horses").fill("2");
  await page.getByLabel("Number of days").fill("30");
  await page.getByLabel("Percent wasted").fill("20");
  await page.getByLabel("One bale weighs (lb)").fill("60");
  await expect(page.getByTestId("hay-buy-answer")).toContainText("1,500 lb");
  await expect(page.getByTestId("hay-buy-answer")).toContainText("Bales, rounded up: 25");
  await screen(page, "hay");
});

test("body condition and dewormer are saved on the horse", async ({ page }) => {
  const horse = await memberWithHorse(page, "calc-save");
  await page.goto("/tools/calculators/body-condition");
  await page.getByLabel("For which horse? (optional)").selectOption(horse);
  await page.getByRole("button", { name: "Score 5" }).click();
  await expect(answer(page)).toContainText("Moderate");
  await page.getByRole("button", { name: "Save on Dunny's record" }).click();
  await expect(page.getByRole("status").filter({ hasText: "saved on Dunny's record" })).toBeVisible();
  expect((await results(horse, "body_condition"))[0]?.result).toBe("5 of 9 (Moderate (ideal for most))");
  await screen(page, "body-condition");

  await page.goto("/tools/calculators/dewormer");
  await page.getByLabel("For which horse? (optional)").selectOption(horse);
  await page.getByLabel("Horse's weight (lb)").fill("1400");
  await page.getByLabel("One tube treats up to (lb)").fill("1250");
  await expect(answer(page)).toContainText("2 tubes");
  await expect(answer(page)).toContainText("Dose for: 1,500 lb");
  await page.getByRole("button", { name: "Save on Dunny's record" }).click();
  await expect(page.getByRole("status").filter({ hasText: "saved on Dunny's record" })).toBeVisible();
  expect((await results(horse, "deworm"))[0]?.result).toBe("2 tubes, dosed for 1,500 lb");
  await screen(page, "dewormer");
});

test("water, height, trailer, foaling and footing", async ({ page }) => {
  await signUpMember(page, "calc-rest");
  await page.goto("/tools/calculators/water");
  await page.getByLabel("Body weight (lb)").fill("1000");
  await expect(answer(page)).toContainText("6 gallons - 8 gallons");
  await page.getByLabel("Weather, work or foal").selectOption("nursing");
  await expect(answer(page)).toContainText("14 gallons - 21 gallons");
  await screen(page, "water");

  await page.goto("/tools/calculators/height");
  await page.getByLabel("Height at the withers").fill("14.2");
  await expect(answer(page)).toContainText("Pony height.");
  await page.getByLabel("Plus half an inch").check();
  await expect(answer(page)).toContainText("14.2½");
  await expect(answer(page)).toContainText("Horse height.");
  await screen(page, "height");

  await page.goto("/tools/calculators/trailer");
  await page.getByLabel("Horse 1 weight (lb)").fill("1100");
  await page.getByRole("button", { name: "Add a horse" }).click();
  await page.getByLabel("Horse 3 weight (lb)").fill("1000");
  await page.getByLabel("Empty trailer weight (lb)").fill("4500");
  await page.getByLabel("Truck's towing rating (lb)").fill("7000");
  await expect(answer(page)).toContainText("Very close to the limit");
  await page.getByLabel("Hitch").selectOption("gooseneck");
  await expect(answer(page)).toContainText("Pin weight, about:");
  await screen(page, "trailer");

  await page.goto("/tools/calculators/foaling");
  // On a busy machine the date can land before React has taken the page over, and then no answer is worked out. Put it in again until it has.
  await expect(async () => {
    const bred = page.getByLabel("Bred on (or first breeding)");
    await bred.fill(""); await bred.fill("2026-04-01");
    await expect(answer(page)).toContainText("March 7, 2027", { timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  await screen(page, "foaling");

  await page.goto("/tools/calculators/footing");
  await page.getByLabel("Arena length (ft)").fill("120");
  await page.getByLabel("Arena width (ft)").fill("60");
  await page.getByLabel("Depth of the new layer (in)").fill("3");
  await expect(answer(page)).toContainText("66.7 cubic yards");
  await screen(page, "footing");
});

test("strides page: strides, ground poles and course time, then in metric", async ({ page }) => {
  await signUpMember(page, "calc-strides");
  await page.goto("/tools/strides");
  await page.getByLabel("Distance between the fences (ft)").fill("48");
  await expect(page.getByTestId("stride-answer")).toContainText("3 strides");
  await page.getByRole("button", { name: "Trot" }).click();
  await expect(page.getByTestId("poles-answer")).toContainText("4 ft - 4.75 ft");
  await page.getByLabel("Course length (ft)").fill("1200");
  await page.getByLabel("Speed (feet a minute)").fill("1200");
  await expect(page.getByTestId("course-answer")).toContainText("60 seconds allowed");
  await screen(page, "strides");

  await page.goto("/tools/settings");
  await page.getByRole("button", { name: /^Metric/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Units set to Metric" })).toBeVisible();
  await page.goto("/tools/strides");
  await page.getByLabel("Distance between the fences (m)").fill("15.6");
  await expect(page.getByTestId("stride-answer")).toContainText(/long 3-stride \(1 m extra\)/);
  await page.goto("/tools/calculators/water");
  await page.getByLabel("Body weight (kg)").fill("500");
  await expect(answer(page)).toContainText("litres");
  await screen(page, "water-metric");
});
