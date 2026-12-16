// Dev-only: phone (390x844) and laptop (1440x900) screenshots + axe for the Plans page, at 2x.
// Same setup as scripts/screens-r2.mjs (app built and started against scripts/mock-supabase.mjs), then:
//   BASE_URL=http://localhost:3000 MOCK_SUPABASE=http://localhost:4011 OUT=/path PREFIX=w1a CHROME=/usr/bin/google-chrome node scripts/screens-plans.mjs
// Stripe is never called: the /api/billing/* routes are answered here.
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = (process.env.OUT ?? "screens").replace(/\/?$/, "/");
const PREFIX = process.env.PREFIX ?? "w1a";
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
};
const SCREENS = [
  { name: "plans", path: "/plans" }, // the app shell scrolls inside <main>, so this is the first screen
  { name: "plans-consent-error", path: "/plans", run: async (page) => {
      await page.getByRole("button", { name: "Continue to payment" }).click();
    }, scrollTo: "#checkout" },
  { name: "plans-business-yearly", path: "/plans", run: async (page) => {
      await page.getByText("Yearly", { exact: true }).click();
      await page.locator('label[data-plan="business"]').click();
      await page.getByLabel("Number of seats").fill("4");
      await page.getByRole("checkbox", { name: /Renews every year/ }).check();
    }, scrollTo: "#checkout" },
  { name: "plans-server-error", path: "/plans", run: async (page) => {
      await page.route("**/api/billing/checkout", (r) => r.fulfill({ status: 503, json: { error: "Paid plans aren't open yet." } }));
      await page.getByRole("checkbox", { name: /Renews every month/ }).check();
      await page.getByRole("button", { name: "Continue to payment" }).click();
      await page.getByRole("alert").filter({ hasText: "Paid plans aren't open yet." }).waitFor();
    }, scrollTo: "#checkout" },
  { name: "plans-replaces", path: "/plans", scrollTo: "#replaces-h" },
  { name: "plans-compare", path: "/plans", scrollTo: "text=Monthly cost, side by side" },
  { name: "plans-earn", path: "/plans", scrollTo: "#earn-h" },
  { name: "plans-paid", path: "/plans", mode: "plus" },
  { name: "plans-done", path: "/plans?checkout=done" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    await fetch(`${MOCK}/__plan?mode=${s.mode ?? "normal"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page);
    if (s.scrollTo) await page.locator(s.scrollTo).first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const file = `${OUT}${PREFIX}-${s.name}-${size}.png`;
    await page.screenshot({ path: file, fullPage: !!s.full });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical");
    if (v.length) bad++;
    console.log(`${file}  axe: ${v.length ? v.map((x) => x.id).join(", ") : "ok"}`);
    await ctx.close();
  }
}
await fetch(`${MOCK}/__plan?mode=normal`);
await browser.close();
process.exit(bad ? 1 : 0);
