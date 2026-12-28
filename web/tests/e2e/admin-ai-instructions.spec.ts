import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { decide, fits, HELPER, ON_ADMIN_SITE, openAdminAs, OWNER, staffGoHome } from "./admin-people";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

const KEY = "chat.check_missing";
const NAME = "Answer check: names and numbers not found";
const RULE = `/admin/settings?rule=${encodeURIComponent(`prompt:${KEY}`)}`;
const SHORTER = "The software missed: {{items}}. If no source has it, write {{not_found}}.";
const active = async () => (await sql<{ body: string }>("select body from horsegpt.prompts where key = $1 and active", [KEY]))[0]?.body;

// Flow: the Owner changes what the AI is told, can't drop a place the app fills in, and puts the older words back.
test("the Owner changes an AI instruction and puts the older one back", async ({ browser }, info) => {
  const first = await active();
  const page = await openAdminAs(browser, OWNER, RULE);
  try {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAME);
    const now = page.getByRole("region", { name: "Change it now", exact: true });
    await expect(now.getByText("Keep {{items}}, {{not_found}}: the app fills it in.")).toBeVisible();
    await page.screenshot({ path: `test-results/shots/ai-instructions-${info.project.name}.png` });
    await checkA11y(page, "one AI instruction");
    await fits(page);
    await now.getByLabel(NAME).fill("The software missed some.");
    await decide(now, "Save", undefined, "Shorter words for this one");
    await expect(now.getByRole("alert")).toContainText("keep {{items}}");
    expect(await active()).toBe(first);
    await now.getByLabel(NAME).fill(SHORTER);
    await decide(now, "Save", undefined, "Shorter words for this one");
    await expect(now.getByRole("status")).toHaveText("Saved. It works right away.");
    expect(await active()).toBe(SHORTER);
    await page.reload();
    const last = page.getByRole("region", { name: "Older values", exact: true }).getByRole("listitem").first();
    await expect(last).toContainText("Shorter words for this one");
    await last.getByText("Put this older value back").click();
    await decide(last, "Put it back", undefined, "The longer words worked better");
    await expect.poll(active).toBe(first);
  } finally {
    await sql("delete from horsegpt.prompts where key = $1 and version > 1", [KEY]);
    await sql("update horsegpt.prompts set active = true where key = $1", [KEY]);
  }
});

test("a helper can only ask the Owner to change an AI instruction", async ({ browser }) => {
  const page = await openAdminAs(browser, HELPER, RULE);
  await expect(page.getByRole("region", { name: "Ask the Owner", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Change it now", exact: true })).toHaveCount(0);
});
