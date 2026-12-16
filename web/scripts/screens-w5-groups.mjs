// Dev-only: phone and laptop screenshots + axe for the Wave 5 groups screens (groups, group chat, barn
// announcements, Meet, fan games). Same setup as scripts/screens-r8.mjs (mock-supabase.mjs + mock-services.mjs,
// app built against them), then:
//   BASE_URL=http://localhost:3811 MOCK_SUPABASE=http://localhost:4812 OUT=/path PREFIX=w5g node scripts/screens-w5-groups.mjs [name-filter]
// Sample data: scripts/mock-w5/groups.mjs (GET /__w5groups?mode=normal|empty|missing|fail&meet=on|off|minor).
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w5g";
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const id = (n) => `85000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SCREENS = [
  // groups
  { name: "groups", path: "/groups" },
  { name: "groups-empty", path: "/groups", mode: "empty" },
  { name: "groups-off", path: "/groups", mode: "missing" },
  { name: "groups-error", path: "/groups", mode: "fail" },
  { name: "groups-find", path: "/groups?show=find" },
  { name: "groups-find-none", path: "/groups?show=find&q=nothing", mode: "empty" },
  { name: "groups-new", path: "/groups/new" },
  { name: "groups-new-owners", path: "/groups/new", run: async (page) => { await page.getByLabel("Horse owners group").check(); } },
  { name: "group", path: "/groups/sample-valley-barrel-club" },
  { name: "group-empty", path: "/groups/sample-valley-barrel-club", mode: "empty" },
  { name: "group-error", path: "/groups/sample-valley-barrel-club", mode: "fail" },
  { name: "group-members", path: "/groups/sample-valley-barrel-club?show=members" },
  { name: "group-report", path: "/groups/sample-valley-barrel-club", run: async (page) => {
      await page.locator("article summary", { hasText: "Report" }).first().click();
      await page.getByLabel("Spam or a scam").first().check();
    } },
  { name: "group-not-member", path: "/groups/sample-trail-riders" },
  { name: "group-rescue-donate", path: "/groups/sample-hope-horse-rescue" },
  { name: "group-owners", path: "/groups/owners-of-sample-fast-filly?show=members" },
  { name: "group-not-here", path: "/groups/no-such-group" },
  { name: "group-chat", path: "/groups/sample-valley-barrel-club/chat", bottom: true },
  { name: "group-chat-empty", path: "/groups/sample-valley-barrel-club/chat", mode: "empty" },
  { name: "group-chat-not-member", path: "/groups/sample-trail-riders/chat" },
  // barn announcements
  { name: "announcements", path: "/barn-announcements" },
  { name: "announcements-empty", path: "/barn-announcements", mode: "empty" },
  { name: "announcements-off", path: "/barn-announcements", mode: "missing" },
  { name: "announcements-error", path: "/barn-announcements", mode: "fail" },
  // meet
  { name: "meet", path: "/meet" },
  { name: "meet-matches", path: "/meet?show=matches" },
  { name: "meet-empty", path: "/meet", mode: "empty" },
  { name: "meet-off", path: "/meet", meet: "off" },
  { name: "meet-minor-404", path: "/meet", meet: "minor" },
  { name: "meet-not-on", path: "/meet", mode: "missing" },
  // fan games
  { name: "fan", path: "/fan" },
  { name: "fan-empty", path: "/fan", mode: "empty" },
  { name: "fan-off", path: "/fan", mode: "missing" },
  { name: "fan-error", path: "/fan", mode: "fail" },
  { name: "fan-stable", path: `/fan?event=${id(601)}` },
  { name: "fan-stable-empty", path: `/fan?event=${id(601)}`, mode: "empty" },
  { name: "fan-board", path: `/fan?event=${id(602)}&tab=board` },
  { name: "fan-judge", path: `/fan?event=${id(602)}&tab=judge` },
  { name: "fan-judge-no-runs", path: `/fan?event=${id(602)}&tab=judge&class=${id(702)}` },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await fetch(`${MOCK}/__w5groups?mode=${s.mode ?? "normal"}&meet=${s.meet ?? "on"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) { try { await s.run(page); } catch (e) { bad++; console.log(`STEP FAIL ${s.name}-${size}: ${String(e.message).split("\n")[0]}`); } }
    if (s.bottom) await page.evaluate(() => { const m = document.querySelector("main"); if (m) m.scrollTop = m.scrollHeight; });
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: size === "laptop" });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await fetch(`${MOCK}/__w5groups?mode=normal&meet=on`);
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
