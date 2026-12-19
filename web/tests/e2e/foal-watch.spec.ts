import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Foal watch: a mare bred about 330 days ago shows on /breeding/watch; log signs (one tap, then the detailed form
// with milk calcium 300 ppm), see "likely within 24-72 hours", set night checks, open her timeline. Phone and laptop.

const daysAgo = (n: number) => {
  const d = new Date(Date.now() - n * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
};

async function seedBredMare(email: string, name = "Sample Lacey") {
  const [mare] = await sql<{ id: string; owner: string }>(
    `insert into horsegpt.animals (owner_id, name, sex, breed, color, foal_year)
     select u.id, $2, 'mare', 'Quarter Horse', 'Sorrel', 2012 from auth.users u where u.email = $1 returning id, owner_id as owner`, [email, name]);
  const [b] = await sql<{ id: string }>(
    `insert into horsegpt.breedings (season_year, mare_animal_id, mare_name, stallion_name, method, bred_dates, status, created_by)
     values ($1, $2, $3, 'SAMPLE LONE CREEK', 'live_cover', array[$4::date], 'in_foal', $5) returning id`,
    [Number(daysAgo(330).slice(0, 4)), mare.id, name, daysAgo(330), mare.owner]);
  return { mareId: mare.id, breedingId: b.id };
}

async function openSection(page: Page, summary: RegExp | string) {
  await page.locator("summary", { hasText: summary }).first().click();
}

test("foal watch: see the mare, log signs, read how close she is, set night checks, open her timeline", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await signUpMember(page, "foalwatch");

  // Empty first: plain words and a way to start.
  await page.goto("/breeding/watch");
  await expect(page.getByRole("heading", { name: "Foal watch", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No mares on foal watch right now" })).toBeVisible();
  await checkA11y(page, "foal-watch-empty");

  const { mareId, breedingId } = await seedBredMare(email);

  // The board links to it with a count.
  await page.goto("/breeding");
  await expect(page.getByRole("link", { name: /Foal watch.*1 mare on watch now/ })).toBeVisible();
  await page.getByRole("link", { name: /Foal watch/ }).first().click();
  await expect(page).toHaveURL(/\/breeding\/watch/);

  // She's on watch, nothing logged yet.
  await expect(page.getByRole("heading", { name: "On watch (1)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sample Lacey", level: 3 })).toBeVisible();
  await expect(page.getByText(/Day 330/)).toBeVisible();
  await expect(page.getByText("Not close yet", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("none yet")).toBeVisible();
  await expect(page.getByText(/Call your vet if: a red bag/)).toBeVisible();
  await checkA11y(page, "foal-watch-before");

  // One tap: waxed.
  await page.getByRole("button", { name: "Waxed", exact: true }).click();
  await expect(page.getByText(/Teats waxed\. Logged just now\./)).toBeVisible();
  await expect(page.getByText("Getting close: check every few hours")).toBeVisible();

  // Detailed form: calcium 300 ppm.
  await openSection(page, "Log signs with details");
  await page.getByLabel("Udder", { exact: true }).selectOption("full");
  await page.getByLabel("Milk calcium or hardness strip (ppm)").fill("300");
  await page.getByRole("button", { name: "Save signs" }).click();
  await expect(page.getByText(/Likely within 24-72 hours: check often, stay close/).first()).toBeVisible();
  await expect(page.getByText(/Milk calcium 300 ppm is over 200/)).toBeVisible();
  await expect(page.locator("p", { hasText: "Last sign logged:" })).toContainText(/calcium 300 ppm/i);

  // Night checks.
  await openSection(page, /Night checks/);
  await page.getByLabel("Check her every").selectOption("2");
  await page.getByLabel("Barn camera link (optional)").fill("https://camera.example.com/barn");
  await page.getByRole("button", { name: "Save night checks" }).click();
  await expect(page.getByText("Checking every 2 hours.")).toBeVisible();
  await expect(page.getByText(/Next check about \d{1,2}:\d{2}\s?(AM|PM)/)).toBeVisible();
  const cam = page.getByRole("link", { name: /Open the barn camera/ });
  await expect(cam).toHaveAttribute("target", "_blank");
  await expect(cam).toHaveAttribute("href", "https://camera.example.com/barn");
  await checkA11y(page, "foal-watch-after");

  // Real rows behind it.
  const recs = await sql<{ details: Record<string, unknown> }>(
    `select details from horsegpt.care_records where area_code = 'breeding' and kind = 'foal_watch_sign' and animal_id = $1 order by created_at`, [mareId]);
  expect(recs.length).toBe(3);
  expect(recs.some((r) => r.details.calcium_ppm === 300)).toBe(true);
  expect(recs.some((r) => r.details.check_every_hours === 2)).toBe(true);

  // Her timeline, and back.
  await page.getByRole("link", { name: "Open her timeline" }).click();
  await expect(page).toHaveURL(new RegExp(`/breeding/${breedingId}`));
  await expect(page.getByRole("heading", { name: "Sample Lacey × SAMPLE LONE CREEK" })).toBeVisible();
  await expect(page.getByText(/Foal watch: udder full/i).first()).toBeVisible();
  await page.getByRole("link", { name: /Foal watch: log signs and night checks/ }).click();
  await expect(page).toHaveURL(/\/breeding\/watch/);
});
