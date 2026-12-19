// Dev-only: phone and laptop screenshots of the People screens (shared ownership and roles), with an axe check on each.
// Same setup as scripts/screens-r2.mjs (mock-supabase + mock-services + the built app). Sample data: scripts/mock-data-r5.mjs.
//   BASE_URL=http://localhost:3511 MOCK_SUPABASE=http://localhost:4511 OUT=/path PREFIX=r5 node scripts/screens-r5.mjs [name-regex]
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "r5";
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const N = "name=SAMPLE%20BRISK%20ARROW";
const H = "/horses/5447175";
const SAID = encodeURIComponent("Jess is buying 20% of Doc from me");
const SCREENS = [
  { name: "people", path: `${H}?${N}&tab=people` },
  { name: "people-empty", path: `${H}?${N}&tab=people`, mock: "mode=empty" },
  { name: "people-error", path: `${H}?${N}&tab=people`, mock: "mode=fail" },
  { name: "add", path: `${H}/people/new?${N}&who=twin` },
  { name: "manage", path: `${H}/people/60000000-0000-4000-8000-000000000005?${N}` },
  { name: "chat", path: `${H}/people/shares?${N}&said=${SAID}&buyer=Jess%20M.&pct=20&from=60000000-0000-4000-8000-000000000002`, mock: "mode=before" },
  { name: "inbox", path: "/needs-you" },
  { name: "inbox-empty", path: "/needs-you", mock: "mode=empty" },
  { name: "inbox-error", path: "/needs-you", mock: "mode=fail" },
  { name: "sell", path: `${H}/people/sell?${N}`, mock: "sale=1" },
  { name: "sell-form", path: `${H}/people/sell?${N}` },
  { name: "biz", path: "/profiles/twin-pines-training/people" },
  { name: "biz-horses", path: "/profiles/twin-pines-training/people?tab=horses" },
  { name: "history", path: `${H}/people/history?${N}` },
  { name: "claim", path: "/profiles/high-sky-quarter-horses/claim" },
  { name: "dispute", path: "/profiles/sample-ridge-ranch/claim" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await fetch(`${MOCK}/__r5?mode=normal&sale=0`);
    if (s.mock) await fetch(`${MOCK}/__r5?${s.mock}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    // The app scrolls inside <main>; let the page grow so the shot shows the whole screen.
    await page.addStyleTag({ content: ".h-dvh{height:auto!important;overflow:visible!important} main{overflow:visible!important}" });
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: true });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await fetch(`${MOCK}/__r5?mode=normal&sale=0`);
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
