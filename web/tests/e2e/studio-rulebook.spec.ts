import { expect, test, type Page } from "@playwright/test";
import { signInAsMember } from "./flows/member";
import { sql } from "./helpers";

async function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  return errors;
}

async function asAdmin(page: Page) {
  await signInAsMember(page);
  const [row] = await sql<{ id: string }>(
    `select id from auth.users where lower(email) = lower($1)`,
    [process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test"],
  );
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [row.id]);
  return row.id;
}

test("studio rulebook sends a signed-out visitor to sign-in", async ({ page }) => {
  await page.goto("/studio/rulebook");
  await expect(page).toHaveURL(/sign-in/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("admin rulebook screens review orgs, links, changes and settings", async ({ page }) => {
  const errors = await watchErrors(page);
  const userId = await asAdmin(page);
  try {
    await page.goto("/studio/rulebook");
    await expect(page.getByRole("heading", { name: "Rulebook" })).toBeVisible();
    await expect(page.getByTestId("rulebook-orgs")).toContainText("WPRA");
    await expect(page.getByTestId("rulebook-orgs")).toContainText("PRCA");
    await expect(page.getByTestId("rulebook-orgs")).toContainText("BFA");
    await expect(page.getByTestId("rulebook-orgs")).toContainText("BBR");
    await expect(page.getByTestId("rulebook-orgs")).toContainText("USTRC");
    await expect(page.getByTestId("rulebook-orgs")).toContainText("WSTR");
    await expect(page.getByTestId("rulebook-suggested-orgs")).toContainText("Cedar Draw Productions");
    await expect(page.getByTestId("rulebook-suggested-links")).toContainText("Cedar Draw Spring Barrel Bash");
    await expect(page.getByTestId("rulebook-changes")).toContainText("WPRA rule book page text changed");
    await expect(page.getByTestId("rulebook-rules")).toContainText("WPRA Pro Elite nomination fee");
    await expect(page.getByTestId("rulebook-settings")).toContainText("watch.every_days");

    const orgCard = page.getByTestId("rulebook-suggested-orgs").locator("li").filter({ hasText: "Cedar Draw Productions" });
    await orgCard.getByLabel("Reason (saved in the audit log)").first().fill("Confirm the suggested producer from the event mention.");
    await orgCard.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByTestId("rulebook-orgs")).toContainText("Cedar Draw Productions");
    await expect(page.getByText("No suggested organizations waiting.")).toBeVisible();

    const changeCard = page.getByTestId("rulebook-changes").locator("li").first();
    await changeCard.getByLabel("Reason (saved in the audit log)").fill("Reviewed the weekly WPRA rule page change.");
    await changeCard.getByRole("button", { name: "Mark reviewed" }).click();
    await expect(page.getByText("No rule changes waiting.")).toBeVisible();
    expect(errors, errors.join("\n")).toEqual([]);
  } finally {
    await sql(`delete from horsegpt.admins where user_id = $1`, [userId]);
    await sql(`update horsegpt.rulebook_orgs set status = 'suggested', updated_by = 'seed' where name = 'Cedar Draw Productions'`);
    await sql(`update horsegpt.rulebook_changes set reviewed_by = null, reviewed_at = null where kind = 'rule page changed'`);
  }
});
