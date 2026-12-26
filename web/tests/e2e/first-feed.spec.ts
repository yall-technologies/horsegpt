import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// A new member who follows nobody still sees something real, on the test database.
test("the first feed has news to read and people to follow, never a blank screen", async ({ page }) => {
  const tag = randomUUID().slice(0, 6);
  const story = `Sample ranch ${tag} opens a new arena`;
  const [source] = await sql<{ id: string }>(
    `insert into horsegpt.news_sources (name, kind, feed_url, topics, status, last_fetched_at)
     values ($1, 'publication', $2, '{health}', 'ok', now()) returning id`, [`Sample Journal ${tag}`, `https://first-${tag}.example.test/feed`]);
  await sql(`insert into horsegpt.news_items (source_id, guid, title, link, published_at, summary) values ($1, 'g1', $2, $3, now(), 'Free to look around this week.')`,
    [source.id, story, `https://first-${tag}.example.test/arena`]);
  await signUpMember(page, "firstfeed");
  await page.goto("/feed");
  await expect(page.getByRole("heading", { name: "Make this feed yours" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Find people and farms to follow" })).toHaveAttribute("href", "/profiles");
  await expect(page.getByRole("region", { name: "Horse news" }).getByRole("link", { name: new RegExp(story) })).toBeVisible();
  await checkA11y(page, "first-feed");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "See what everyone is posting" }).click();
  await expect(page).toHaveURL(/show=everyone/);
});
