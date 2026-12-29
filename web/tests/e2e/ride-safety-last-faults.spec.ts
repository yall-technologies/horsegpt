import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, request, test, type Page } from "@playwright/test";
import { finishSetup, joinWithCode, setupInvite, signUpMember, sql, uniqueEmail } from "./helpers";
import { userId } from "./wave6-ride-helpers";

// Riding's Safety check-in, in English and Spanish: an old "Not sent" line, a Start whose answer was lost, and words that arrive late.
// The app's service worker would hand over saved scripts and skip the holds below.
test.use({ serviceWorkers: "block" });
test.describe.configure({ timeout: 120_000 });

const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));
const LANGS = ["en", "es"] as const;
type Lang = (typeof LANGS)[number];
/** The words on screen. A few have no Spanish yet and stay English. */
const say = (lang: Lang, words: string) => (lang === "es" ? ES[words] ?? words : words);

type Checkin = { status: string; hours: number };
const checkinsOf = (rider: string) => sql<Checkin>(
  `select status, round(extract(epoch from expected_back_at - started_at) / 3600)::int as hours
     from horsegpt_lockbox.safety_checkins where user_id = $1 order by started_at`, [rider]);

/** A signed-in rider who can pick one member to watch over them, with the app in this language. */
async function riderAndWatcher(page: Page, lang: Lang) {
  const wEmail = uniqueEmail("wren");
  const other = await page.context().browser()!.newContext();
  const wPage = await other.newPage();
  await joinWithCode(wPage, await setupInvite(wEmail), wEmail, "Wren", "Watcher");
  await finishSetup(wPage);
  await other.close();
  const rider = await userId(await signUpMember(page, "last-faults"));
  const watcher = await userId(wEmail);
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [rider, watcher]);
  await page.context().addCookies([{ name: "hg_lang", value: lang, url: new URL("/", page.url()).href }]);
  return { rider, watcher };
}

async function checkinRunning(page: Page, rider: string, watcher: string) {
  const back = new Date(Date.now() + 2 * 3600_000).toISOString();
  const [row] = await sql<{ id: string }>(
    `insert into horsegpt_lockbox.safety_checkins (user_id, expected_back_at, watcher_ids) values ($1, $2, array[$3::uuid]) returning id`, [rider, back, watcher]);
  await page.context().addCookies([{ name: "hg_checkin", value: encodeURIComponent(`${row!.id}|${back}`), url: page.url() }]);
}

/** The page is open, its code is running and its words are in the member's language. */
async function openReady(page: Page, lang: Lang) {
  await page.goto("/ride/safety");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(say(lang, "Safety check-in"));
  await page.waitForFunction(() => [...document.querySelectorAll("main form button")].some((b) => Object.keys(b).some((k) => k.startsWith("__reactProps"))));
  await expect(page.getByText(say(lang, "What your watchers get"), { exact: true })).toBeVisible();
}

const isPage = (u: URL) => u.pathname === "/ride/safety";
const button = (page: Page, lang: Lang, words: string) => page.getByRole("button", { name: say(lang, words), exact: true });
const startTitle = (page: Page, lang: Lang) => page.getByRole("heading", { name: say(lang, "Start a check-in"), exact: true });

/** The next Start reaches the server, and its answer never reaches the phone: no reply and no cookie. */
async function loseTheAnswer(page: Page) {
  await page.route(isPage, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await route.fetch();
    await page.context().clearCookies({ name: "hg_checkin" });
    await route.abort("connectionreset");
  });
}

for (const lang of LANGS) {
  test(`${lang}: an old Not sent line stays gone after a later check-in`, async ({ page }) => {
    const { rider, watcher } = await riderAndWatcher(page, lang);
    await checkinRunning(page, rider, watcher);
    await openReady(page, lang);
    const notSent = page.getByRole("status").filter({ hasText: /Not sent\./ });
    await page.route(isPage, (route) => route.request().method() === "POST" ? route.abort("internetdisconnected") : route.fallback());
    await button(page, lang, "I need help").click();
    await expect(notSent).toBeVisible({ timeout: 15_000 });
    await page.unrouteAll();
    // The ride it was about ends: the line still shows, because nobody was told.
    await button(page, lang, "I'm back safe").click();
    await expect(startTitle(page, lang)).toBeVisible();
    await expect(notSent).toBeVisible();
    // A later ride, with no call for help.
    await page.getByRole("checkbox", { name: /Wren W/ }).check();
    await button(page, lang, "Start check-in").click();
    await expect(page.getByText(say(lang, "Check-in is on."))).toBeVisible();
    await expect(notSent).toHaveCount(0);
    await button(page, lang, "I'm back safe").click();
    await expect(startTitle(page, lang)).toBeVisible();
    await expect(notSent).toHaveCount(0);
    expect((await checkinsOf(rider)).map((c) => c.status)).toEqual(["done", "done"]);
  });

  for (const reload of [false, true]) {
    test(`${lang}: a Start whose answer was lost is one check-in after the next tap${reload ? ", also when the page was opened again" : ""}`, async ({ page }) => {
      const { rider } = await riderAndWatcher(page, lang);
      await openReady(page, lang);
      await loseTheAnswer(page);
      await page.getByRole("checkbox", { name: /Wren W/ }).check();
      await button(page, lang, "Start check-in").click();
      const said = page.getByRole("status").filter({ hasText: say(lang, "No signal. Nothing was sent: try again.").split(".")[0] });
      await expect(said).toBeVisible({ timeout: 15_000 });
      await expect.soft(said).toHaveText(say(lang, "No signal. Your check-in may have started. Tap Start check-in again to be sure: it won't start twice."));
      expect(await checkinsOf(rider)).toEqual([{ status: "active", hours: 2 }]);
      await page.unrouteAll({ behavior: "wait" });
      if (reload) {
        await openReady(page, lang);
        await page.getByRole("checkbox", { name: /Wren W/ }).check();
      }
      await page.getByText(say(lang, "In 5 hours"), { exact: true }).click();
      await button(page, lang, "Start check-in").click();
      await expect(page.getByText(say(lang, "Check-in is on."))).toBeVisible();
      expect(await checkinsOf(rider)).toEqual([{ status: "active", hours: 5 }]);
      // Back safe ends the only one there is, so nobody is told later that the rider isn't back.
      await button(page, lang, "I'm back safe").click();
      await expect(startTitle(page, lang)).toBeVisible();
      expect((await checkinsOf(rider)).map((c) => c.status)).toEqual(["done"]);
      // The next ride is a new check-in of its own.
      await page.getByRole("checkbox", { name: /Wren W/ }).check();
      await button(page, lang, "Start check-in").click();
      await expect(page.getByText(say(lang, "Check-in is on."))).toBeVisible();
      expect((await checkinsOf(rider)).map((c) => c.status)).toEqual(["done", "active"]);
    });
  }

  test(`${lang}: a first Start that was held up and lands after the second never writes over it`, async ({ page }) => {
    const { rider } = await riderAndWatcher(page, lang);
    await openReady(page, lang);
    // The first Start leaves the phone and is stuck on the way: the phone gives up on it, and the server hasn't seen it yet.
    const sent: { url: string; headers: Record<string, string>; data: Buffer }[] = [];
    await page.route(isPage, async (route) => {
      const r = route.request();
      if (r.method() !== "POST") return route.fallback();
      sent.push({ url: r.url(), headers: await r.allHeaders(), data: r.postDataBuffer()! });
      await route.abort("connectionreset");
    });
    await page.getByRole("checkbox", { name: /Wren W/ }).check();
    await page.getByText(say(lang, "In 5 hours"), { exact: true }).click();
    await button(page, lang, "Start check-in").click();
    await expect.poll(() => sent.length).toBe(1);
    await expect(button(page, lang, "Start check-in")).toBeEnabled();
    await page.unrouteAll({ behavior: "wait" });
    await page.getByText(say(lang, "In 1 hour"), { exact: true }).click();
    await button(page, lang, "Start check-in").click();
    await expect(page.getByText(say(lang, "Check-in is on."))).toBeVisible();
    // Now it lands, from outside the page, so its answer reaches nobody.
    const { url, headers, data } = sent[0]!;
    const late = await request.newContext();
    const land = async () => {
      const kept = Object.entries(headers).filter(([k]) => !k.startsWith(":") && k !== "content-length" && k !== "accept-encoding");
      expect((await late.post(url, { headers: Object.fromEntries(kept), data })).status()).toBe(200);
    };
    await land();
    expect(await checkinsOf(rider), "the newer time back must stand").toEqual([{ status: "active", hours: 1 }]);
    await page.reload();
    await button(page, lang, "I'm back safe").click();
    await expect(startTitle(page, lang)).toBeVisible();
    // Nor does it start a check-in nobody can end, once the rider is back.
    await land();
    expect((await checkinsOf(rider)).map((c) => c.status)).toEqual(["done"]);
    await late.dispose();
  });

  test(`${lang}: with the cell number banner open, the buttons stay where they first showed`, async ({ page }, info) => {
    const { rider, watcher } = await riderAndWatcher(page, lang);
    await checkinRunning(page, rider, watcher);
    const buttons = page.locator("main form button");
    const places = async () => [(await buttons.first().boundingBox())!.y, (await buttons.last().boundingBox())!.y].map(Math.round);
    const moved: string[] = [];
    for (const width of info.project.name === "laptop" ? [768, 1024, 1440] : [320, 344, 360, 375, 390, 412, 430]) {
      await page.setViewportSize({ width, height: 800 });
      let arrive = () => {};
      const arrived = new Promise<void>((done) => { arrive = done; });
      await page.route(/\/_next\/static\/.*\.js/, async (route) => { await arrived; await route.continue(); });
      await page.goto("/ride/safety", { waitUntil: "commit" });
      await expect(buttons).toHaveCount(2);
      await expect(buttons.last()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const first = await places();
      arrive();
      await expect(page.getByText(say(lang, "Check-in is on."))).toBeVisible();
      await expect(page.locator("main")).toContainText(/\d+:\d\d/);
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("link", { name: say(lang, "Add it"), exact: true })).toBeVisible();
      const last = await places();
      if (String(first) !== String(last)) moved.push(`${width} px: ${first} to ${last}`);
      await page.unrouteAll({ behavior: "wait" });
    }
    expect(moved).toEqual([]);
  });
}
