import { expect, test, type Page } from "@playwright/test";
import { checkA11y, finishSetup, joinWithCode, setupInvite, signUpMember, sql, uniqueEmail } from "./helpers";

// Season goals and seasons, cheers, what stands out on a horse's page, what a follow tells me, and odd typed runs (made-up names).
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
const idOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;
const laptop = () => test.info().project.name === "laptop";

// A page belongs to one member at a time, so phone and laptop each claim their own sample page (both list the same runs).
const riderPage = () => (laptop() ? "c0ffee000014" : "c0ffee000010");
const unclaim = (slug: string) => sql(`delete from horsegpt.registry_links where slug = $1`, [slug]);
async function claim(slug: string, me: string) {
  await unclaim(slug);
  await sql(`insert into horsegpt.registry_links (kind, slug, page_name, user_id, role) values ('person', $1, 'Sample Rider', $2, 'self')`, [slug, me]);
}
const feeMark = (me: string, key: string, on: string, cents: number) =>
  sql(`insert into horsegpt.result_marks (user_id, run_key, label, event_date, entry_fee_cents) values ($1, $2, 'Sample run', $3, $4)`, [me, key.repeat(64), on, cents]);

async function openRun(page: Page, nth = 0) {
  await page.goto("/results/event/barrel/962");
  await page.getByRole("link", { name: "About this run" }).nth(nth).click();
  await expect(page.getByRole("heading", { level: 1, name: /1st, TESSA QUILLAN/ })).toBeVisible();
}

test("my season: a goal I set, change and take away, beside each season's fees, and a download that is mine only", async ({ page, browser }) => {
  const me = await idOf(await signUpMember(page, "goals-season"));
  const slug = riderPage();
  await claim(slug, me);
  try {
    await openRun(page);
    await page.getByLabel("Entry fee in dollars").fill("60");
    await page.getByRole("button", { name: "Save my notes" }).click();
    await expect(page.getByText("Saved. Only you can see this.")).toBeVisible();
    await feeMark(me, "a", "2022-06-01", 4200);
    await page.goto("/results/season?by=calendar&year=2024");
    const goals = page.getByTestId("goals");
    await expect(goals).toHaveCount(0);
    const target = page.getByLabel("How many");
    const save = page.getByRole("button", { name: "Save this goal" });
    await page.getByLabel("What to reach").selectOption("runs");
    await target.fill("five");
    await save.click();
    await expect(page.getByRole("alert").filter({ hasText: "Write the goal as a whole number" })).toBeVisible();
    await target.fill("5");
    await save.click();
    await expect(goals.getByRole("listitem")).toHaveCount(1);
    await expect(goals).toContainText("Runs1 / 5");
    await expect(goals.getByRole("progressbar", { name: "Runs" })).toHaveAttribute("aria-valuenow", "20");
    await expect(target).toHaveValue("");
    await target.fill("8");
    await save.click();
    await expect(goals).toContainText("1 / 8");
    await expect(goals.getByRole("listitem")).toHaveCount(1);
    const seasons = page.getByTestId("seasons");
    await expect(seasons.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "2022" }) })).toContainText("$42");
    await expect(seasons.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "2024" }) })).toContainText("$60");
    await fits(page);
    await checkA11y(page, "my season with a goal");
    await page.getByRole("button", { name: "Take away Runs" }).click();
    await expect(goals).toHaveCount(0);

    await expect(page.getByRole("link", { name: "Download my runs and fees" })).toHaveAttribute("href", "/results/season/download");
    const file = await page.request.get("/results/season/download");
    expect(file.status()).toBe(200);
    expect(file.headers()["content-type"]).toContain("text/csv");
    const rows = (await file.text()).trim().split("\r\n");
    expect(rows[0]).toContain("My entry fee");
    expect(rows.filter((r) => /,"?60"?$/.test(r))).toHaveLength(1);
    const out = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    expect((await out.request.get("/results/season/download", { maxRedirects: 0 })).status()).toBe(401);
    await out.close();
  } finally {
    await unclaim(slug);
    await sql(`delete from horsegpt.result_goals where user_id = $1`, [me]);
  }
});

test("season by season only shows once there is more than one season", async ({ page }) => {
  const me = await idOf(await signUpMember(page, "goals-one"));
  const slug = laptop() ? "c0ffee0000a2" : "c0ffee0000a1"; // a page with no published runs, so only my fee marks make seasons
  await claim(slug, me);
  try {
    await feeMark(me, "b", "2022-06-01", 4200);
    await page.goto("/results/season?by=calendar");
    await expect(page.getByRole("heading", { name: "My goals" })).toBeVisible();
    await expect(page.getByTestId("seasons")).toHaveCount(0);
    await feeMark(me, "c", "2021-06-01", 1500);
    await page.reload();
    await expect(page.getByTestId("seasons").getByRole("row")).toHaveCount(3);
    await expect(page.getByTestId("seasons")).toContainText("$15");
    await fits(page);
    await checkA11y(page, "season by season");
  } finally { await unclaim(slug); }
});

test("I cheer a run and take it back, and another member's cheer counts without their name", async ({ page, browser }) => {
  const me = await idOf(await signUpMember(page, "goals-cheer"));
  const other = await browser.newContext();
  const theirs = await other.newPage();
  const email = uniqueEmail("goals-cheerer");
  await joinWithCode(theirs, await setupInvite(email), email, "Zedwina", "Quorrix");
  await finishSetup(theirs);
  const them = await idOf(email);
  await other.close();
  await openRun(page, laptop() ? 1 : 0); // each screen size cheers its own run, so the counts don't mix
  const count = page.getByTestId("cheer-count");
  await expect(count).toHaveText("0");
  await page.getByRole("button", { name: "Cheer this run" }).click();
  await expect(count).toHaveText("1");
  const [{ run_key: key }] = await sql<{ run_key: string }>(`select run_key from horsegpt.result_cheers where user_id = $1`, [me]);
  try {
    await page.getByRole("button", { name: "Take my cheer back" }).click();
    await expect(count).toHaveText("0");
    await sql(`insert into horsegpt.result_cheers (user_id, run_key) values ($1, $2)`, [them, key]);
    await page.reload();
    await expect(count).toHaveText("1");
    await expect(page.getByRole("button", { name: "Cheer this run" })).toBeVisible(); // their cheer isn't mine
    await expect(page.locator("body")).not.toContainText(/Zedwina|Quorrix|goals-cheerer/i);
    await page.getByRole("button", { name: "Cheer this run" }).click();
    await expect(count).toHaveText("2");
    await fits(page);
    await checkA11y(page, "a cheered run");
  } finally { await sql(`delete from horsegpt.result_cheers where run_key = $1`, [key]); }
});

test("a horse with several runs says what is worth knowing", async ({ page }) => {
  await signUpMember(page, "goals-know");
  await page.goto("/results/horse/barrel/sample%20regular"); // six runs, none with a check
  const know = page.getByTestId("worth-knowing");
  await expect(know.getByRole("heading", { name: "Worth knowing" })).toBeVisible();
  await expect(know.getByRole("listitem").filter({ hasText: "Checks in the latest runs" })).toContainText("0 / 6");
  await expect(know.getByText("Best time in each town")).toHaveCount(0); // the sample results name no town
  await fits(page);
  await checkA11y(page, "worth knowing");
});

test("I choose what a follow tells me: only checks, hidden until I tap, kept on top", async ({ page }) => {
  await signUpMember(page, "goals-follow");
  for (const at of ["/results/events/venue/Sample%20Arena", "/results/horse/barrel/sample%20quick%20dash"]) {
    await page.goto(at);
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByRole("button", { name: "Stop following" })).toBeVisible();
  }
  await page.goto("/results/following");
  const rows = page.getByTestId("followed").locator(":scope > li");
  await expect(rows.first()).toContainText("Sample Arena");
  await expect(page.getByTestId("brief")).toHaveCount(0); // every sample result is older than the days looked back
  await rows.first().getByText("Choose what you hear").click();
  await expect(rows.first().getByLabel("Which runs are news")).toHaveCount(0); // a show has no checks of its own
  const horse = rows.filter({ hasText: "SAMPLE QUICK DASH" });
  await expect(horse.getByText("Latest:")).toBeVisible();
  await horse.getByText("Choose what you hear").click();
  await horse.getByLabel("Which runs are news").selectOption({ label: "Only runs that got a check" });
  await horse.getByLabel("Hide the results until I tap to see them").check();
  await horse.getByLabel("Keep at the top").check();
  await horse.getByRole("button", { name: "Save" }).click();
  await expect(horse.getByText("On top", { exact: true })).toBeVisible();
  await expect(rows.first()).toContainText("SAMPLE QUICK DASH");
  await page.reload();
  await expect(rows.first()).toContainText("SAMPLE QUICK DASH");
  await expect(horse.getByText("On top", { exact: true })).toBeVisible();
  await expect(horse.getByText("Latest:")).toBeHidden();
  await horse.getByText("Show the results").click();
  await expect(horse.getByText("Latest:")).toBeVisible();
  await horse.getByText("Choose what you hear").click();
  await expect(horse.getByLabel("Which runs are news")).toHaveValue("paid");
  await expect(horse.getByLabel("Hide the results until I tap to see them")).toBeChecked();
  await expect(horse.getByLabel("Keep at the top")).toBeChecked();
  await fits(page);
  await checkA11y(page, "following with choices");
});

test("my results point me to my page, and once it's mine to my published runs", async ({ page }) => {
  const me = await idOf(await signUpMember(page, "goals-mine"));
  const slug = riderPage();
  await page.goto("/results");
  await expect(page.getByRole("link", { name: "Find your page and claim it" })).toBeVisible();
  await expect(page.getByTestId("my-published")).toHaveCount(0);
  await fits(page);
  await checkA11y(page, "my results, no page");
  await claim(slug, me);
  try {
    await page.reload();
    const mine = page.getByTestId("my-published");
    await expect(mine.getByRole("link", { name: "My season and goals" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Find your page and claim it" })).toHaveCount(0);
    await fits(page);
    await checkA11y(page, "my results, claimed");
    await mine.getByRole("link", { name: "My season and goals" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "My season" })).toBeVisible();
  } finally { await unclaim(slug); }
});

test("a typed run that can't be right for its sport, or is there twice, is pointed out", async ({ page }) => {
  const me = await idOf(await signUpMember(page, "goals-odd"));
  const horse = `Sample Odd ${Date.now()} ${test.info().project.name}`;
  const add = (time: string) => sql(`insert into horsegpt.app_runs (owner_id, horse_name, event_name, class_name, discipline, run_on, time_text, time_seconds) values ($1, $2, 'Sample Show', 'Sample Open', 'Barrel racing', '2026-01-02', $3::text, $3::numeric)`, [me, horse, time]);
  const rows = page.getByTestId("added-mine").getByRole("listitem").filter({ hasText: horse });
  try {
    await add("15.501");
    await page.goto("/results/added");
    await expect(rows).toHaveCount(1);
    await expect(rows.getByTestId("odd-run")).toHaveCount(0);
    await add("2.001");
    await page.reload();
    await expect(rows.filter({ hasText: "2.001" }).getByTestId("odd-run")).toContainText("outside what one run in this sport can have");
    await expect(rows.filter({ hasText: "15.501" }).getByTestId("odd-run")).toHaveCount(0);
    await add("15.501");
    await page.reload();
    await expect(rows.getByTestId("odd-run").filter({ hasText: "The same run is here twice." })).toHaveCount(2);
    await fits(page);
    await checkA11y(page, "odd runs");
  } finally { await sql(`delete from horsegpt.app_runs where horse_name = $1`, [horse]); }
});
