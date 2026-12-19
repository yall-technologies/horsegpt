import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Messages W35 on the real database: a page owner asks followers a question, sees it under the update with Close,
// makes a follow QR code that opens the page, checks suggestions, and finds the page in the directory. Made-up
// "Sample" names only.
test("page questions, follow QR, suggestions and directory", async ({ page }) => {
  const email = await signUpMember(page, "pageplus");
  const name = `Sample Show Barn ${randomUUID().slice(0, 6)}`;
  const [{ id }] = await sql<{ id: string }>(
    `insert into horsegpt.profiles (owner_id, kind, slug, name) select id, 'farm', $2, $3
       from auth.users where email = lower($1) returning id`, [email, `sample-${randomUUID().slice(0, 8)}`, name]);
  await page.goto(`/messages/p/${id}/new`);
  const ask = page.getByRole("form", { name: "Ask followers a question" });
  await ask.getByLabel("Question").fill("Which day for the clinic?");
  await ask.getByLabel("Choices, one per line").fill("Saturday\nSunday");
  await ask.getByRole("button", { name: "Ask" }).click();
  await page.goto(`/messages/p/${id}`);
  await expect(page.getByText("Which day for the clinic?")).toBeVisible();
  const q = page.getByRole("group", { name: "Question" }).first();
  await expect(q.getByRole("button", { name: /Saturday/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Close question" })).toBeVisible();
  await checkA11y(page, "page-channel-question");

  await page.getByRole("link", { name: "Follow QR" }).click();
  await expect(page.getByRole("img", { name: `QR code to follow ${name}` })).toBeVisible();
  await checkA11y(page, "page-qr");
  const link = await page.getByText(/\/messages\/q\/[0-9a-f]{32}$/).textContent();
  await page.goto(new URL(link ?? "").pathname);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.goto(`/messages/p/${id}/suggestions`);
  await expect(page.getByText("No suggestions yet")).toBeVisible();
  await checkA11y(page, "page-suggestions");

  await page.goto(`/messages/pages?q=${encodeURIComponent(name)}`);
  await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
  await checkA11y(page, "page-directory");
});
