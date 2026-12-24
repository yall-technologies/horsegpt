import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Riding tools (group d): goals, arena designer, units, lesson horses, weather at the barn, foal colors.
// In CI each test signs up a new member on the local Supabase and adds a horse straight in the test database.
// Locally the same tests run against the dev stand-in instead: MOCK_SUPABASE=http://localhost:55411 BASE_URL=... npx playwright test d.spec.ts
// (the stand-in has a sample barn with horses; the weather stand-in is in scripts/mock-riding.mjs).
const MOCK = process.env.MOCK_SUPABASE;

async function member(page: Page, tag: string, horse?: { name: string; color?: string; sex?: string }) {
  if (MOCK) {
    await fetch(`${MOCK}/__care?mode=normal`);
    await fetch(`${MOCK}/__riding?empty=1`);
    await fetch(`${MOCK}/__weather?mode=normal`);
    const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
    const base = test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
    await page.context().addCookies([{ name: c.name, value: c.value, url: base }, { name: "tz", value: "America/Chicago", url: base }]);
    return horse ? (MOCK_HORSES[horse.name] ?? horse.name) : null;
  }
  const email = await signUpMember(page, tag);
  if (horse) {
    await sql(`insert into horsegpt.animals (owner_id, name, color, sex) select id, $2, $3, $4 from auth.users where email = $1`,
      [email, horse.name, horse.color ?? null, horse.sex ?? null]);
  }
  return horse?.name ?? null;
}
// Sample horses in the dev stand-in, for the same steps.
const MOCK_HORSES: Record<string, string> = { "Sample Pony": "Pepper", "Sample Palomino": "Pepper" };

test("goals: add a goal, log today, see progress and the badge, change it, remove the log, delete it", async ({ page }) => {
  await member(page, "goals");
  await page.goto("/goals");
  await expect(page.getByRole("heading", { name: "No goals yet" })).toBeVisible();
  await checkA11y(page, "goals-empty");
  await page.getByRole("button", { name: "Add a goal" }).click();
  await page.getByLabel("Goal", { exact: true }).fill("Ride 5 days a week (test)");
  await page.getByLabel("Target").fill("5");
  await page.getByLabel("Counting").selectOption("days");
  await page.getByLabel("Per").selectOption("week");
  await page.getByRole("button", { name: "Add goal" }).click();
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Ride 5 days a week (test)" }) });
  await expect(card).toBeVisible();
  await expect(card.getByText("of 5 this week")).toBeVisible();
  await card.getByRole("button", { name: "Log today" }).click();
  await expect(card.getByRole("button", { name: "Done today" })).toBeVisible();
  await expect(card.getByText("First log")).toBeVisible();
  await page.reload();
  await expect(card.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20");
  await checkA11y(page, "goals-logged");
  await card.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Target").fill("4");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(card.getByText("of 4 this week")).toBeVisible();
  await card.getByText(/^Recent/).click();
  await card.getByRole("button", { name: /Remove the log/ }).click();
  await page.getByRole("button", { name: /^Tap again/ }).click();
  await expect(card.getByRole("button", { name: "Log today" })).toBeVisible();
  await card.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Delete goal" }).click();
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(page.getByRole("heading", { name: "No goals yet" })).toBeVisible();
});

test("arena designer: cloverleaf template, move a barrel with the keyboard, save, rename, print, delete", async ({ page }) => {
  await member(page, "arena");
  await page.goto("/arena");
  await checkA11y(page, "arena-list");
  await page.getByRole("button", { name: /Cloverleaf barrels/ }).click();
  await expect(page).toHaveURL(/\/arena\/[0-9a-f-]{36}$/);
  const legs = page.getByRole("table");
  await expect(legs.getByRole("row", { name: /1 → 2 90 ft 7.5/ })).toBeVisible();
  await expect(legs.getByRole("row", { name: /2 → 3 105 ft 8.8/ })).toBeVisible();
  await checkA11y(page, "arena-editor");
  const b3 = page.getByRole("button", { name: /^Barrel 3,/ });
  await b3.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowUp"); // 50 ft further from barrels 1 and 2
  await expect(legs.getByRole("row", { name: /2 → 3 1[45]\d(\.\d)? ft/ })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved "Cloverleaf barrel pattern"/)).toBeVisible();
  await page.reload();
  await expect(legs.getByRole("row", { name: /2 → 3 1[45]\d(\.\d)? ft/ })).toBeVisible();
  await page.getByRole("link", { name: "Print" }).click();
  await expect(page.getByRole("table", { name: /Distances and strides/ })).toBeVisible();
  await checkA11y(page, "arena-print");
  await page.goto("/arena");
  const item = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Cloverleaf barrel pattern" }) });
  await item.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("New name").fill("Home pattern (test)");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "Home pattern (test)" })).toBeVisible();
  await page.reload();
  const renamed = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Home pattern (test)" }) });
  await renamed.getByRole("button", { name: /^Delete/ }).click();
  await renamed.getByRole("button", { name: /Tap again/ }).click();
  await expect(page.getByRole("link", { name: "Home pattern (test)" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("link", { name: "Home pattern (test)" })).toHaveCount(0);
});

test("units: switch to metric, it stays saved, and weather shows °C", async ({ page }) => {
  await member(page, "units");
  await page.goto("/settings");
  await checkA11y(page, "settings");
  await page.getByRole("button", { name: "All metric" }).click();
  await page.getByRole("button", { name: "Save units" }).click();
  await expect(page.getByText("Units saved")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Kilograms (kg)" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Celsius (°C)" })).toBeChecked();
  await page.getByLabel("US ZIP code or town").fill("76086");
  await page.getByRole("button", { name: "Save barn location" }).click();
  await expect(page.getByText(/Barn location saved/)).toBeVisible();
  await page.goto("/weather");
  await expect(page.getByText(/°C/).first()).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "All US units" }).click();
  await page.getByRole("button", { name: "Save units" }).click();
  await expect(page.getByText("Units saved")).toBeVisible();
  await page.goto("/weather");
  await expect(page.getByText(/°F/).first()).toBeVisible();
});

test("lesson horses: set limits, log lessons, see the at-limit and over-limit warnings, remove one, stop tracking", async ({ page }) => {
  const horse = (await member(page, "lessons", { name: "Sample Pony", color: "Bay", sex: "gelding" }))!;
  await page.goto("/lesson-horses");
  await expect(page.getByRole("heading", { name: "No lesson horses yet" })).toBeVisible();
  await checkA11y(page, "lesson-empty");
  await page.getByRole("button", { name: "Add a lesson horse" }).click();
  await page.getByLabel("Horse", { exact: true }).selectOption({ label: horse });
  await page.getByLabel("Rides a day").fill("2");
  await page.getByLabel("Rides a week").fill("");
  await page.getByRole("button", { name: "Save limits" }).click();
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: horse }) });
  await expect(card.getByText("OK to ride")).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await card.getByRole("button", { name: "Log a lesson" }).click();
    await page.getByLabel("Rider or class (optional)").fill(`Group ${i + 1}`);
    await page.getByRole("button", { name: "Log it" }).click();
    await expect(card.getByText(`Group ${i + 1}`)).toBeVisible();
  }
  await expect(card.getByText("At limit", { exact: true })).toBeVisible();
  await expect(card.getByRole("alert")).toContainText("At the limit: 2 of 2 rides today");
  await card.getByRole("button", { name: "Log a lesson" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "over its limit" })).toBeVisible();
  await page.getByRole("button", { name: "Log it" }).click();
  await page.getByRole("button", { name: "Log anyway" }).click();
  await expect(card.getByText("Over limit", { exact: true })).toBeVisible();
  // The list updates at once; wait for the third ride to be saved before reloading, or the reload can beat it.
  await expect.poll(async () => (await sql<{ n: number }>(
    `select count(*)::int as n from horsegpt.horse_uses u where u.animal_id = (select id from horsegpt.animals where name = $1 order by created_at desc limit 1)`, [horse]))[0].n).toBe(3);
  await page.reload();
  await expect(card.getByText("Over limit", { exact: true })).toBeVisible();
  await checkA11y(page, "lesson-over");
  await card.getByRole("button", { name: /^Remove Lesson/ }).first().click();
  await page.getByRole("button", { name: /^Tap again/ }).click();
  await expect(card.getByText("At limit", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Limits" }).click();
  await page.getByRole("button", { name: "Stop tracking this horse" }).click();
  await page.getByRole("button", { name: "Tap again to stop tracking" }).click();
  await expect(page.getByRole("heading", { name: "No lesson horses yet" })).toBeVisible();
});

test("weather: save the barn by ZIP, see now, 3 days and care tips on Weather and Today; outside the US says so", async ({ page }) => {
  await member(page, "weather");
  await page.goto("/weather");
  await expect(page.getByRole("link", { name: "Set barn location" })).toBeVisible();
  await page.getByRole("link", { name: "Set barn location" }).click();
  await page.getByLabel("US ZIP code or town").fill("76086");
  await page.getByRole("button", { name: "Save barn location" }).click();
  await expect(page.getByText(/Barn location saved: 76086/)).toBeVisible();
  await page.goto("/weather");
  await expect(page.getByText("Near Sample Town, TX")).toBeVisible();
  await expect(page.getByRole("list", { name: "Next 3 days" }).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText("Wet days ahead")).toBeVisible();
  await checkA11y(page, "weather");
  await page.goto("/today");
  await expect(page.getByRole("region", { name: "Weather at the barn" })).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Type latitude and longitude" }).click();
  await page.getByLabel("Latitude").fill("51.5");
  await page.getByLabel("Longitude").fill("-0.12");
  await page.getByLabel("Name for this place").fill("Sample barn abroad");
  await page.getByRole("button", { name: "Save barn location" }).click();
  await expect(page.getByText(/Barn location saved: Sample barn abroad/)).toBeVisible();
  await page.goto("/weather");
  await expect(page.getByText(/United States only/).first()).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Remove location" }).click();
  await page.getByRole("button", { name: /^Tap again/ }).click();
  await expect(page.getByText("Barn location removed.")).toBeVisible();
});

test("foal colors: palomino x palomino, frame overo lethal white warning, fill a parent from a horse", async ({ page }) => {
  const horse = (await member(page, "genetics", { name: "Sample Palomino", color: "Palomino", sex: "mare" }))!;
  await page.goto("/genetics");
  await checkA11y(page, "genetics");
  const sire = page.getByRole("group", { name: "Sire" });
  const dam = page.getByRole("group", { name: "Dam" });
  await sire.getByLabel("Start from a color").selectOption("Palomino");
  await dam.getByLabel("Start from a color").selectOption("Palomino");
  const foals = page.getByRole("region", { name: "Foal colors" });
  await expect(foals.getByRole("listitem").filter({ hasText: /^Cremello/ }).getByText("25%", { exact: true })).toBeVisible();
  await expect(foals.getByRole("listitem").filter({ hasText: /^Palomino/ }).getByText("50%", { exact: true })).toBeVisible();
  await sire.getByLabel("Start from a color").selectOption("Bay frame overo");
  await dam.getByLabel("Start from a color").selectOption("Chestnut frame overo");
  await expect(foals.getByRole("alert")).toContainText("25% chance of a lethal white foal");
  await dam.getByLabel("From your horses").selectOption({ label: `${horse} (Palomino)` });
  await expect(foals.getByRole("alert")).toHaveCount(0);
});
