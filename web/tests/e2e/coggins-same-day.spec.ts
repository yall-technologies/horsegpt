import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Two Coggins for the same test day, one positive and one negative. The horse must not count as ready, whichever was saved last,
// and the member is told on the screen and by a notice. All data here is made up.
const form = (page: Page) => page.getByRole("form", { name: "Check the Coggins and save" });
async function type(page: Page, result: "negative" | "positive") {
  await page.getByRole("button", { name: /^Type (it instead|another paper)$/ }).click();
  await form(page).getByLabel("Test date (blood drawn)").fill("2026-11-02");
  await form(page).getByLabel("Result").selectOption(result);
  await form(page).getByRole("button", { name: "Save Coggins" }).click();
}

test("a negative saved after a positive for the same day doesn't make the horse ready, and the member is told", async ({ page }) => {
  test.setTimeout(90_000);
  const email = await signUpMember(page, "sameday");
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, sex) select id, 'TEST Same Day', 'gelding' from auth.users where email = $1 returning id", [email]);
  await page.goto(`/health/coggins?horse=${id}`);
  await type(page, "positive");
  await expect(form(page).getByRole("status")).toContainText("POSITIVE", { timeout: 20_000 });
  await type(page, "negative");
  const said = form(page).getByRole("status");
  await expect(said).toContainText("doesn't count as ready", { timeout: 20_000 });
  await expect(said).toContainText("reads POSITIVE");
  await expect(said).toHaveClass(/bg-error-soft/);
  await checkA11y(page, "coggins that disagree");
  await page.goto(`/health/papers/${id}`);
  await expect(page.getByText("Positive", { exact: false }).first()).toBeVisible();
  await page.goto("/notifications");
  await expect(page.getByText("TEST Same Day's Coggins papers don't agree").first()).toBeVisible();
  const [{ good }] = await sql<{ good: string | null }>("select horsegpt.coggins_standing($1) good", [id]);
  expect(good).toBeNull();
});
