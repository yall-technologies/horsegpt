import { expect, test } from "@playwright/test";
import { sql } from "./helpers";
import { another, card, good, signUp, tag } from "./social-seed";

// A post that tags a horse or a show is on that horse's or show's own page, and a new post can start from there (made-up names).
test.describe.configure({ timeout: 90_000 });

test("a post started from a horse or a show carries the tag and shows on that page for others", async ({ page, browser }) => {
  const me = await signUp(page, "tagger"), other = await another(browser, "tagreader"), slug = `sample-${tag()}`;
  const [horse] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Sample Tagged Mare', 'members') returning id`, [me.id]);
  await sql(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Producer', 'approved')`, [me.id]);
  await sql(`with who as materialized (select set_config('request.jwt.claims', json_build_object('sub', $1::text, 'role', 'authenticated')::text, true) as me)
    insert into horsegpt.events (name, slug, starts_on, status) select 'Sample Tagged Show', $2, current_date + 5, 'published' from who where me is not null`, [me.id, slug]);
  for (const [address, words] of [[`/horses/a-${horse.id}`, "She felt great today"], [`/events/${slug}`, "Good ground at this one"]] as const) {
    await page.goto(address);
    await expect(page.locator("#posts")).toContainText("No posts yet.");
    await page.getByRole("link", { name: /^Post about Sample Tagged/ }).click();
    await page.getByLabel("Your post").fill(words);
    await page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
    await page.getByRole("button", { name: "Post", exact: true }).click();
    await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
    await other.page.goto(address);
    await expect(other.page.locator("#posts")).toContainText(words);
    await expect(card(other.page, words)).toHaveCount(1);
    await good(other.page, address);
  }
  await other.close();
});
