import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// StatBook (Results and standings), Phase 3 screens on phone and laptop: my season (won vs paid, fees Only me),
// review runs (confirm a run another rider added), following, fan games (points only), challenges, and the public
// event results page that visitors open without signing in. Names are made up.

async function userId(email: string) {
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = lower($1)`, [email]);
  return u!.id;
}
async function noHorizontalScroll(page: Page) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(1);
}

test.describe("StatBook", () => {
  test("my season: add a fee, it saves Only me and the net updates", async ({ page }) => {
    await signUpMember(page, "sb-season");
    await page.goto("/results/me");
    await expect(page.getByRole("heading", { name: "My season" })).toBeVisible();
    await checkA11y(page, "my season");
    await page.getByRole("textbox", { name: "Event", exact: true }).fill("SAMPLE WINTER SERIES");
    await page.getByLabel("Paid on").fill("2026-12-01");
    await page.getByLabel("Amount (USD)").fill("60");
    await page.getByRole("button", { name: "Add a fee" }).click();
    await expect(page.getByText("Fee saved. Only you see it.")).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Paid \$60/)).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("review runs: a rider confirms a run someone else added", async ({ page }) => {
    const other = await signUpMember(page, "sb-owner");
    const owner = await userId(other);
    const rider = `SAMPLE RIDER ${Date.now()}`;
    await sql(`insert into horsegpt.app_runs (owner_id, event_name, rider_name, horse_name, run_on, time_text) values ($1, 'SAMPLE DRAG', $2, 'SAMPLE HORSE', current_date, '15.234')`, [owner, rider]);
    await page.context().clearCookies();
    await signUpMember(page, "sb-reviewer");
    await page.goto("/results/review");
    const row = page.getByRole("listitem").filter({ hasText: `${rider} on SAMPLE HORSE` });
    await expect(row).toBeVisible();
    await checkA11y(page, "review runs");
    await row.getByRole("button", { name: "Yes, that's right" }).click();
    // The row redraws with the member's vote on it, and offers to take it back.
    await expect(row.getByText("you confirmed it")).toBeVisible();
    await expect(row.getByRole("button", { name: "Take back my vote" })).toBeVisible();
  });

  test("following and fan games: follow a horse; picks are points only", async ({ page }) => {
    await signUpMember(page, "sb-fan");
    await page.goto("/results/following");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("SAMPLE FAST GIRL");
    await page.getByLabel("Link or id").fill("barrel:sample-fast-girl");
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByText("Following. Alerts come when results post.")).toBeVisible();
    await sql(`insert into horsegpt.fan_picks (title, event_ref, choices, locks_at) values ('SAMPLE OPEN 1D', 'barrel:sample', '{SAMPLE A,SAMPLE B}', now() + interval '1 day')`);
    await page.goto("/results/games");
    await expect(page.getByText(/Points only: there is never money/)).toBeVisible();
    await expect(page.getByText(/\bbet\b|\bodds\b|wager/i)).toHaveCount(0);
    await checkA11y(page, "fan games");
    const pick = page.getByRole("listitem").filter({ hasText: "SAMPLE OPEN 1D" }).first();
    await pick.getByRole("button", { name: "Pick", exact: true }).click();
    await expect(page.getByText("Pick saved. Points only, never money.")).toBeVisible();
    await page.goto("/results/challenges");
    await expect(page.getByRole("heading", { level: 1, name: "Challenges", exact: true })).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("results home: pin a followed board, see it on Results home; a live board shows Unofficial lines", async ({ page }) => {
    const email = await signUpMember(page, "sb-home");
    await page.goto("/results/following");
    await page.getByLabel("What").selectOption("board");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("SAMPLE HOME BOARD");
    await page.getByLabel("Link or id").fill(`sample-board-${Date.now()}`);
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByText("Following. Alerts come when results post.")).toBeVisible();
    const row = page.getByRole("listitem").filter({ hasText: "SAMPLE HOME BOARD" });
    await row.getByRole("button", { name: "Pin to Results home" }).click();
    // The form keeps its answer on screen after the save, so the row shows the confirmation, not the Unpin button yet.
    await expect(row.getByText("Pins saved.")).toBeVisible();
    const uid = await userId(email);
    const [ev] = await sql<{ id: string }>(`insert into horsegpt.events (owner_id, name, slug, starts_on, status, kind, state)
      values ($1, 'SAMPLE LIVE SHOW', $2, current_date, 'draft', 'jackpot', 'TX') returning id`, [uid, `sample-live-${Date.now()}`]);
    await sql(`with c as (insert into horsegpt.classes (event_id, name, discipline, kind, division_count, entry_fee_cents, office_fee_cents, show_on_horsegpt)
      values ($1, 'Open 4D', 'barrels', '4d', 4, 0, 0, true) returning id),
      d as (insert into horsegpt.class_divisions (class_id, division, sort, purse_cents, payout_pcts) select id, '1D', 1, 100000, '{60,40}' from c)
      insert into horsegpt.results (event_id, class_id, division, place, rider_name, horse_name, time_text, time_seconds, status)
      select $1, id, '1D', 1, 'SAMPLE LIVE RIDER', 'SAMPLE LIVE HORSE', '15.1', 15.1, 'unofficial' from c`, [ev!.id]);
    await page.goto("/results");
    await expect(page.getByRole("region", { name: "Pinned" }).getByRole("link", { name: "SAMPLE HOME BOARD" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Live now" }).getByText("SAMPLE LIVE SHOW")).toBeVisible();
    await checkA11y(page, "results home");
    await noHorizontalScroll(page);
    await page.goto(`/results/live/${ev!.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "SAMPLE LIVE SHOW" })).toBeVisible();
    await expect(page.getByText("SAMPLE LIVE RIDER")).toBeVisible();
    await expect(page.getByText(/1 unofficial, can still change/)).toBeVisible();
    await expect(page.getByText("Any 1D time cashes so far (2 paid).")).toBeVisible();
    await expect(page.getByText("Projected until official")).toBeVisible();
    await expect(page.getByRole("button", { name: "Share" })).toBeVisible();
    const card = await page.request.get(`/api/results/card?id=${(await sql<{ id: string }>(`select id from horsegpt.results where event_id = $1`, [ev!.id]))[0]!.id}`);
    expect(card.status()).toBe(200);
    expect(card.headers()["content-type"]).toContain("image/png");
    await checkA11y(page, "live board");
    await noHorizontalScroll(page);
    await page.getByRole("link", { name: "Arenas and program" }).click();
    await expect(page.getByText("The producer has not posted the program yet.")).toBeVisible();
    await checkA11y(page, "arena status");
    await page.goto(`/results/run/${encodeURIComponent(`result:${ev!.id}`)}/scorecard`);
    await expect(page.getByText("This source does not publish scorecards.")).toBeVisible();
    await page.goto("/results/brief");
    await expect(page.getByText("Nothing new from your follows")).toBeVisible();
    await checkA11y(page, "daily brief");
    await page.goto("/results/today");
    await expect(page.getByText("No runs today")).toBeVisible();
    await checkA11y(page, "event day");
    await noHorizontalScroll(page);
  });

  test("season points as posted and where to enter open on phone and laptop", async ({ page }) => {
    await signUpMember(page, "sb-plan");
    await page.goto("/results/points");
    await expect(page.getByRole("heading", { level: 1, name: "Season points" })).toBeVisible();
    await checkA11y(page, "season points");
    await page.goto("/results/plan");
    await expect(page.getByRole("heading", { level: 1, name: "Where to enter" })).toBeVisible();
    await expect(page.getByText(/\bbet\b|\bodds\b|wager/i)).toHaveCount(0);
    await checkA11y(page, "where to enter");
    await noHorizontalScroll(page);
  });

  test("health card: an admin sees every StatBook measure in the Results studio", async ({ page }) => {
    const email = await signUpMember(page, "sb-health");
    await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = lower($1) on conflict do nothing`, [email]);
    await page.goto("/results/studio#health");
    const card = page.getByRole("region", { name: "Health", exact: true });
    await expect(card).toBeVisible();
    await expect(card.getByRole("rowheader", { name: /^Searches with no result/ })).toBeVisible();
    await expect(card.getByRole("rowheader", { name: /^Days a member opens Results per week/ })).toBeVisible();
    await checkA11y(page, "results studio health");
    await noHorizontalScroll(page);
  });

  test("add a run in words: filled in, read back, saved Public by default", async ({ page }) => {
    const email = await signUpMember(page, "sb-say");
    await page.goto("/add-results?how=say");
    await page.getByLabel("What happened").fill("Sample Dash, 15.2 at the Sample Friday Jackpot, 3rd in the 2D");
    await page.getByRole("button", { name: "Fill in" }).click();
    await expect(page.getByRole("status").filter({ hasText: "I heard: Horse Sample Dash, time 15.2" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Horse", exact: true })).toHaveValue("Sample Dash");
    await expect(page.getByLabel("Who sees it")).toHaveValue("public");
    await checkA11y(page, "say a run");
    await noHorizontalScroll(page);
    await page.getByRole("button", { name: "Save run" }).click();
    await expect(page.getByText(/^Run saved\./)).toBeVisible();
    const [r] = await sql<{ audience: string; place: number; time_text: string }>(
      `select audience, place, time_text from horsegpt.app_runs where owner_id = $1`, [await userId(email)]);
    expect(r).toMatchObject({ audience: "public", place: 3, time_text: "15.2" });
  });

  test("video and splits on a run: paste splits, link a replay", async ({ page }) => {
    await signUpMember(page, "sb-media");
    await page.goto(`/results/run/${encodeURIComponent(`published:SAMPLE-RUN-${Date.now()}`)}/media`);
    await expect(page.getByRole("heading", { level: 1, name: "Video and splits" })).toBeVisible();
    await expect(page.getByText("Nothing on this run yet")).toBeVisible();
    await expect(page.getByText(/Upload the video first in/)).toBeVisible();
    await page.getByLabel("Splits").fill("1st barrel 4.10, 2nd barrel 8.32, 3rd barrel 12.05, finish 15.21");
    await page.getByRole("button", { name: "Save splits" }).click();
    await expect(page.getByText("Splits saved.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("rowheader", { name: "finish" })).toBeVisible();
    await page.getByLabel("Replay link").fill("https://example.com/sample-replay");
    await page.getByRole("button", { name: "Link replay" }).click();
    await expect(page.getByText("Replay linked.")).toBeVisible();
    await checkA11y(page, "video and splits");
    await noHorizontalScroll(page);
  });

  test("public event page opens for a visitor (no sign-in) and says plainly when there is nothing", async ({ page }) => {
    await page.goto("/r/sample-no-such-page");
    await expect(page).toHaveURL(/\/r\/sample-no-such-page$/);
    await expect(page.getByText("No results here")).toBeVisible();
    await checkA11y(page, "public event page (empty)");
  });
  test("held run: a 9.1 barrel time waits for a check and the rider sees why; coverage shows freshness and takes a correction", async ({ page }) => {
    const email = await signUpMember(page, "sb-held");
    await sql(`insert into horsegpt.app_runs (owner_id, event_name, horse_name, run_on, time_text) values ($1, 'SAMPLE BARREL JACKPOT', 'SAMPLE FAST', current_date, '9.1')`, [await userId(email)]);
    await page.goto("/results/review");
    const held = page.getByRole("region", { name: "Your runs held for a check" });
    await expect(held.getByText(/faster than any barrel run on record/)).toBeVisible();
    await checkA11y(page, "held runs");
    await page.goto("/results/coverage");
    await expect(page.getByRole("heading", { level: 1, name: "Coverage and corrections" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Sources and how fresh they are" }).getByText(/Updated|Not updated yet/).first()).toBeVisible();
    await page.getByLabel("Which result (event name or link)").fill("SAMPLE REINING CLASSIC");
    await page.locator("select[name=association]").selectOption("nrha");
    await page.getByLabel("Event date").fill("2026-11-01");
    await page.getByLabel("What's wrong").fill("My score was typed wrong");
    await page.getByRole("button", { name: "Send for a fix" }).click();
    await expect(page.getByText("Saved. We send it on and track it.")).toBeVisible();
    await page.reload();
    await expect(page.getByText(/association deadline/)).toBeVisible();
    await checkA11y(page, "coverage");
    await noHorizontalScroll(page);
  });

  test("results studio: boards, automatic checks and fan games panels", async ({ page }) => {
    const email = await signUpMember(page, "sb-studio");
    await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = lower($1) on conflict do nothing`, [email]);
    await page.goto("/results/studio");
    await expect(page.getByRole("region", { name: "Standings boards" }).getByText("WPRA barrel racing")).toBeVisible();
    const checks = page.getByRole("region", { name: "Automatic checks" });
    await expect(checks.getByText("Time faster than any run on record for the pattern")).toBeVisible();
    await expect(page.getByRole("region", { name: "Fan games" }).getByRole("button", { name: "Open a pick" })).toBeVisible();
    await checkA11y(page, "results studio panels");
    await noHorizontalScroll(page);
  });
});
