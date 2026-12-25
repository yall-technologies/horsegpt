import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER, checkA11y } from "./flows/member";
import { sql } from "./helpers";

// Flow: an admin changes which words load an AI tool, without a code change.
test("an admin changes what loads an AI tool", async ({ page }) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  const [before] = await sql<{ words: string[] }>("select words from horsegpt.ai_tool_registry where tool_key = 'add_reminder'");
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  try {
    await page.goto("/studio/tools");
    await expect(page.getByText("search_knowledge · read · On · Every question")).toBeVisible();
    const tool = page.locator("section").filter({ hasText: "add_reminder · safe_write" });
    await tool.getByText("Change what loads it").click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)).toBeLessThanOrEqual(0);
    await checkA11y(page, "studio ai tools");
    await tool.getByLabel("Words that load it").fill([...before.words, "nudge"].join(", "));
    const form = tool.locator("form").filter({ hasText: "Words that load it" });
    await form.locator("textarea[name=reason]").fill("Members say nudge for a reminder");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(tool.getByText("AI tool saved.")).toBeVisible();
    const [after] = await sql<{ words: string[] }>("select words from horsegpt.ai_tool_registry where tool_key = 'add_reminder'");
    expect(after.words).toContain("nudge");
  } finally {
    await sql("update horsegpt.ai_tool_registry set words = $1 where tool_key = 'add_reminder'", [before.words]);
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
