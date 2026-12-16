// Dev-only: phone and laptop screenshots of the riding tools (goals, arena designer, lesson horses, weather,
// foal colors, settings, Today and All areas cards) with an accessibility check (axe) on each.
//   MOCK_SUPABASE_PORT=55411 node scripts/mock-supabase.mjs &      (sample rows from scripts/mock-riding.mjs)
//   build, then start the app with NEXT_PUBLIC_SUPABASE_URL=http://localhost:55411 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock
//     WEATHER_API_BASE=http://localhost:55411/weather GEOCODE_API_BASE=http://localhost:55411/geo PORT=55412 npm run start
//   BASE_URL=http://localhost:55412 MOCK_SUPABASE=http://localhost:55411 OUT=... PREFIX=md [ONLY=regex] node scripts/screens-d.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:55412";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55411";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "md";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const setMode = async (s) => {
  await fetch(`${MOCK}/__care?mode=${s.mode ?? "normal"}`);
  await fetch(`${MOCK}/__riding?missing=${s.missing ? 1 : 0}`);
  await fetch(`${MOCK}/__weather?mode=${s.weather ?? "normal"}`);
};

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const firstLayout = async (p) => { await p.goto("/arena", { waitUntil: "networkidle" }); await p.getByRole("link", { name: "Home arena cloverleaf" }).click(); await p.waitForURL(/\/arena\/[0-9a-f-]{36}$/); await p.waitForLoadState("networkidle"); };

const SCREENS = [
  { name: "today", path: "/today" },
  { name: "today-hot", path: "/today", weather: "hot" },
  { name: "areas-tools", path: "/areas" },
  { name: "goals", path: "/goals" },
  { name: "goals-full", path: "/goals", full: true, run: async (p) => { for (const d of await p.locator("details summary").all()) await d.click(); } },
  { name: "goals-empty", path: "/goals", mode: "empty" },
  { name: "goals-add", path: "/goals", run: async (p) => { await p.getByRole("button", { name: "Add a goal" }).click(); await p.waitForTimeout(250); } },
  { name: "goals-logged", path: "/goals", run: async (p) => { await p.getByRole("button", { name: "Log 1 today" }).first().click(); await p.getByText(/^Logged on/).waitFor(); } },
  { name: "goals-error", path: "/goals", mode: "fail" },
  { name: "goals-missing", path: "/goals", missing: true },
  { name: "arena-list", path: "/arena" },
  { name: "arena-empty", path: "/arena", mode: "empty" },
  { name: "arena-editor", path: "/arena", run: firstLayout },
  { name: "arena-editor-full", path: "/arena", full: true, run: async (p) => { await firstLayout(p); await p.getByText("Cloverleaf distances").click(); } },
  { name: "arena-selected", path: "/arena", run: async (p) => { await firstLayout(p); await p.getByRole("button", { name: /^Barrel 3,/ }).focus(); await p.keyboard.press("ArrowUp"); } },
  { name: "arena-print", path: "/arena", run: async (p) => { await firstLayout(p); await p.getByRole("link", { name: "Print" }).click(); await p.waitForURL(/print$/); await p.waitForLoadState("networkidle"); } },
  { name: "lesson-horses", path: "/lesson-horses" },
  { name: "lesson-horses-full", path: "/lesson-horses", full: true },
  { name: "lesson-log-warning", path: "/lesson-horses", run: async (p) => { await p.getByRole("listitem").filter({ hasText: "Pepper" }).getByRole("button", { name: "Log a lesson" }).click(); await p.waitForTimeout(250); } },
  { name: "lesson-limits", path: "/lesson-horses", run: async (p) => { await p.getByRole("button", { name: "Add a lesson horse" }).click(); await p.waitForTimeout(250); } },
  { name: "lesson-empty", path: "/lesson-horses", mode: "empty" },
  { name: "lesson-error", path: "/lesson-horses", mode: "fail" },
  { name: "weather", path: "/weather" },
  { name: "weather-cold", path: "/weather", weather: "cold" },
  { name: "weather-hot", path: "/weather", weather: "hot" },
  { name: "weather-down", path: "/weather", weather: "down" },
  { name: "weather-none", path: "/weather", mode: "empty" },
  { name: "genetics", path: "/genetics" },
  { name: "genetics-full", path: "/genetics", full: true },
  { name: "genetics-frame", path: "/genetics", run: async (p) => {
      await p.getByLabel("Start from a color").first().selectOption("Bay frame overo");
      await p.getByLabel("Start from a color").nth(1).selectOption("Chestnut frame overo");
      await p.getByRole("heading", { name: "Foal colors" }).scrollIntoViewIfNeeded();
    } },
  { name: "settings", path: "/settings" },
  { name: "settings-saved", path: "/settings", run: async (p) => { await p.getByRole("button", { name: "All metric" }).click(); await p.getByRole("button", { name: "Save units" }).click(); await p.getByText("Units saved").waitFor(); } },
  { name: "care-metric", path: "/care/11111111-1111-4111-8111-000000000001?tab=vet", run: async (p) => {
      await p.goto("/settings"); await p.getByRole("button", { name: "All metric" }).click(); await p.getByRole("button", { name: "Save units" }).click(); await p.getByText("Units saved").waitFor();
      await p.goto("/care/11111111-1111-4111-8111-000000000001?tab=vet", { waitUntil: "networkidle" });
    } },
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (s.only && s.only !== size) continue;
    if (ONLY && !ONLY.test(s.name)) continue;
    await setMode(s);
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
await setMode({});
// Put the sample units back (a screen above switched them to metric).
await fetch(`${MOCK}/__care?mode=normal`);
await browser.close();
console.log(bad ? `${bad} problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
