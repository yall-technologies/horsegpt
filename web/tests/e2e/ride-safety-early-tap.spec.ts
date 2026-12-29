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

/** What the phone sends from this page. A help alert carries only a place, or two blanks. Answers can be held back, as on a weak signal. */
async function sends(page: Page) {
  const seen = { alerts: 0, others: 0 };
  let answer = () => {};
  const held = new Promise<void>((done) => { answer = done; });
  await page.route((u) => u.pathname === "/ride/safety", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    if (/^\[(null|-?[\d.]+),(null|-?[\d.]+)\]$/.test(route.request().postData() ?? "")) seen.alerts++; else seen.others++;
    await held;
    await route.continue();
  });
  return { seen, answer };
}

/** The page is open and its code is running. */
async function openReady(page: Page) {
  await page.goto("/ride/safety");
  await page.waitForFunction(() => [...document.querySelectorAll("main form button")].some((b) => Object.keys(b).some((k) => k.startsWith("__reactProps"))));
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

test("I need help shows at once and sends one alert while I'm back safe is waiting", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  await checkinRunning(page, rider, watcher);
  const { seen, answer } = await sends(page);
  await openReady(page);
  await page.getByRole("button", { name: "I'm back safe" }).click();
  await expect(page.getByRole("button", { name: "Finishing…" })).toBeDisabled();
  const help = (await page.getByRole("button", { name: "I need help" }).boundingBox())!;
  for (let i = 0; i < 4; i++) await page.mouse.click(help.x + help.width / 2, help.y + help.height / 2);
  // Still waiting for "I'm back safe": the rider already sees that the call for help is on its way.
  await expect(page.getByRole("button", { name: "Sending…" })).toBeDisabled({ timeout: 2000 });
  expect(seen.others).toBe(1);
  answer();
  // "I'm back safe" went first and ended the check-in, so the alert is refused. That is said, on a page that has moved on.
  await expect(page.getByRole("heading", { name: "Start a check-in" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Not sent." })).toContainText("call 911");
  expect(seen.alerts).toBe(1);
  expect((await checkinOf(rider)).status).toBe("done");
});

test("I'm back safe shows at once while I need help is waiting, and both are sent once", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  await checkinRunning(page, rider, watcher);
  const { seen, answer } = await sends(page);
  await openReady(page);
  await page.getByRole("button", { name: "I need help" }).click();
  await expect.poll(() => seen.alerts).toBe(1);
  const safe = (await page.getByRole("button", { name: "I'm back safe" }).boundingBox())!;
  for (let i = 0; i < 3; i++) await page.mouse.click(safe.x + safe.width / 2, safe.y + safe.height / 2);
  await expect(page.getByRole("button", { name: "Finishing…" })).toBeDisabled({ timeout: 2000 });
  answer();
  await expect(page.getByRole("heading", { name: "Start a check-in" })).toBeVisible();
  expect(seen).toEqual({ alerts: 1, others: 1 });
  expect((await checkinOf(rider)).status).toBe("done");
});

test("two taps on I need help as the page opens send one alert", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  await checkinRunning(page, rider, watcher);
  const { seen, answer } = await sends(page);
  const arrive = await openSlowly(page);
  await page.getByRole("button", { name: "I need help" }).click();
  await page.getByRole("button", { name: "I need help" }).click();
  arrive();
  await expect(page.getByRole("button", { name: "Sending…" })).toBeDisabled({ timeout: 15_000 });
  await expect.poll(() => seen.alerts, { timeout: 15_000 }).toBe(1);
  answer();
  await expect(page.getByRole("status").filter({ hasText: "Help alert sent to your watchers" })).toBeVisible();
  expect(seen.alerts).toBe(1);
  expect((await checkinOf(rider)).status).toBe("alert");
});

test("a call for help that fails says so, and the next tap sends it", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  await checkinRunning(page, rider, watcher);
  await openReady(page);
  await page.route((u) => u.pathname === "/ride/safety", (route) => route.request().method() === "POST" ? route.abort("internetdisconnected") : route.fallback());
  await page.getByRole("button", { name: "I need help" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Not sent. No signal: the alert didn't go out." })).toBeVisible({ timeout: 15_000 });
  expect((await checkinOf(rider)).status).toBe("active");
  await page.unrouteAll();
  await page.getByRole("button", { name: "I need help" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Help alert sent to your watchers" })).toBeVisible({ timeout: 15_000 });
  expect((await checkinOf(rider)).status).toBe("alert");
});

test("a call for help goes out even if the phone never answers about the location", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  await checkinRunning(page, rider, watcher);
  await page.addInitScript(() => { navigator.geolocation.getCurrentPosition = () => {}; });
  await openReady(page);
  await page.getByRole("button", { name: "I need help" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Help alert sent to your watchers" })).toBeVisible({ timeout: 20_000 });
  expect((await checkinOf(rider)).status).toBe("alert");
});

test("two taps on Start check-in as the page opens start one check-in", async ({ page }) => {
  const { rider } = await riderAndWatcher(page);
  const arrive = await openSlowly(page);
  await page.getByRole("checkbox", { name: /Wren W/ }).check();
  await page.getByRole("button", { name: "Start check-in" }).click();
  await page.getByRole("button", { name: "Start check-in" }).click();
  arrive();
  await expect(page.getByText("Check-in is on.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(await sql(`select status from horsegpt_lockbox.safety_checkins where user_id = $1`, [rider])).toEqual([{ status: "active" }]);
});

test("a typed time is the phone's own time, even if its zone was never saved", async ({ page }) => {
  const { rider } = await riderAndWatcher(page);
  await page.context().clearCookies({ name: "tz" });
  await openReady(page);
  await page.getByText("At a time").click();
  // Three hours from now on the rider's clock, so the day it falls on never matters.
  const typed = new Date(Date.now() + 3 * 3600_000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: ZONE });
  await page.getByLabel("Back by").fill(typed);
  await page.getByRole("checkbox", { name: /Wren W/ }).check();
  await page.getByRole("button", { name: "Start check-in" }).click();
  await expect(page.getByText("Check-in is on.")).toBeVisible();
  expect((await page.context().cookies()).filter((c) => c.name === "tz")).toEqual([]);
  const [row] = await sql<{ own: string }>(
    `select to_char(expected_back_at at time zone $2, 'HH24:MI') as own from horsegpt_lockbox.safety_checkins where user_id = $1`, [rider, ZONE]);
  expect(row!.own).toBe(typed);
});

test("the buttons stay where they first showed when the time and Spanish words arrive, on narrow phones too", async ({ page }) => {
  const { rider, watcher } = await riderAndWatcher(page);
  await checkinRunning(page, rider, watcher);
  // The "Add your cell number" strip has its own test.
  await page.addInitScript(() => { try { localStorage.setItem("hg-phone-banner-off", "1"); } catch { /* a blank page */ } });
  // "I need help", then "I'm back safe". The page comes in English and turns Spanish later, so they are found by place.
  const buttons = page.locator("main form button");
  const places = async () => [(await buttons.first().boundingBox())!.y, (await buttons.last().boundingBox())!.y].map(Math.round);
  for (const [lang, ready] of [["en", /Back by \w+ \d+:\d\d/], ["es", /De regreso a más tardar .*\d+:\d\d/]] as const) {
    await page.context().addCookies([{ name: "hg_lang", value: lang, url: new URL("/", page.url()).href }]);
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const arrive = await openSlowly(page);
      await expect(page.getByRole("button", { name: "I'm back safe" })).toBeVisible();
      await expect(buttons).toHaveCount(2);
      const first = await places();
      arrive();
      await expect(page.locator("main")).toContainText(ready);
      await page.waitForLoadState("networkidle");
      expect(await places(), `${lang} at ${width} px`).toEqual(first);
      await page.unrouteAll({ behavior: "wait" });
    }
  }
});
