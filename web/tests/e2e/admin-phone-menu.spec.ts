import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER, checkA11y } from "./flows/member";
import { sql } from "./helpers";

// On a phone the admin menu starts shut, so the page shows first. On a laptop it always sits beside the page.
test("an admin page shows before its menu on a phone", async ({ page, isMobile }) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  try {
    await page.goto("/studio/roadmap");
    const title = page.getByRole("heading", { level: 1 }).last();
    const sections = page.getByRole("navigation", { name: "Admin Studio sections" });
    await expect(title).toBeInViewport();
    if (!isMobile) return await expect(sections).toBeVisible();
    await expect(sections).toBeHidden();
    await checkA11y(page, "admin page with the menu shut");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await sections.getByRole("link", { name: "Pathways", exact: true }).click();
    await expect(page).toHaveURL(/pathways/);
    await expect(sections).toBeHidden();
  } finally {
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
