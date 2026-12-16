// Dev-only: phone and laptop screenshots of the barn and horse care screens (Today, horse health, calendar,
// All areas, area pages) with an accessibility check (axe) on each. Same setup as scripts/screens.mjs:
//   MOCK_SUPABASE_PORT=4011 node scripts/mock-supabase.mjs &   (sample barn from scripts/mock-care.mjs)
//   build and start the app against it, then:
//   OUT=/path/to/folder PREFIX=r3 CHROME=/usr/bin/google-chrome ONLY=today node scripts/screens-care.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "r3";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const mode = (m) => fetch(`${MOCK}/__care?mode=${m}`);
const DASH = "11111111-1111-4111-8111-000000000001";
const LONG = "11111111-1111-4111-8111-000000000007";

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const SCREENS = [
  { name: "today", path: "/today" },
  { name: "today-full", path: "/today", full: true },
  { name: "today-answered", path: "/today", run: async (p) => {
      await p.getByRole("button", { name: "Remind me in 3 days" }).first().click();
      await p.getByText("OK. I'll remind you").first().waitFor();
    } },
  { name: "today-empty", path: "/today", mode: "empty" },
  { name: "today-error", path: "/today", mode: "fail" },
  { name: "quick-add", path: "/today", run: async (p) => { await p.getByRole("button", { name: "Quick add" }).click(); await p.waitForTimeout(300); } },
  { name: "health-vaccines", path: `/care/${DASH}?tab=vaccines` },
  { name: "health-vaccines-full", path: `/care/${DASH}?tab=vaccines`, full: true },
  { name: "health-farrier", path: `/care/${DASH}?tab=farrier` },
  { name: "health-helper-date", path: "/care/11111111-1111-4111-8111-000000000003?tab=vaccines", only: "laptop", run: async (p) => { await p.getByRole("button", { name: "Pick a date" }).first().click(); } },
  { name: "health-long", path: `/care/${LONG}?tab=vaccines` },
  { name: "health-500", path: `/care/${DASH}?tab=vet`, mode: "big", full: true, only: "laptop" },
  { name: "add-record", path: `/care/${DASH}?tab=vaccines&add=vaccine` },
  { name: "calendar", path: "/calendar" },
  { name: "calendar-week", path: "/calendar?view=week", only: "laptop" },
  { name: "calendar-list", path: "/calendar?view=list", only: "laptop" },
  { name: "calendar-filtered", path: `/calendar?area=vaccines&area=health&horse=${DASH}` },
  { name: "calendar-empty", path: "/calendar", mode: "empty" },
  { name: "add-event", path: "/calendar?add=1" },
  { name: "areas", path: "/areas" },
  { name: "area-feed", path: "/areas/feed" },
  { name: "area-money", path: "/areas/money" },
  { name: "area-pedigree", path: "/areas/pedigree" },
  { name: "care-index", path: "/care" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (s.only && s.only !== size) continue;
    if (ONLY && !ONLY.test(s.name)) continue;
    await mode(s.mode ?? "normal");
    const ctx = await browser.newContext({ ...opts, baseURL: APP, timezoneId: "America/Chicago" });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page);
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    if (s.full) {
      // The app scrolls inside <main>; let it grow so the whole page is in the picture.
      await page.addStyleTag({ content: "body, body > div, .h-dvh { height: auto !important; overflow: visible !important; } main { overflow: visible !important; }" });
    }
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: Boolean(s.full) });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await mode("normal");
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
