import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { gunzipSync } from "node:zlib";
import { checkA11y, signUpMember } from "./helpers";

// "No" to usage tracking counts at once. These run the real PostHog code in the page and watch everything the browser
// sends to it. The address is made up and answered here, so nothing leaves the test.
const COUNTER = "https://usage.test";
const KEY = "phc_usage_choice_test";
const LONGER_THAN_POSTHOG_WAITS = 4500; // it holds events for 3 seconds before sending them

type Setup = { asksNotToTrack?: boolean; storage?: "blocked" | "full" };

/** Switches usage tracking on for this browser (the test build has no key) and lists each event it sends. */
async function watchUsage(context: BrowserContext, setup: Setup = {}) {
  const sent: string[] = [];
  await context.route(`${COUNTER}/**`, async (route) => {
    const body = route.request().postDataBuffer();
    if (body?.length) {
      const text = (body[0] === 0x1f ? gunzipSync(body) : body).toString("utf8");
      sent.push(...[...text.matchAll(/"event":"([^"]+)"/g)].map((m) => m[1]));
      if (!text.includes('"event"')) sent.push("unread");
    } else if (route.request().method() !== "OPTIONS") sent.push(route.request().url());
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
  });
  await context.addInitScript(({ key, host, s }) => {
    Object.assign(window, { process: { env: { NEXT_PUBLIC_POSTHOG_KEY: key, NEXT_PUBLIC_POSTHOG_HOST: host } } });
    // PostHog doesn't count robots, and it knows one by either of these (GitHub's browser names itself HeadlessChrome).
    Object.defineProperty(navigator, "webdriver", { get: () => false });
    Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
    if (s.asksNotToTrack) Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true });
    if (s.storage) {
      const no = () => { throw new DOMException("can't keep it", s.storage === "full" ? "QuotaExceededError" : "SecurityError"); };
      Storage.prototype.setItem = no;
      if (s.storage === "blocked") Storage.prototype.getItem = no;
    }
  }, { key: KEY, host: COUNTER, s: setup });
  return sent;
}

/** Switches error reports on for this browser and lists each thing it sends: its kind and its text. */
async function watchReports(context: BrowserContext) {
  const sent: { kind: string; text: string }[] = [];
  await context.route("https://errors.test/**", async (route) => {
    const text = route.request().postData() ?? "";
    sent.push(...[...text.matchAll(/^\{"type":"([^"]+)"/gm)].map((m) => ({ kind: m[1], text })));
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}", headers: { "access-control-allow-origin": "*" } });
  });
  await context.addInitScript(() => {
    Object.assign(window, { process: { env: { NEXT_PUBLIC_SENTRY_DSN: "https://test@errors.test/1" } }, SENTRY_RELEASE: { id: "test" } });
    Math.random = () => 0.01; // a report sent for 1 page in 10 would be sent for every page
  });
  return sent;
}

const leftBehind = async (page: Page) => [
  ...(await page.context().cookies()).map((c) => c.name),
  ...(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)])),
].filter((n) => /^(ph_|hg-visit-days|hg-counted)/.test(n));

const notice = (page: Page) => page.getByRole("region", { name: "Cookies" });
const box = (page: Page) => page.getByRole("checkbox", { name: /Let HorseGPT count which features I use/ });

/** Taps around inside the page, leaves it, and comes back: every moment PostHog would normally send something. */
async function useTheSite(page: Page) {
  await page.locator("h1").first().click();
  await page.getByRole("contentinfo").getByRole("link").first().click();
  await page.waitForTimeout(LONGER_THAN_POSTHOG_WAITS);
  await page.reload();
  await page.locator("h1").first().click();
  await page.waitForTimeout(LONGER_THAN_POSTHOG_WAITS);
}

test("Decline stops usage tracking at once, even what was still waiting to be sent", async ({ page, context }) => {
  const sent = await watchUsage(context);
  await page.goto("/legal");
  await expect.poll(() => sent.length).toBeGreaterThan(0); // it runs until somebody says no
  expect(await leftBehind(page)).not.toEqual([]);

  await page.locator("h1").first().click(); // counted, and still waiting when Decline is tapped
  const before = sent.length;
  await notice(page).getByRole("button", { name: "Decline" }).click();
  await expect(notice(page)).toHaveCount(0);
  expect.soft(await leftBehind(page)).toEqual([]);
  await useTheSite(page);
  expect(sent.slice(before)).toEqual([]);
  expect(await leftBehind(page)).toEqual([]);
});

test("a no in one tab stops the other tab too", async ({ page, context }) => {
  const sent = await watchUsage(context);
  await page.goto("/legal");
  const other = await context.newPage();
  await other.goto("/legal");
  await expect.poll(() => sent.filter((e) => e === "$pageview").length).toBeGreaterThan(1);
  await other.locator("h1").first().click();
  const before = sent.length;
  await notice(page).getByRole("button", { name: "Decline" }).click();
  await expect(notice(other)).toHaveCount(0); // the other tab has heard it
  await other.locator("h1").first().click();
  await other.waitForTimeout(LONGER_THAN_POSTHOG_WAITS);
  await other.reload();
  await other.waitForTimeout(LONGER_THAN_POSTHOG_WAITS);
  expect(sent.slice(before)).toEqual([]);
});

test("Accept keeps it on", async ({ page, context }) => {
  const sent = await watchUsage(context);
  await page.goto("/legal");
  await notice(page).getByRole("button", { name: "Accept" }).click();
  await expect(notice(page)).toHaveCount(0);
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  const before = sent.length;
  await page.reload();
  await expect.poll(() => sent.length).toBeGreaterThan(before);
});

test("a no from before this fix is cleaned up on the next visit", async ({ page, context }) => {
  await page.goto("/legal");
  await page.evaluate((k) => {
    localStorage.setItem("hg-cookie-notice-ok", "0");
    localStorage.setItem(`ph_${k}_posthog`, "{}");
    document.cookie = `ph_${k}_posthog=old; path=/`;
  }, KEY);
  const sent = await watchUsage(context);
  await page.reload();
  await expect.poll(() => leftBehind(page)).toEqual([]);
  expect(sent).toEqual([]);
});

// It would forget a no on the next page, so it is never counted: not before an answer, not after one, not after a reload.
for (const storage of ["blocked", "full"] as const) {
  test(`a browser whose storage is ${storage} is never counted`, async ({ page, context }) => {
    const sent = await watchUsage(context, { storage });
    await page.goto("/legal");
    await page.locator("h1").first().click();
    await page.waitForTimeout(LONGER_THAN_POSTHOG_WAITS);
    await notice(page).getByRole("button", { name: "Decline" }).click();
    await expect(notice(page)).toHaveCount(0);
    await useTheSite(page);
    expect(sent).toEqual([]);
    expect(await leftBehind(page)).toEqual([]);
  });
}

test("the notice says error reports go on after Decline", async ({ page }) => {
  await page.goto("/legal");
  await expect(notice(page)).toContainText("If you decline, we still get an error report when something breaks.");
});

// "Page not found" is the one screen with both the notice and the Ask AI button, which floats over the page on a laptop.
test("neither cookie button is ever under the Ask AI button", async ({ page, context, baseURL }) => {
  await signUpMember(page, "usagecovered");
  for (const lang of ["en", "es"]) {
    await context.addCookies([{ name: "hg_lang", value: lang, url: baseURL! }]);
    for (const width of [page.viewportSize()!.width, 360, 768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/events/nothing-here");
      await expect(page.getByTestId("page-helper-open")).toBeVisible();
      const buttons = page.locator("section").filter({ has: page.locator('a[href="/legal/cookies"]') }).getByRole("button");
      await expect(buttons).toHaveCount(2);
      await expect(page.getByText(lang === "es" ? "Si rechazas, igual recibimos un informe de error cuando algo falla." : "If you decline, we still get an error report when something breaks.")).toBeAttached();
      // Every place a scroll can stop, a little at a time: whenever a button's middle and ends show, a tap there reaches it.
      const covered = await buttons.evaluateAll((all) => {
        const main = document.getElementById("main")!, bad: string[] = [];
        let looked = 0;
        for (let top = 0; top <= main.scrollHeight - main.clientHeight; top += 8) {
          main.scrollTop = top;
          const view = main.getBoundingClientRect();
          for (const b of all) {
            const r = b.getBoundingClientRect(), y = r.top + r.height / 2;
            if (r.top < view.top || r.bottom > view.bottom) continue;
            looked++;
            for (const x of [r.left + 4, r.left + r.width / 2, r.right - 4]) if (!b.contains(document.elementFromPoint(x, y))) bad.push(`${b.textContent} at ${top}`);
          }
        }
        return looked ? bad : ["never in view"];
      });
      expect(covered, `${lang}, ${width} wide`).toEqual([]);
    }
  }
});

test("Settings: a browser that forgets the choice says so, and error reports are named", async ({ page, context }) => {
  await signUpMember(page, "usageforgets");
  const sent = await watchUsage(context, { storage: "full" });
  await page.goto("/settings");
  await expect(page.getByText("Your browser won't remember this choice, so usage tracking stays off here.")).toBeVisible();
  await expect(box(page)).toBeDisabled();
  await expect(box(page)).not.toBeChecked();
  await expect(page.getByText("Error reports are separate: we still get one when something breaks, whatever you pick here.")).toBeVisible();
  expect(sent).toEqual([]);
});

test("Settings: a member sees the choice, turns it off, and can turn it back on", async ({ page, context }) => {
  await signUpMember(page, "usage");
  const sent = await watchUsage(context);
  await page.goto("/settings");
  await expect(box(page)).toBeChecked();
  await expect(page.getByText("Usage tracking is on in this browser.")).toBeVisible();
  await expect.poll(() => sent.length).toBeGreaterThan(0);

  await page.locator("h1").first().click();
  const before = sent.length;
  await box(page).uncheck();
  await expect(page.getByText("Usage tracking is off in this browser.")).toBeVisible();
  expect(await leftBehind(page)).toEqual([]);
  await page.locator("h1").first().click();
  await page.waitForTimeout(LONGER_THAN_POSTHOG_WAITS);
  await page.reload();
  await expect(box(page)).not.toBeChecked();
  await page.waitForTimeout(LONGER_THAN_POSTHOG_WAITS);
  expect(sent.slice(before)).toEqual([]);
  await checkA11y(page, "settings privacy choices");

  await box(page).check(); // off when the page opened
  await expect.poll(() => sent.length).toBeGreaterThan(before);
  await box(page).uncheck();
  const again = sent.length;
  await box(page).check(); // off and on again without leaving the page
  await page.locator("h1").first().click();
  await expect.poll(() => sent.length).toBeGreaterThan(again);
});

test("Settings: a browser that asks not to be tracked is never counted, and Spanish says why", async ({ page, context, baseURL }) => {
  await signUpMember(page, "usagees");
  const sent = await watchUsage(context, { asksNotToTrack: true });
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto("/settings");
  const caja = page.getByRole("checkbox", { name: /Permitir que HorseGPT cuente qué funciones uso/ });
  await expect(page.getByRole("heading", { name: "Opciones de privacidad" })).toBeVisible();
  await expect(caja).toBeDisabled();
  await expect(caja).not.toBeChecked();
  await expect(page.getByText("Tu navegador pide a los sitios que no te rastreen, así que esto se queda desactivado.")).toBeVisible();
  await page.waitForTimeout(LONGER_THAN_POSTHOG_WAITS);
  expect(sent).toEqual([]);
  expect(await leftBehind(page)).toEqual([]);
});

for (const [who, says] of [["after Decline", false], ["when the browser asks not to be tracked", true]] as const) {
  test(`the error service hears about errors only ${who}`, async ({ page, context }) => {
    const sent = await watchReports(context);
    if (says) await context.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true }));
    await page.goto("/legal");
    if (!says) await notice(page).getByRole("button", { name: "Decline" }).click();
    await page.getByRole("contentinfo").getByRole("link").first().click();
    await page.waitForTimeout(2500); // page speed goes out about a second after a page settles
    for (const path of ["/legal/terms", "/legal/privacy", "/join/s3cretcode?email=s3cret%40example.com"]) {
      await page.goto(path);
      await page.waitForTimeout(2500);
    }
    expect(sent.map((r) => r.kind)).toEqual([]);

    await page.evaluate(() => { setTimeout(() => { throw new Error("broke at /join/s3cretcode"); }, 0); });
    await expect.poll(() => sent.map((r) => r.kind)).toEqual(["event"]);
    expect(sent[0].text).toContain("broke at /join/[code]");
    expect(sent[0].text).not.toContain("s3cret");
    expect(sent[0].text).toContain('"infer_ip":"never"');
  });
}
