import { expect, test } from "@playwright/test";
import { ADMIN_HOST } from "../../src/core/hosts";
import { signInAsMember, SEED_MEMBER, checkA11y } from "./flows/member";
import { sql } from "./helpers";

// The other admin tests run on localhost, where the admin site's address rules are off.
// This one opens the test server under the real admin name, so those rules are on.
const executablePath = process.env.PW_EXECUTABLE_PATH || process.env.CHROME || undefined;
test.use({ launchOptions: { args: [`--host-resolver-rules=MAP ${ADMIN_HOST} 127.0.0.1`], executablePath } });

test("an admin opens Live Numbers from the menu on the admin site", async ({ page, baseURL }) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  try {
    const site = new URL("/", baseURL);
    const signedIn = await page.context().cookies(site.origin);
    site.hostname = ADMIN_HOST;
    await page.context().addCookies(signedIn.map(({ name, value }) => ({ name, value, url: site.origin })));

    await page.goto(new URL("/admin", site).href);
    const link = page.getByRole("link", { name: "Live Numbers", exact: true, includeHidden: true }).first();
    await expect(link).toHaveAttribute("href", "/admin/command-center");
    const numbers = page.waitForResponse((r) => r.url().endsWith("/api/admin/command-center"));
    await page.goto(new URL("/admin/command-center", site).href);
    expect((await numbers).status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/live numbers/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)).toBeLessThanOrEqual(0);
    const button = (await page.getByRole("link", { name: "Admin overview" }).boundingBox())!;
    expect(button.x + button.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await checkA11y(page, "live numbers on the admin site");
  } finally {
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
