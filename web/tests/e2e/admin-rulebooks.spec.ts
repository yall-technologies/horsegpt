import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER, checkA11y } from "./flows/member";
import { sql } from "./helpers";

// Flow: an admin opens "Add a rulebook". A wrong address is refused in plain words, what was typed stays, and nothing is saved.
// (Reading a real book needs the association's own site, so that part is tried by hand and in the unit tests.)
test("an admin can't add a rulebook from a wrong address, and a held book can be replaced", async ({ page }, info) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  const [held] = await sql<{ id: string }>(
    "insert into horsegpt.knowledge_sources (title, organization, publisher, year, url, kind, added_by) values ('ZQRA Rule Book 2025', 'ZQRA', 'ZQRA Test Association', 2025, 'https://example.test/2025.pdf', 'rulebook', null) returning id");
  const books = async () => Number((await sql<{ n: string }>("select count(*) as n from horsegpt.knowledge_sources"))[0].n);
  const before = await books();
  try {
    await page.goto("/admin/knowledge", { waitUntil: "networkidle" });
    await page.getByText("Add a rulebook").click();
    await page.getByLabel("Address of the PDF").fill("https://localhost/rules.pdf");
    await page.getByLabel("Name of the book").fill("ZQRA Rule Book 2026");
    await page.getByLabel("Association, short").fill("ZQRA");
    await page.getByLabel("Association, full name").fill("ZQRA Test Association");
    await page.getByLabel("Year").fill("2026");
    await page.getByLabel("Takes the place of").selectOption({ label: "ZQRA Rule Book 2025" });
    await page.getByLabel(/^Reason/).fill("The new edition is out");
    await checkA11y(page, "admin add a rulebook");
    await page.screenshot({ path: `test-results/shots/admin-rulebooks-${info.project.name}.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Read and add" }).click();
    await expect(page.getByText("That address points inside a private network.")).toBeVisible();
    await expect(page.getByLabel("Name of the book")).toHaveValue("ZQRA Rule Book 2026");
    expect(await books()).toBe(before);
  } finally {
    await sql("delete from horsegpt.knowledge_sources where id = $1", [held.id]);
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
