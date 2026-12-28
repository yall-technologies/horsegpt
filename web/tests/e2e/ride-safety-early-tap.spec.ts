import { expect, test, type Page } from "@playwright/test";
import { finishSetup, joinWithCode, setupInvite, signUpMember, sql, uniqueEmail } from "./helpers";
import { userId } from "./wave6-ride-helpers";

// The Safety check-in page on a slow phone: a tap made before the page's scripts have arrived still counts.
// The phone is in Denver; the test server runs on another zone, so a time written by both must not differ.
const ZONE = "America/Denver";
// The app's service worker would hand over saved scripts and skip the hold below.
test.use({ timezoneId: ZONE, serviceWorkers: "block" });
test.describe.configure({ timeout: 120_000 });

type Checkin = { status: string; watchers: number; hours: number };
const checkinOf = async (rider: string) => (await sql<Checkin>(
  `select status, cardinality(watcher_ids) as watchers, round(extract(epoch from expected_back_at - started_at) / 3600)::int as hours
     from horsegpt_lockbox.safety_checkins where user_id = $1 order by started_at desc limit 1`, [rider]))[0];

/** A rider and the member who watches over them. */
async function riderAndWatcher(page: Page) {
  const wEmail = uniqueEmail("wren");
  const other = await page.context().browser()!.newContext();
  const wPage = await other.newPage();
  await joinWithCode(wPage, await setupInvite(wEmail), wEmail, "Wren", "Watcher");
  await finishSetup(wPage);
  await other.close();
  const rider = await userId(await signUpMember(page, "early"));
  const watcher = await userId(wEmail);
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [rider, watcher]);
  return { rider, watcher };
}

/** A check-in already running on this phone. Returns the time the rider said they'd be back. */
async function checkinRunning(page: Page, rider: string, watcher: string) {
  const back = new Date(Date.now() + 2 * 3600_000);
  const [row] = await sql<{ id: string }>(
    `insert into horsegpt_lockbox.safety_checkins (user_id, expected_back_at, watcher_ids) values ($1, $2, array[$3::uuid]) returning id`,
    [rider, back.toISOString(), watcher]);
  await page.context().addCookies([{ name: "hg_checkin", value: encodeURIComponent(`${row.id}|${back.toISOString()}`), url: page.url() }]);
  return back;
}

/** Opens the page with its scripts held back, as on a weak signal. Call the answer to let them through. */
async function openSlowly(page: Page) {
  let arrive = () => {};
  const arrived = new Promise<void>((done) => { arrive = done; });
  await page.route(/\/_next\/static\/.*\.js/, async (route) => { await arrived; await route.continue(); });
  await page.goto("/ride/safety", { waitUntil: "commit" });
  return arrive;
}

/** Problems React reports when the page the server wrote and the page the phone builds differ. */
function rebuilds(page: Page) {
  const seen: string[] = [];
  const keep = (text: string) => { if (/hydrat|#418|#423|#425/i.test(text)) seen.push(text.slice(0, 200)); };
  page.on("pageerror", (e) => keep(e.message));
  page.on("console", (m) => keep(m.text()));
  return seen;
}

test("Back by is the rider's own time and the page isn't rebuilt", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  const back = await checkinRunning(page, rider, watcher);
  const problems = rebuilds(page);
  await page.goto("/ride/safety");
  const own = back.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: ZONE });
  await expect(page.getByText("Check-in is on.").locator("..")).toContainText(`Back by ${own}.`);
  expect(problems).toEqual([]);
});

test("I'm back safe counts when tapped as the page opens", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  await checkinRunning(page, rider, watcher);
  const arrive = await openSlowly(page);
  await page.getByRole("button", { name: "I'm back safe" }).click();
  expect((await checkinOf(rider)).status).toBe("active");
  arrive();
  await expect(page.getByRole("heading", { name: "Start a check-in" })).toBeVisible();
  expect((await checkinOf(rider)).status).toBe("done");
});

test("I need help counts when tapped as the page opens", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  await checkinRunning(page, rider, watcher);
  const arrive = await openSlowly(page);
  await page.getByRole("button", { name: "I need help" }).click();
  expect((await checkinOf(rider)).status).toBe("active");
  arrive();
  await expect(page.getByRole("status").filter({ hasText: "Help alert sent to your watchers" })).toBeVisible({ timeout: 15_000 });
  expect((await checkinOf(rider)).status).toBe("alert");
});

test("Start check-in counts when tapped as the page opens, with the picks made", async ({ page }) => {
  const { rider } = await riderAndWatcher(page);
  const arrive = await openSlowly(page);
  await page.getByText("In 5 hours").click();
  await page.getByRole("checkbox", { name: /Wren W/ }).check();
  await page.getByRole("button", { name: "Start check-in" }).click();
  arrive();
  await expect(page.getByText("Check-in is on.")).toBeVisible();
  expect(await checkinOf(rider)).toEqual({ status: "active", watchers: 1, hours: 5 });
});

test("a check-in that didn't start keeps the picks for the next tap", async ({ page }) => {
  const { rider } = await riderAndWatcher(page);
  await page.goto("/ride/safety");
  await page.getByText("In 1 hour", { exact: true }).click();
  await page.getByRole("button", { name: "Start check-in" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Pick at least 1 person" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "In 1 hour" })).toBeChecked();
  await page.getByRole("checkbox", { name: /Wren W/ }).check();
  await page.getByRole("button", { name: "Start check-in" }).click();
  await expect(page.getByText("Check-in is on.")).toBeVisible();
  expect(await checkinOf(rider)).toEqual({ status: "active", watchers: 1, hours: 1 });
});
