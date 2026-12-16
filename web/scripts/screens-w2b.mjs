// Dev-only: phone and laptop screenshots of the barn care screens (checklists, feed board, stalls and pastures, stock, tack,
// ration calculator, blanket advice, Today card) with an accessibility check (axe) on each.
//   MOCK_SUPABASE_PORT=55701 node scripts/mock-supabase.mjs &      (sample rows from scripts/mock-w2b.mjs)
//   build, then start the app with NEXT_PUBLIC_SUPABASE_URL=http://localhost:55701 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock
//     WEATHER_API_BASE=http://localhost:55701/weather GEOCODE_API_BASE=http://localhost:55701/geo WEATHER_CACHE_SECONDS=0 PORT=55702 npm run start
//   BASE_URL=http://localhost:55702 MOCK_SUPABASE=http://localhost:55701 OUT=... PREFIX=w2b [ONLY=regex] [CHROME=...] node scripts/screens-w2b.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:55702";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55701";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w2b";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const setMode = async (s) => {
  await fetch(`${MOCK}/__care?mode=${s.mode ?? "normal"}`);
  await fetch(`${MOCK}/__w2b?missing=${s.missing ? 1 : 0}`);
  await fetch(`${MOCK}/__weather?mode=${s.weather ?? "normal"}`);
};
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const dlg = (p) => p.getByRole("dialog");
const SCREENS = [
  { name: "barn", path: "/barn", full: true },
  { name: "barn-empty", path: "/barn", mode: "empty" },
  { name: "today", path: "/today" },
  { name: "checklists", path: "/barn/checklists" },
  { name: "checklists-full", path: "/barn/checklists", full: true },
  { name: "checklists-ticked", path: "/barn/checklists", run: async (p) => { await p.getByRole("checkbox", { name: "Morning feed" }).click(); await p.getByText("3 of 5 done").waitFor(); } },
  { name: "checklists-new", path: "/barn/checklists", run: async (p) => { await p.getByRole("button", { name: "Make a checklist" }).first().click(); await p.waitForTimeout(300); } },
  { name: "checklists-empty", path: "/barn/checklists", mode: "empty" },
  { name: "checklists-missing", path: "/barn/checklists", missing: true },
  { name: "checklists-error", path: "/barn/checklists", mode: "fail" },
  { name: "feed-board", path: "/barn/feed", full: true },
  { name: "feed-ticked", path: "/barn/feed", run: async (p) => { await p.getByRole("checkbox", { name: /^Rio, Morning/ }).click(); await p.waitForTimeout(500); } },
  { name: "feed-plans", path: "/barn/feed?view=plans", full: true },
  { name: "feed-add", path: "/barn/feed?view=plans", run: async (p) => { await p.getByRole("button", { name: "Add feed", exact: true }).click(); await p.waitForTimeout(300); } },
  { name: "feed-empty", path: "/barn/feed", mode: "empty" },
  { name: "feed-missing", path: "/barn/feed", missing: true },
  { name: "places", path: "/barn/places", full: true },
  { name: "places-move", path: "/barn/places", run: async (p) => { await p.getByRole("button", { name: "Move Pepper", exact: true }).click(); await p.waitForTimeout(300); } },
  { name: "places-history", path: "/barn/places", run: async (p) => { await p.getByRole("button", { name: "History for Pepper" }).click(); await p.waitForTimeout(300); } },
  { name: "places-new", path: "/barn/places", run: async (p) => { await p.getByRole("button", { name: "Add a turnout group" }).click(); await p.waitForTimeout(300); } },
  { name: "places-empty", path: "/barn/places", mode: "empty" },
  { name: "places-missing", path: "/barn/places", missing: true },
  { name: "stock", path: "/barn/stock", full: true },
  { name: "stock-add", path: "/barn/stock", run: async (p) => { await p.getByRole("button", { name: "Add stock" }).first().click(); await p.waitForTimeout(300); } },
  { name: "stock-empty", path: "/barn/stock", mode: "empty" },
  { name: "stock-missing", path: "/barn/stock", missing: true },
  { name: "tack", path: "/barn/tack", full: true },
  { name: "tack-add", path: "/barn/tack", run: async (p) => { await p.getByRole("button", { name: "Add tack" }).first().click(); await p.waitForTimeout(300); } },
  { name: "tack-empty", path: "/barn/tack", mode: "empty" },
  { name: "ration", path: "/tools/ration" },
  { name: "ration-result", path: "/tools/ration", full: true, run: async (p) => { await p.getByLabel(/Body weight/).fill("1100"); await p.getByLabel("How hard does the horse work?").selectOption("moderate"); await p.waitForTimeout(300); } },
  { name: "ration-heavy", path: "/tools/ration", full: true, run: async (p) => { await p.getByLabel(/Body weight/).fill("1000"); await p.getByLabel("How hard does the horse work?").selectOption("very_heavy"); await p.waitForTimeout(300); } },
  { name: "ration-bad", path: "/tools/ration", run: async (p) => { await p.getByLabel(/Body weight/).fill("40"); await p.waitForTimeout(300); } },
  { name: "weather-blanket", path: "/weather", full: true },
  { name: "weather-blanket-clipped", path: "/weather", full: true, run: async (p) => { await p.getByLabel("Clipped?").selectOption("full"); await p.getByLabel("Age").selectOption("senior"); await p.waitForTimeout(300); } },
  { name: "weather-blanket-cold", path: "/weather", weather: "cold", full: true },
  { name: "weather-blanket-hot", path: "/weather", weather: "hot", full: true },
];
void dlg;

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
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
await browser.close();
console.log(bad ? `${bad} problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
