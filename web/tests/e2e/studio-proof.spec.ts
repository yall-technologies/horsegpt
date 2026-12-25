import { expect, test, type Page } from "@playwright/test";
import { signInAsMember } from "./flows/member";
import { sql } from "./helpers";

const PAGES = [
  { path: "/studio/proof", heading: "Process proof" },
  { path: "/studio/builder", heading: "Continuous builder" },
  { path: "/studio/registry", heading: "Edit registry" },
] as const;

async function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  return errors;
}

async function tapHeight(page: Page, name: string) {
  const box = page.getByRole("link", { name }).or(page.getByRole("button", { name }));
  await expect(box.first()).toBeVisible();
  const size = await box.first().boundingBox();
  expect(size?.height ?? 0).toBeGreaterThanOrEqual(48);
}

test("studio proof, builder and registry send a signed-out visitor to sign-in", async ({ page }) => {
  for (const path of ["/studio/proof", "/studio/builder", "/studio/registry", "/studio/asks"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/sign-in/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  }
});

test("signed-in admin can open proof, builder and registry with 48px controls", async ({ page, isMobile }) => {
  const errors = await watchErrors(page);
  await signInAsMember(page);
  const [row] = await sql<{ id: string }>(
    `select id from auth.users where lower(email) = lower($1)`,
    [process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test"],
  );
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [row.id]);
  try {
    for (const place of PAGES) {
      await page.goto(place.path);
      await expect(page.getByRole("heading", { name: place.heading })).toBeVisible();
      // On a phone the menu starts shut, so an admin opens it first.
      if (isMobile) await page.getByRole("button", { name: "Menu", exact: true }).click();
      await expect(page.getByRole("navigation", { name: "Admin Studio sections" })).toBeVisible();
      await tapHeight(page, "Proof");
      await tapHeight(page, "Builder");
      await tapHeight(page, "Registry");
      await tapHeight(page, "Sign out");
    }
    await page.goto("/studio/registry");
    await tapHeight(page, "Save edit id");
    const field = page.getByLabel("Feature id");
    const size = await field.boundingBox();
    expect(size?.height ?? 0).toBeGreaterThanOrEqual(48);
    expect(errors, errors.join("\n")).toEqual([]);
  } finally {
    await sql(`delete from horsegpt.admins where user_id = $1`, [row.id]);
  }
});
