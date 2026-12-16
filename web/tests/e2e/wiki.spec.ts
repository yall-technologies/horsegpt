import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Horse wiki browse (/wiki): the stats line, search, the kind tabs and a subject page, on a fact saved the way the
// chat's research memory saves one (horsegpt.known_facts). The fact is labelled E2E and retired after the test.
test("horse wiki: search finds a saved fact and opens its page", async ({ page }, info) => {
  const name = `E2E Wiki Horse ${info.project.name} ${Date.now().toString(36)}`;
  const [fact] = await sql<{ id: string }>(
    `insert into horsegpt.known_facts (subject_kind, subject_ref, field, value, trust_level, created_via, as_of)
     values ('horse', $1, 'sire', 'E2E Sample Sire', 3, 'admin', current_date) returning id`, [name]);
  // The wiki lists from a subject index refreshed every 10 minutes (migration 20261217251000); refresh it now.
  await sql(`select horsegpt.wiki_index_refresh()`);
  try {
    await signUpMember(page, "wiki");
    await page.goto("/wiki");
    await expect(page.getByRole("heading", { level: 1, name: "Horse wiki", exact: true })).toBeVisible();
    await expect(page.getByText(/facts on [\d,]+ horses/)).toBeVisible();
    await checkA11y(page, "wiki");

    await page.getByLabel("Search the horse wiki").fill(name);
    await page.getByRole("search").getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/\/wiki\?q=/);
    await expect(page.getByText(/1 page matching/)).toBeVisible();
    await page.getByRole("link", { name: new RegExp(name) }).click();

    await expect(page).toHaveURL(/\/wiki\/horse\//);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText("E2E Sample Sire").first()).toBeVisible();
    await checkA11y(page, "wiki-subject");

    // Riders tab on a search with no rider match shows the empty state with a way to ask the chat.
    await page.goto(`/wiki?kind=person&q=${encodeURIComponent(name)}`);
    await expect(page.getByText(`Nothing saved about “${name}” yet`)).toBeVisible();
    await expect(page.getByRole("link", { name: "Ask the chat" })).toHaveAttribute("href", /^\/chat\?q=/);
  } finally {
    await sql(`update horsegpt.known_facts set status = 'retired' where id = $1`, [fact.id]);
  }
});
