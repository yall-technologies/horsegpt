import { randomUUID } from "node:crypto";
import { test, expect, checkA11y } from "./flows/member";
import { sql } from "./helpers";

// Flow: a post that can't be saved says why and keeps what was typed; lost signal does the same. Then it posts once.
test("a post that didn't save keeps the words, then posts", async ({ page }) => {
  const body = `Sample post ${randomUUID()}`;
  await page.goto("/corral/new");
  await page.getByLabel("Post", { exact: true }).fill(body);
  await page.getByLabel("Media").selectOption("photo");
  await page.evaluate((id) => {
    const tag = Object.assign(document.createElement("input"), { type: "hidden", name: "tagged_entity_uuids", value: id });
    document.querySelector("#body")?.closest("form")?.append(tag);
  }, randomUUID());
  try {
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.getByText("One of the tags can't be used.")).toBeVisible();
    await expect(page.getByLabel("Post", { exact: true })).toHaveValue(body);
    await expect(page.getByLabel("Media")).toHaveValue("photo");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)).toBeLessThanOrEqual(0);
    await checkA11y(page, "new corral post, not saved");
    await page.evaluate(() => document.querySelector("input[name=tagged_entity_uuids]")?.remove());
    await page.context().setOffline(true);
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.getByText("No signal. Your post wasn't shared.")).toBeVisible();
    await expect(page.getByLabel("Post", { exact: true })).toHaveValue(body);
    await page.context().setOffline(false);
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page).toHaveURL(/\/corral$/);
    expect(await sql("select 1 from horsegpt.corral_posts where body = $1", [body])).toHaveLength(1);
  } finally {
    await sql("delete from horsegpt.corral_posts where body = $1", [body]);
  }
});
