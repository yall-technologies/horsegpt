import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

// My Horses W12 on a made-up "TEST" horse: the Pedigree tab (empty, then with a sire and dam) and the Photos and
// video tab (empty, add a photo, make it the cover).
test("Pedigree and Photos tabs", async ({ page }) => {
  const email = await signUpMember(page, "tabs");
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name) select id, 'TEST Tabs Mare' from auth.users where email = $1 returning id`, [email]);

  await page.goto(`/horses/a-${h.id}?tab=pedigree`);
  await expect(page.getByRole("heading", { name: "No sire or dam yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pick sire" })).toBeVisible();
  await checkA11y(page, "horse-pedigree-empty");
  await sql(`update horsegpt.animals set sire = 'TEST Tabs Sire', dam = 'TEST Tabs Dam' where id = $1`, [h.id]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Female family" })).toBeVisible();
  await expect(page.getByText("TEST Tabs Dam").first()).toBeVisible();

  await page.goto(`/horses/a-${h.id}?tab=photos`);
  await expect(page.getByRole("heading", { name: "No photos yet" })).toBeVisible();
  await checkA11y(page, "horse-photos-empty");
  await page.getByLabel("Photo or video").setInputFiles({ name: "test-mare.png", mimeType: "image/png", buffer: PNG });
  const grid = page.getByRole("list", { name: "Photos and video of TEST Tabs Mare" });
  await expect(grid.getByRole("listitem")).toHaveCount(1);
  await grid.getByRole("button", { name: "Make this the cover photo" }).click();
  await expect(grid.getByText("Cover photo")).toBeVisible();
  await checkA11y(page, "horse-photos");
});
