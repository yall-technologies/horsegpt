import { expect, test } from "@playwright/test";
// CI run for this spec requested 2026-12-16 (draft PR, thread "Finish directory map pins and tests").
import { signUpMember } from "./helpers";

// Business directory map, near me and the Find a pro join (directory spec steps 3 and 6, Dec 16 2026).
// Listings and map pins come from the test stand-in (scripts/mock-services.mjs): Double M Stables in Dallas
// (street pin) and Lone Star Feed in Fort Worth (town pin), about 30 miles apart.

const DALLAS = { latitude: 32.78, longitude: -96.8 };

test.use({ geolocation: DALLAS, permissions: ["geolocation"] });

test("near me sorts by distance and the radius keeps far listings out", async ({ page }) => {
  await signUpMember(page, "dirnear");
  await page.goto("/businesses");
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page).toHaveURL(/lat=32\.78&lng=-96\.80/);
  await expect(page.getByRole("button", { name: "Near me (on)" })).toBeVisible();

  await page.goto("/businesses?lat=32.78&lng=-96.80&mi=25");
  await expect(page.getByText(/^1 business within 25 miles, nearest first/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Double M Stables/ })).toBeVisible();
  await expect(page.getByText("under 1 mile away")).toBeVisible();
  await expect(page.getByRole("link", { name: /Lone Star Feed/ })).toHaveCount(0);

  await page.goto("/businesses?lat=32.78&lng=-96.80&mi=50");
  await expect(page.getByText(/^2 businesses within 50 miles, nearest first/)).toBeVisible();
  await expect(page.getByText(/miles away \(town centre\)/)).toBeVisible();
});

test("map view loads the pins inside the map box", async ({ page }) => {
  await signUpMember(page, "dirmap");
  await page.goto("/businesses?view=map&lat=32.78&lng=-96.80&mi=50");
  await expect(page.getByRole("region", { name: "Map of businesses" })).toBeVisible();
  // The status line is filled from /api/businesses/map with the box the member is looking at.
  await expect(page.getByText(/^(2 businesses|1 business) on the map here\.$/)).toBeVisible({ timeout: 20_000 });

  // The map points door is members only and checks the box.
  const bad = await page.request.get("/api/businesses/map?s=999&w=0&n=0&e=0");
  expect(bad.status()).toBe(400);
  const ok = await page.request.get("/api/businesses/map?s=30&w=-100&n=35&e=-95");
  expect(ok.status()).toBe(200);
  const j = (await ok.json()) as { points: { slug: string }[]; total: number };
  expect(j.total).toBe(2);
  expect(j.points.map((p) => p.slug).sort()).toEqual(["double-m-stables-abc123", "lone-star-feed-def456"]);
});

test("a listing shows its own map pin and links to businesses near it", async ({ page }) => {
  await signUpMember(page, "dirpin");
  await page.goto("/businesses/double-m-stables-abc123");
  await expect(page.getByRole("region", { name: "Map showing Double M Stables" })).toBeVisible();
  await expect(page.getByText("Pin at the street address")).toBeVisible();
  await page.getByRole("link", { name: "More businesses near here" }).click();
  await expect(page).toHaveURL(/\/businesses\?lat=32\.78&lng=-96\.80&mi=25/);
  await expect(page.getByText(/^1 business within 25 miles/)).toBeVisible();
});

test("Find a pro shows listed businesses next to member pages, nearest first", async ({ page }) => {
  await signUpMember(page, "dirpro");
  await page.goto("/directory?kind=boarding_barn&lat=32.78&lng=-96.80");
  const biz = page.getByRole("region", { name: "From the business directory" });
  await expect(biz.getByText(/1 listed business matches, nearest first/)).toBeVisible();
  await expect(biz.getByRole("link", { name: /Double M Stables/ })).toBeVisible();
  await expect(biz.getByText("under 1 mile away")).toBeVisible();
  // the empty card must not show when listed businesses match (fix 7b2b9d9)
  await expect(page.getByText(/No listed businesses match/)).toHaveCount(0);

  await page.goto("/directory?kind=boarding_barn&state=TX");
  await expect(biz.getByRole("link", { name: /Double M Stables/ })).toBeVisible();
  await biz.getByRole("link", { name: /Double M Stables/ }).click();
  await expect(page.getByRole("heading", { name: "Double M Stables" })).toBeVisible();
});
