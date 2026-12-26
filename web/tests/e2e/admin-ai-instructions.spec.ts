import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER, checkA11y } from "./flows/member";
import { sql } from "./helpers";

// Flow: an admin changes what the AI is told, can't drop a place the app fills in, and goes back to the version before.
test("an admin changes an AI instruction and goes back", async ({ page }, info) => {
  const key = "chat.check_missing";
  const active = async () => (await sql<{ body: string }>("select body from horsegpt.prompts where key = $1 and active", [key]))[0]?.body;
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  const first = await active();
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  try {
    await page.goto("/admin/settings", { waitUntil: "networkidle" }); // a tap before the page is ready is lost
    const item = page.getByRole("region", { name: "AI instructions" }).locator("li").filter({ hasText: key });
    await item.getByText(key).click();
    await expect(item.getByLabel("What the AI is told")).toBeVisible();
    await item.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/shots/ai-instructions-${info.project.name}.png` });
    await checkA11y(page, "admin ai instructions");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)).toBeLessThanOrEqual(0);
    await item.getByLabel("What the AI is told").fill("The software missed some.");
    await item.getByLabel(/^Reason/).fill("Shorter words for this one");
    await item.getByRole("button", { name: "Save" }).click();
    await expect(item.getByText("Keep {{items}}, {{not_found}} in the text: the app fills it in.")).toBeVisible();
    await item.getByLabel("What the AI is told").fill("The software missed: {{items}}. If no source has it, write {{not_found}}.");
    await item.getByRole("button", { name: "Save" }).click();
    await expect.poll(active).toBe("The software missed: {{items}}. If no source has it, write {{not_found}}.");
    await page.reload({ waitUntil: "networkidle" });
    await item.getByText(key).click();
    await item.getByLabel(/^Reason/).fill("The longer words worked better");
    await item.getByRole("button", { name: /^Go back to version/ }).click();
    await item.getByRole("button", { name: "Tap again to go back" }).click();
    await expect.poll(active).toBe(first);
  } finally {
    await sql("delete from horsegpt.prompts where key = $1 and version > 1", [key]);
    await sql("update horsegpt.prompts set active = true where key = $1", [key]);
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
