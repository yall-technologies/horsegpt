import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";
import { seedMember } from "./seed-member";
import AxeBuilder from "@axe-core/playwright";

// Messages W16-W17 on the real database: the message actions sheet (react, reply, edit with earlier versions, pin,
// save) and a side thread.
// The member signs up through the app; the other member is made in the test database with a made-up name.

const openSheet = async (page: Page, text: string) => {
  const bubble = page.locator("li[id^='m-']", { hasText: text }).first();
  const sheet = bubble.locator("details").first();
  if (!(await sheet.evaluate((e) => (e as HTMLDetailsElement).open))) await bubble.getByLabel("Message actions").click();
  return bubble;
};

test("message actions: react, reply, edit, pin, side thread and save", async ({ page }) => {
  const friend = await seedMember("Pal");
  await signUpMember(page, "actions");
  await page.goto(`/messages/new?member=${friend.no}`);
  await page.getByLabel(/Message to/).fill("Trailer leaves at six");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const thread = page.url().split("/").pop()!;

  let bubble = await openSheet(page, "Trailer leaves at six");
  // Names any small touch target in the CI log (the shared check reports only a count).
  const sizes = await new AxeBuilder({ page }).withRules(["target-size"]).analyze();
  for (const v of sizes.violations) for (const n of v.nodes) console.log(`target-size: ${n.target.join(" ")} | ${n.html.slice(0, 200)}`);
  await checkA11y(page, "message-actions");
  await bubble.getByRole("button", { name: "React 👍" }).click();
  await expect(page.getByRole("button", { name: /👍 1, yours/ })).toBeVisible();

  bubble = await openSheet(page, "Trailer leaves at six");
  await bubble.getByRole("link", { name: "Reply", exact: true }).click();
  await expect(page.getByText(/Replying to yourself/)).toBeVisible();
  await page.getByLabel("Write a message").fill("Bring the hay net too");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/messages/${thread}$`));
  const reply = page.locator("li[id^='m-']", { hasText: "Bring the hay net too" });
  await expect(reply.getByText("Trailer leaves at six")).toBeVisible();

  bubble = await openSheet(page, "Bring the hay net too");
  await bubble.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Edit your message").fill("Bring two hay nets");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("li[id^='m-']", { hasText: "Bring two hay nets" }).getByText("· Edited")).toBeVisible();
  const [h] = await sql<{ n: string }>(`select count(*) n from horsegpt_lockbox.dm_message_edits e join horsegpt_lockbox.dm_messages d on d.id = e.message_id where d.thread_id = $1`, [thread]);
  expect(Number(h.n)).toBe(1);

  bubble = await openSheet(page, "Trailer leaves at six");
  await bubble.getByRole("button", { name: "Pin for everyone" }).click();
  await expect(page.getByText(/1\s*pinned/)).toBeVisible();

  bubble = await openSheet(page, "Trailer leaves at six");
  await bubble.getByRole("link", { name: "Reply in thread" }).click();
  await expect(page.getByRole("heading", { name: "Thread" })).toBeVisible();
  await page.getByLabel("Write a message").fill("Gate code is on the post");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Gate code is on the post")).toBeVisible();
  await page.goto(`/messages/${thread}`);
  await expect(page.getByText("Gate code is on the post")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /1 reply in thread/ })).toBeVisible();

  bubble = await openSheet(page, "Trailer leaves at six");
  await bubble.getByRole("button", { name: "Save", exact: true }).click();
  await page.goto("/messages/saved");
  await expect(page.getByText("Trailer leaves at six")).toBeVisible();
  await checkA11y(page, "messages-saved");
});
