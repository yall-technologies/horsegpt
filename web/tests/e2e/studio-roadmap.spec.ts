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

test("studio roadmap sends a signed-out visitor to sign-in", async ({ page }) => {
  await page.goto("/studio/roadmap");
  await expect(page).toHaveURL(/sign-in/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("admin roadmap overview and phase tabs switch without errors", async ({ page }) => {
  const errors = await watchErrors(page);
  const userId = await asAdmin(page);
  try {
    await page.goto("/studio/roadmap");
    await expect(page.getByRole("heading", { name: "Build Tracker and Roadmap" })).toBeVisible();
    const tabs = page.getByRole("tablist", { name: "Roadmap and phase tabs" });
    await expect(tabs).toBeVisible();
    await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toBeVisible();
    const phaseTabs = tabs.getByRole("tab").filter({ hasNotText: "Overview" });
    const count = await phaseTabs.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i += 1) {
      const tab = phaseTabs.nth(i);
      const label = (await tab.textContent()) ?? "";
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(page).toHaveURL(/tab=/);
      await expect(page.getByRole("tabpanel")).toBeVisible();
      await expect(page.getByText(/items in phase/)).toBeVisible();
      expect(label.length).toBeGreaterThan(0);
    }
    await page.getByRole("tab", { name: "Overview" }).click();
    await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    await page.goto("/studio/roadmap?tab=P0");
    await expect(page.getByRole("tab", { name: "Phase P0" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "Phase P0" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { selected: true })).not.toHaveAttribute("id", "roadmap-tab-P0");
    expect(errors, errors.join("\n")).toEqual([]);
  } finally {
    await sql(`delete from horsegpt.admins where user_id = $1`, [userId]);
  }
});
