import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Runs riders add, follows of places and sires, and challenges for points (made-up names).
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
const idOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;

test("a run I added is mine alone until I share it, then another member's mark shows on it", async ({ page }) => {
  const me = await idOf(await signUpMember(page, "added-mine"));
  await page.goto("/results/added");
  await expect(page.getByRole("heading", { level: 1, name: "Runs added by riders" })).toBeVisible();
  const horse = `Sample Added ${Date.now()}`;
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.app_runs (owner_id, horse_name, event_name, run_on, time_text, place, money_cents) values ($1, $2, 'Sample Show', '2026-01-02', '15.501', 2, 12500) returning id`, [me, horse]);
  await page.reload();
  const row = page.getByTestId("added-mine").getByRole("listitem").filter({ hasText: horse });
  await expect(row).toContainText("$125");
  await expect(row.getByRole("button", { name: "Ask the show to confirm" })).toHaveCount(0); // it isn't tied to a show here
  await row.getByLabel("Who sees this run").selectOption("members");
  await row.getByRole("button", { name: "Save who sees it" }).click();
  await expect(row).toContainText("Members who say it's right");
  await sql(`insert into horsegpt.result_votes (user_id, run_key, says) select a.user_id, horsegpt.app_run_key(r), 'right' from horsegpt.app_runs r, horsegpt.accounts a where r.id = $1 and a.user_id <> $2 limit 2`, [id, me]);
  await page.reload();
  await expect(row.getByText("Confirmed by members")).toBeVisible();
  await fits(page);
  await checkA11y(page, "runs added by riders");
});

test("another member marks a shared run right, and the show says yes to one waiting for it", async ({ page }) => {
  const me = await idOf(await signUpMember(page, "added-others"));
  const [{ user_id: rider }] = await sql<{ user_id: string }>(`select user_id from horsegpt.accounts where user_id <> $1 and status = 'active' limit 1`, [me]);
  const horse = `Sample Shared ${Date.now()}`;
  const [{ id: show }] = await sql<{ id: string }>(`insert into horsegpt.events (owner_id, name, slug, starts_on, ends_on) values ($1, 'Sample Own Show', 'sample-own-' || gen_random_uuid(), '2026-01-02', '2026-01-02') returning id`, [me]);
  await sql(`insert into horsegpt.app_runs (owner_id, horse_name, event_name, event_id, run_on, place, visibility, verification) values ($1, $2, 'Sample Own Show', $3, '2099-01-02', 1, 'members', 'pending')`, [rider, horse, show]);
  await page.goto("/results/added");
  const shared = page.getByTestId("added-others").getByRole("listitem").filter({ hasText: horse });
  await shared.getByRole("button", { name: "It's right" }).click();
  await expect(shared.getByRole("button", { name: "Take my mark back" })).toBeVisible();
  await page.getByTestId("added-waiting").getByRole("listitem").filter({ hasText: horse }).getByRole("button", { name: "Yes, this is right" }).click();
  await expect(shared.getByText("Confirmed by the show")).toBeVisible();
  await sql(`delete from horsegpt.app_runs where horse_name = $1`, [horse]);
});

test("follow a sire, a show and a standings board, each with its own page", async ({ page }) => {
  await signUpMember(page, "added-follow");
  for (const at of ["/sires/Sample%20Rusty%20Drifter", "/standings?board=barrel_horses", "/results/event/barrel/962"]) {
    await page.goto(at);
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByRole("button", { name: "Stop following" })).toBeVisible();
  }
  await page.goto("/results/following");
  const list = page.getByTestId("followed");
  for (const kind of ["Sire", "Standings", "Show"]) await expect(list.getByText(kind, { exact: true })).toBeVisible();
  await expect(list.getByText(/^\d+ new$/)).toHaveCount(0);
  await fits(page);
  await checkA11y(page, "following many kinds");
});

test("start a challenge, join it with a horse, and see its points", async ({ page }) => {
  await signUpMember(page, "added-challenge");
  await page.goto("/results/challenges");
  await checkA11y(page, "challenges");
  await page.getByLabel("Name", { exact: true }).fill("Sample barn");
  await page.getByLabel("First day").fill("2024-01-01");
  await page.getByLabel("Last day").fill("2023-01-01");
  await page.getByRole("button", { name: "Start it" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The last day can't be before the first" })).toBeVisible();
  const today = new Date().toISOString().slice(0, 10);
  await page.getByLabel("First day").fill(`${Number(today.slice(0, 4)) - 1}${today.slice(4)}`);
  await page.getByLabel("Last day").fill(today);
  await page.getByRole("button", { name: "Start it" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample barn" })).toBeVisible();
  await expect(page.getByText("Nobody has joined yet")).toBeVisible();
  await page.getByRole("link", { name: "Pick who scores for me" }).click();
  await page.getByRole("searchbox").fill("sample quick");
  await page.getByTestId("name-hits").getByRole("link").first().click();
  await page.getByRole("button", { name: "Join", exact: true }).click();
  const board = page.getByTestId("challenge-board");
  await expect(board.getByRole("listitem")).toHaveCount(1);
  await expect(board.getByText("You", { exact: true })).toBeVisible();
  await expect(board).toContainText("points");
  await expect(page.getByText("Picks are held once a challenge has started.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Change who scores for me" })).toHaveCount(0);
  const [{ code }] = await sql<{ code: string }>(`select code from horsegpt.result_challenges where id = $1`, [page.url().split("/").pop()]);
  const back = page.url();
  await page.goto(`/results/challenges?join=${code}`); // the link still opens, with nothing to change
  await expect(page.getByText("This challenge has started, so your pick can't change.")).toBeVisible();
  await expect(page.getByRole("searchbox", { name: /scores for you/ })).toHaveCount(0);
  await page.goto(back);
  await fits(page);
  await checkA11y(page, "one challenge");
  await page.getByRole("button", { name: "End this challenge" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tick the box first" })).toBeVisible();
  await page.getByLabel("Yes, end it for everyone").check();
  await page.getByRole("button", { name: "End this challenge" }).click();
  await expect(page).toHaveURL(/\/results\/challenges$/);
});
