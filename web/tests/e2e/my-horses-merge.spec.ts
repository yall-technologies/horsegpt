import { test, expect } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// The same horse added twice: put together, the old link still works, then taken apart.
test.setTimeout(100_000);
test.use({ actionTimeout: 15_000 });

test("put two copies of a horse together, then take them apart", async ({ page }) => {
  const email = await signUpMember(page, "merge");
  const [{ id: me }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  const add = async (name: string, color: string | null) => (await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, color) values ($1, $2, $3) returning id", [me, name, color]))[0].id;
  const kept = await add("Sample Copper Lane", null);
  const copy = await add("Sample Coper Lane", "Sorrel");
  await sql("insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, created_by) values ($1, '2024-05-04', 'Win', 'Sample first win', $2)", [copy, me]);

  await page.goto(`/horses/a-${kept}`, { waitUntil: "networkidle" });
  await page.getByText("More for this horse", { exact: true }).click();
  await page.getByRole("link", { name: "Same horse added twice" }).click();
  await expect(page.getByRole("heading", { name: "Same horse added twice" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Put them together" }).click();
  await expect(pageAlert(page)).toContainText("Pick the other copy first");
  await page.getByLabel("The other copy of Sample Copper Lane").selectOption(copy);
  await page.getByRole("button", { name: "Put them together" }).click();
  await expect(page.getByText("Put together. 1 record moved here.")).toBeVisible({ timeout: 20_000 });
  await checkA11y(page, "horse-merge");
  await page.screenshot({ path: test.info().outputPath("horse-merge.png"), fullPage: true });

  await page.goto(`/horses/a-${copy}?tab=story`);
  await expect(page, "the old link opens the horse that was kept").toHaveURL(new RegExp(`/horses/a-${kept}`));
  await expect(page.getByText("Sorrel", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.goto(`/horses/a-${kept}?tab=story`);
  await expect(page.getByTestId("horse-story")).toContainText("Sample first win");
  await page.goto("/horses");
  await expect(page.getByText("Sample Coper Lane")).toHaveCount(0);

  await page.goto(`/horses/a-${kept}/same`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Take them apart" }).click();
  await expect(page.getByText("Taken apart. The other copy is back on your list.")).toBeVisible({ timeout: 20_000 });
  await page.goto("/horses");
  await expect(page.getByText("Sample Coper Lane").first()).toBeVisible();
  await page.goto(`/horses/a-${copy}?tab=story`);
  await expect(page.getByTestId("horse-story")).toContainText("Sample first win");
});
