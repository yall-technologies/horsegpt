// Dev-only: phone and laptop screenshots + axe for the social screens (feed, posts, messages, notifications).
// Same setup as scripts/screens-r2.mjs (mock-supabase.mjs + mock-services.mjs, app built against them), then:
//   BASE_URL=http://localhost:3811 MOCK_SUPABASE=http://localhost:4812 OUT=/path PREFIX=r8 node scripts/screens-r8.mjs [name-filter]
// Sample data: scripts/mock-data-r8.mjs (GET /__r8?mode=empty|missing|fail switches the states).
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "r8";
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const id = (n) => `80000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SCREENS = [
  { name: "feed", path: "/feed" },
  { name: "feed-everyone", path: "/feed?show=everyone" },
  { name: "feed-empty", path: "/feed", mode: "empty" },
  { name: "feed-off", path: "/feed", mode: "missing" },
  { name: "feed-error", path: "/feed", mode: "fail" },
  { name: "post", path: `/feed/${id(1)}` },
  { name: "post-report", path: `/feed/${id(2)}?report=1` },
  { name: "post-mine", path: `/feed/${id(5)}` },
  { name: "compose", path: "/feed/new" },
  { name: "compose-filled", path: `/feed/new?result=${id(501)}&event=44444444-4444-4444-8444-444444444444`, run: async (page) => {
      await page.getByLabel("Your post").fill("Clean run tonight in the 1D. Thanks @cedar-draw for the help.");
      await page.getByLabel(/Everyone on HorseGPT/).check();
    } },
  { name: "messages", path: "/messages" },
  { name: "messages-requests", path: "/messages?box=requests" },
  { name: "messages-empty", path: "/messages", mode: "empty" },
  { name: "messages-error", path: "/messages", mode: "fail" },
  { name: "conversation", path: `/messages/${id(701)}`, bottom: true },
  { name: "conversation-request", path: `/messages/${id(705)}` },
  { name: "conversation-report", path: `/messages/${id(705)}`, run: async (page) => {
      await page.locator("summary", { hasText: "Report" }).first().click();
      await page.getByLabel("Spam or a scam").check();
    } },
  { name: "conversation-waiting", path: `/messages/${id(704)}` },
  { name: "message-new", path: "/messages/new?q=sample" },
  { name: "message-new-to", path: "/messages/new?member=2106" },
  { name: "notifications", path: "/notifications" },
  { name: "notifications-empty", path: "/notifications", mode: "empty" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await fetch(`${MOCK}/__r8?mode=${s.mode ?? "normal"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page);
    if (s.bottom) await page.evaluate(() => { const m = document.querySelector("main"); if (m) m.scrollTop = m.scrollHeight; });
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    await page.screenshot({ path: file, type: "jpeg", quality: 82 });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await fetch(`${MOCK}/__r8?mode=normal`);
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
