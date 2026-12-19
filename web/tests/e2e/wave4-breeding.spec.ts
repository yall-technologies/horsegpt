import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Wave 4, breeding. Flow 255 "Track a breeding / pregnancy": board -> track a breeding -> timeline -> pregnancy
// check -> due countdown on the board -> record foaling -> foal milestones. Runs on phone and laptop against a real
// local Supabase with every migration. The mare is seeded straight into horsegpt.animals for the new member.

const daysAgo = (n: number) => {
  const d = new Date(Date.now() - n * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
};

async function seedMare(email: string, name = "Sample Lacey") {
  const [row] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, sex, breed, color, foal_year)
     select u.id, $2, 'mare', 'Quarter Horse', 'Sorrel', 2012 from auth.users u where u.email = $1 returning id`, [email, name]);
  return row.id;
}

async function openSection(page: Page, summary: RegExp | string) {
  await page.locator("summary", { hasText: summary }).first().click();
}

test("track a breeding: new breeding, pregnancy check, due countdown, foaling, foal milestones", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await signUpMember(page, "breeder");
  const mareId = await seedMare(email);

  // Board, empty: one clear next step.
  await page.goto("/breeding");
  await expect(page.getByRole("heading", { name: "Breeding", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No breedings tracked yet" })).toBeVisible();
  await checkA11y(page, "breeding-board-empty");

  // Track a breeding: mare from my horses, stallion typed, method, bred date 16 days ago.
  await page.getByRole("link", { name: "Track a breeding" }).first().click();
  await expect(page).toHaveURL(/\/breeding\/new/);
  await expect(page.getByLabel("Mare", { exact: true })).toHaveValue(mareId);
  await checkA11y(page, "breeding-new");
  await page.getByLabel("Or type his name").fill("SAMPLE LONE CREEK");
  await page.getByText("Fresh cooled", { exact: true }).click();
  await page.getByLabel("Bred on").fill(daysAgo(16));
  await page.getByRole("button", { name: "Start tracking" }).click();
  await expect(page).toHaveURL(/\/breeding\/[0-9a-f-]{36}\?new=1/);
  const breedingId = page.url().match(/breeding\/([0-9a-f-]{36})/)![1];

  // Timeline: countdown and the 14-day check, logged in one tap.
  await expect(page.getByRole("heading", { name: "Sample Lacey × SAMPLE LONE CREEK" })).toBeVisible();
  await expect(page.getByText(/\d+ days to go/)).toBeVisible();
  await expect(page.getByText("14-day ultrasound").first()).toBeVisible();
  await checkA11y(page, "breeding-timeline-bred");
  await page.getByRole("button", { name: "In foal", exact: true }).click();
  await expect(page.getByText(/In foal, today\./)).toBeVisible();
  await expect(page.getByText("In foal", { exact: true }).first()).toBeVisible();

  // Board: due countdown and what's next.
  await page.goto("/breeding");
  await expect(page.getByRole("heading", { name: "Coming up first" })).toBeVisible();
  await expect(page.getByText(/\d+ days to go/).first()).toBeVisible();
  await checkA11y(page, "breeding-board");

  // Record foaling (a test can't wait 340 days: foaling is recorded from the timeline form).
  await page.goto(`/breeding/${breedingId}`);
  await openSection(page, "Record foaling");
  await page.getByLabel("Filly or colt").selectOption("filly");
  await page.getByLabel("Color (optional)").fill("Bay");
  await page.getByLabel("Foal's name (optional)").fill("Sample Filly");
  await page.getByRole("button", { name: "Save foaling" }).click();
  await expect(page.getByText(/Welcome, Sample Filly!/)).toBeVisible();

  // Foal milestones: IgG test.
  await expect(page.getByRole("heading", { name: "Foal milestones and growth" })).toBeVisible();
  await checkA11y(page, "breeding-timeline-foaled");
  await page.getByLabel("What", { exact: true }).selectOption("igg");
  await page.getByLabel("IgG (mg/dL)").fill("950");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("IgG test saved.")).toBeVisible();

  // Real rows behind it.
  const [b] = await sql<{ status: string; foal_sex: string; foal_animal_id: string | null; checked_on: string | null }>(
    `select status, foal_sex, foal_animal_id, checked_on from horsegpt.breedings where id = $1`, [breedingId]);
  expect(b.status).toBe("foaled");
  expect(b.foal_sex).toBe("filly");
  expect(b.foal_animal_id).not.toBeNull();
  const kinds = (await sql<{ kind: string }>(
    `select kind from horsegpt.care_records where area_code = 'breeding' and details ->> 'breeding_id' = $1 order by created_at`, [breedingId])).map((r) => r.kind);
  expect(kinds).toEqual(expect.arrayContaining(["breeding", "ultrasound", "foaling", "foal_check"]));
  const events = await sql<{ kind: string }>(`select kind from horsegpt.calendar_events where source_table = 'breedings' and source_id = $1`, [breedingId]);
  expect(events.map((e) => e.kind)).toEqual(expect.arrayContaining(["due", "foal_watch", "milestone"]));
});

test("breeding tools: plan a cross and the foal color calculator", async ({ page }) => {
  await signUpMember(page, "planner");
  await page.goto("/breeding/plan");
  await expect(page.getByRole("heading", { name: "Plan a cross" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pick a mare and a stallion" })).toBeVisible();
  await checkA11y(page, "breeding-plan");
  // Registry stand-in: two horses with pedigrees.
  await page.goto("/breeding/plan?m=r:5447175&mn=SAMPLE%20BRISK%20ARROW&s=r:39616&sn=SAMPLE%20DUSTY%20ECHO");
  await expect(page.getByText("Foal's inbreeding (Wright)")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pedigrees side by side" })).toBeVisible();
  await checkA11y(page, "breeding-plan-cross");
  await page.getByRole("button", { name: "Save to my plans" }).click();
  await expect(page.getByText("Cross saved to your plans.")).toBeVisible();

  await page.goto("/breeding/color?sire=palomino&dam=palomino");
  await expect(page.getByRole("heading", { name: "The foal could be" })).toBeVisible();
  const results = page.locator("#res-h ~ ul");
  await expect(results).toContainText("Palomino");
  await expect(results).toContainText("50%");
  await expect(results).toContainText("Cremello");
  await checkA11y(page, "breeding-color");
});

test("breeding link: a prefilled link starts tracking, then 'Undo this record' takes it back", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await signUpMember(page, "breedlink");
  const mareId = await seedMare(email, "Sample Link Mare");
  const bredOn = daysAgo(10);

  // "bred Sample Link Mare to SAMPLE LONE CREEK on <date>" in the Marketplace box lands here with everything filled in.
  await page.goto(`/breeding/new?mare=${mareId}&stallion=${encodeURIComponent("SAMPLE LONE CREEK")}&date=${bredOn}`);
  await expect(page.getByRole("heading", { level: 1, name: "Track a breeding" })).toBeVisible();
  await expect(page.getByLabel("Mare", { exact: true })).toHaveValue(mareId);
  await expect(page.getByLabel("Or type his name")).toHaveValue("SAMPLE LONE CREEK");
  await expect(page.getByLabel("Bred on")).toHaveValue(bredOn);
  await checkA11y(page, "breeding-new-prefilled");
  await page.getByText("Fresh cooled", { exact: true }).click();
  await page.getByRole("button", { name: "Start tracking" }).click();

  // Timeline, with the one-tap way back.
  await expect(page).toHaveURL(/\/breeding\/[0-9a-f-]{36}\?new=1/);
  const breedingId = page.url().match(/breeding\/([0-9a-f-]{36})/)![1];
  await expect(page.getByRole("heading", { name: "Sample Link Mare × SAMPLE LONE CREEK" })).toBeVisible();
  await expect(page.getByText("Tracking started.")).toBeVisible();
  await expect(page.getByText(/\d+ days to go/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo this record" })).toBeVisible();
  await checkA11y(page, "breeding-link-timeline");
  const [saved] = await sql<{ status: string; mare_animal_id: string; stallion_name: string | null; bred_dates: string }>(
    `select status, mare_animal_id, stallion_name, bred_dates::text from horsegpt.breedings where id = $1`, [breedingId]);
  expect(saved).toMatchObject({ status: "bred", mare_animal_id: mareId, stallion_name: "SAMPLE LONE CREEK" });
  expect(saved.bred_dates).toContain(bredOn);
  const openChecks = () => sql<{ n: string }>(
    `select count(*) n from horsegpt.calendar_events where source_table = 'breedings' and source_id = $1 and status = 'open' and kind in ('due', 'foal_watch', 'check')`, [breedingId]);
  expect(Number((await openChecks())[0].n)).toBeGreaterThan(0);

  // Undo: the record stays but is cancelled, the countdown and the undo bar go away.
  await page.getByRole("button", { name: "Undo this record" }).click();
  await expect(page.getByText("Cancelled", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo this record" })).toHaveCount(0);
  await expect(page.getByText(/\d+ days to go/)).toHaveCount(0);
  const [undone] = await sql<{ status: string }>(`select status from horsegpt.breedings where id = $1`, [breedingId]);
  expect(undone.status).toBe("cancelled");
  expect(Number((await openChecks())[0].n)).toBe(0); // the checks come off the calendar
  await checkA11y(page, "breeding-link-undone");
});
