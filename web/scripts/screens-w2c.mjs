// Dev-only: phone and laptop screenshots of the wave 2 group c screens (vitals chart, medicine plans, laminitis checklist,
// outbreak alerts, first aid, money and the care report) with an accessibility check (axe) on each.
//   MOCK_SUPABASE_PORT=55800 node scripts/mock-supabase.mjs &      (sample rows from scripts/mock-w2c.mjs)
//   build, then start the app: NEXT_PUBLIC_SUPABASE_URL=http://localhost:55800 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock PORT=55801 npm run start
//   BASE_URL=http://localhost:55801 MOCK_SUPABASE=http://localhost:55800 OUT=/path PREFIX=w2c [ONLY=regex] [CHROME=/path/to/chrome] node scripts/screens-w2c.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:55801";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55800";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w2c";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const PEPPER = "/care/11111111-1111-4111-8111-000000000003";
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const open = async (p, name) => { await p.getByRole("button", { name }).first().click(); await p.waitForTimeout(300); };

const SCREENS = [
  { name: "vitals-chart", path: `${PEPPER}#vitals`, full: true },
  { name: "vitals-empty", path: `${PEPPER}#vitals`, mode: "empty", full: true },
  { name: "vitals-log", path: PEPPER, run: async (p) => {
      await open(p, "Log vitals or weight");
      await p.getByLabel("Temperature", { exact: true }).fill("103.4"); await p.getByLabel("Pulse", { exact: true }).fill("62");
      await p.getByRole("button", { name: "Save reading" }).click(); await p.getByText(/^Saved for/).waitFor();
    } },
  { name: "medicine-plan", path: `${PEPPER}#medications`, full: true, run: async (p) => {
      await open(p, "Start a medicine plan");
      const d = p.getByRole("dialog");
      await d.getByLabel("Medicine").fill("Sample Bute paste"); await d.getByLabel("Amount per dose").fill("1"); await d.getByLabel("Unit").fill("g");
      await d.getByLabel("How", { exact: true }).selectOption("oral"); await d.getByLabel("Number of doses").fill("4"); await d.getByLabel("Hours apart").fill("12");
      await d.getByRole("button", { name: "Start plan" }).click(); await p.getByText(/^Started:/).waitFor(); await p.keyboard.press("Escape");
      await p.getByRole("button", { name: "Given: dose 1 of Sample Bute paste" }).click(); await p.getByText("1 of 4 given").waitFor();
    } },
  { name: "medicine-form", path: PEPPER, run: async (p) => { await open(p, "Start a medicine plan"); } },
  { name: "vitals-error", path: PEPPER, mode: "fail" },
  { name: "vitals-missing", path: PEPPER, mode: "missing", full: true },
  { name: "health-hub", path: "/health" },
  { name: "first-aid", path: "/health/first-aid" },
  { name: "first-aid-colic", path: "/health/first-aid/colic", full: true },
  { name: "laminitis", path: "/health/laminitis", full: true },
  { name: "laminitis-now", path: "/health/laminitis", full: true, run: async (p) => { await p.getByLabel("Strong, pounding pulse").check(); await p.getByLabel("Overweight (body score 7 or more of 9)").check(); } },
  { name: "alerts", path: "/health/alerts", full: true },
  { name: "alerts-admin", path: "/health/alerts", admin: true, full: true },
  { name: "alerts-empty", path: "/health/alerts?state=CA" },
  { name: "alerts-error", path: "/health/alerts", mode: "fail" },
  { name: "alerts-missing", path: "/health/alerts", mode: "missing" },
  { name: "money", path: "/money", full: true },
  { name: "money-add-split", path: "/money", run: async (p) => {
      await open(p, "Add an expense");
      await p.getByLabel("Amount ($)").fill("120.50"); await p.getByLabel("Category").selectOption("vet");
      await p.getByLabel("Sample Pepper").check(); await p.getByLabel("Sample Tuff").check();
    } },
  { name: "money-empty", path: "/money", mode: "empty" },
  { name: "money-error", path: "/money", mode: "fail" },
  { name: "money-missing", path: "/money", mode: "missing" },
  { name: "report-print", path: `${PEPPER}/report`, full: true },
  { name: "report-empty", path: `${PEPPER}/report`, mode: "empty" },
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await fetch(`${MOCK}/__w2c?mode=${s.mode ?? "normal"}&admin=${s.admin ? 1 : 0}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP, timezoneId: "America/Chicago" });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
    const page = await ctx.newPage();
    try {
      await page.goto(s.path, { waitUntil: "networkidle" });
      if (s.run) await s.run(page);
      await page.waitForTimeout(300);
    } catch (e) { console.log(`RUN  ${s.name}-${size}: ${e.message.split("\n")[0]}`); bad++; }
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    if (s.full) await page.addStyleTag({ content: "body, body > div, .h-dvh { height: auto !important; overflow: visible !important; } main { overflow: visible !important; }" });
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: Boolean(s.full) });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await fetch(`${MOCK}/__w2c?mode=normal`);
await browser.close();
console.log(bad ? `${bad} problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
