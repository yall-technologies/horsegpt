import { test, expect, type Page } from "@playwright/test";
import { SEED_TEEN } from "../fixtures/seed-parent";
import { sql } from "./helpers";

async function signInAsTeen(page: Page) {
  await page.goto("/sign-in?next=/profiles/new?kind=farm&method=email");
  await page.getByLabel("Email").fill(SEED_TEEN.email);
  await page.getByLabel("Password").fill(SEED_TEEN.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/sign-in/);
}

// A page made by a member aged 13 to 17 shows its name, but the link to it never does.
test("a teen's farm page has a random link, also after a new name, and the named link opens nothing", async ({ page }) => {
  await signInAsTeen(page);

  const random = /\/profiles\/page-[0-9a-f]{12}$/;
  const stamp = Date.now().toString(36);
  await page.goto("/profiles/new?kind=farm");
  await page.getByLabel("Name", { exact: true }).fill(`Testa Sample ${stamp}`);
  await page.getByRole("button", { name: "Make page" }).click();
  await expect(page).toHaveURL(random);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Testa Sample ${stamp}`);
  const link = page.url();

  await page.goto(`${link}/edit`);
  await page.getByLabel("Name", { exact: true }).fill(`Testa Newname ${stamp}`);
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page).toHaveURL(link);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Testa Newname ${stamp}`);

  await page.goto(`/profiles/testa-sample-${stamp}`);
  await expect(page.getByText(`Testa Newname ${stamp}`)).toHaveCount(0);

  // A page from before the rule: its named link turns random the next time it's saved.
  const slug = link.split("/").pop();
  await sql("alter table horsegpt.profiles disable trigger zz_teen_link");
  await sql("update horsegpt.profiles set slug = $1 where slug = $2", [`testa-old-${stamp}`, slug]);
  await sql("alter table horsegpt.profiles enable trigger zz_teen_link");
  await page.goto(`/profiles/testa-old-${stamp}/edit`);
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page).toHaveURL(random);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Testa Newname ${stamp}`);
});

test("a teen's course and both ways of adding a lesson give random links", async ({ page }) => {
  await signInAsTeen(page);
  const stamp = Date.now().toString(36);
  await page.goto("/learn/new?kind=course");
  await page.getByLabel("Course name").fill(`Testa Sample teaches ${stamp}`);
  await page.getByLabel("Lesson name").fill(`Testa Sample first ${stamp}`);
  await page.getByLabel("Lesson text").fill("Walk, then trot.");
  await page.getByRole("button", { name: "Save course" }).click();
  await expect(page).toHaveURL(/\/learn\/courses\/course-[0-9a-f]{12}$/);
  const course = page.url();
  await expect(page.locator(`a[href*="testa-sample"]`)).toHaveCount(0);
  await expect(page.locator(`a[href*="/lesson-"]`).first()).toBeVisible();

  await page.locator("summary", { hasText: "Add a lesson" }).click();
  await page.getByLabel("Lesson name").fill(`Testa Sample second ${stamp}`);
  await page.getByLabel("Lesson text").fill("Trot, then lope.");
  await page.getByRole("button", { name: "Add lesson" }).click();
  await expect(page).toHaveURL(/\/learn\/courses\/course-[0-9a-f]{12}\/lesson-[0-9a-f]{12}$/);
  expect(page.url().startsWith(course)).toBe(true);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Testa Sample second ${stamp}`);
});
