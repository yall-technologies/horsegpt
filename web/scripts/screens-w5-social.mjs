// Dev-only: phone and laptop screenshots + axe for the wave 5 social screens (feed, posts, messages, notifications,
// notification settings, member pages, followers lists, safety, who has me), every screen and state.
// Same setup as scripts/screens-r8.mjs (mock-supabase.mjs + mock-services.mjs, app built against them), then:
//   BASE_URL=http://localhost:3811 MOCK_SUPABASE=http://localhost:4812 OUT=/path PREFIX=w5social node scripts/screens-w5-social.mjs [name-filter]
// Sample data: scripts/mock-w5/social.mjs (GET /__w5social?mode=normal|empty|missing|fail switches the states).
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w5social";
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const id = (n) => `80000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SCREENS = [
  // feed
  { name: "feed", path: "/feed" },
  { name: "feed-everyone", path: "/feed?show=everyone" },
  { name: "feed-empty", path: "/feed", mode: "empty" },
  { name: "feed-everyone-empty", path: "/feed?show=everyone", mode: "empty" },
  { name: "feed-off", path: "/feed", mode: "missing" },
  { name: "feed-error", path: "/feed", mode: "fail" },
  { name: "feed-older-none", path: "/feed?before=2026-01-01T00:00:00Z" },
  { name: "post", path: `/feed/${id(1)}` },
  { name: "post-result", path: `/feed/${id(2)}` },
  { name: "post-event", path: `/feed/${id(4)}` },
  { name: "post-team", path: `/feed/${id(7)}` },
  { name: "post-report", path: `/feed/${id(2)}?report=1` },
  { name: "post-mine-long", path: `/feed/${id(5)}` },
  { name: "post-hidden-appeal", path: `/feed/${id(8)}`, run: async (page) => { await page.locator("summary", { hasText: "Ask us to look again" }).click(); } },
  { name: "post-gone", path: `/feed/${id(99)}` },
  { name: "post-off", path: `/feed/${id(1)}`, mode: "missing" },
  { name: "post-error", path: `/feed/${id(1)}`, mode: "fail" },
  { name: "compose", path: "/feed/new" },
  { name: "compose-filled", path: `/feed/new?result=${id(501)}`, run: async (page) => {
      await page.getByLabel("Your post").fill("Clean run tonight in the 1D. Thanks @cedar-draw for the help.");
      await page.getByLabel(/Everyone on HorseGPT/).check();
    } },
  { name: "compose-team", path: "/feed/new", run: async (page) => { await page.getByLabel(/My farm team/).check(); } },
  // messages
  { name: "messages", path: "/messages" },
  { name: "messages-empty", path: "/messages", mode: "empty" },
  { name: "messages-off", path: "/messages", mode: "missing" },
  { name: "messages-error", path: "/messages", mode: "fail" },
  { name: "conversation", path: `/messages/${id(701)}`, bottom: true },
  { name: "conversation-youth-rule", path: `/messages/${id(704)}` },
  { name: "conversation-report", path: `/messages/${id(701)}`, run: async (page) => {
      await page.locator("summary", { hasText: "Report" }).first().click();
      await page.getByLabel("Spam or a scam").first().check();
    } },
  { name: "conversation-gone", path: `/messages/${id(799)}` },
  { name: "message-new", path: "/messages/new" },
  { name: "message-new-search", path: "/messages/new?q=sample" },
  { name: "message-new-none", path: "/messages/new?q=zzzz" },
  { name: "message-new-to", path: "/messages/new?member=2106" },
  { name: "message-new-youth-rule", path: "/messages/new?member=2107" },
  // notifications
  { name: "notifications", path: "/notifications" },
  { name: "notifications-unread", path: "/notifications?show=unread" },
  { name: "notifications-empty", path: "/notifications", mode: "empty" },
  { name: "notifications-off", path: "/notifications", mode: "missing" },
  { name: "notifications-error", path: "/notifications", mode: "fail" },
  { name: "notification-settings", path: "/notifications/settings" },
  { name: "notification-settings-off", path: "/notifications/settings", mode: "missing" },
  { name: "notification-settings-error", path: "/notifications/settings", mode: "fail" },
  // members
  { name: "member", path: "/members/2101" },
  { name: "member-muted", path: "/members/2105" },
  { name: "member-youth", path: "/members/2107" },
  { name: "member-self", path: "/members/1024" },
  { name: "member-empty", path: "/members/2101", mode: "empty" },
  { name: "member-followers", path: "/members/2101/followers" },
  { name: "member-following", path: "/members/2101/following" },
  { name: "member-followers-empty", path: "/members/2101/followers", mode: "empty" },
  { name: "member-followers-error", path: "/members/2101/followers", mode: "fail" },
  // find people + page follower counts
  { name: "people", path: "/people" },
  { name: "people-results", path: "/people?q=sa" },
  { name: "people-none", path: "/people?q=zzzz" },
  { name: "page-with-counts", path: "/profiles/twin-pines-training" },
  { name: "page-followers", path: "/profiles/twin-pines-training/followers" },
  { name: "page-followers-empty", path: "/profiles/twin-pines-training/followers", mode: "empty" },
  { name: "feed-find-people", path: "/feed" },
  // safety
  { name: "safety", path: "/safety" },
  { name: "safety-empty", path: "/safety", mode: "empty" },
  { name: "who-has-me", path: "/safety/who-has-me" },
  { name: "who-has-me-empty", path: "/safety/who-has-me", mode: "empty" },
  { name: "who-has-me-off", path: "/safety/who-has-me", mode: "missing" },
  { name: "who-has-me-error", path: "/safety/who-has-me", mode: "fail" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await fetch(`${MOCK}/__w5social?mode=${s.mode ?? "normal"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) { try { await s.run(page); } catch (e) { bad++; console.log(`STEP FAIL ${s.name}-${size}: ${String(e.message).split("\n")[0]}`); } }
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
await fetch(`${MOCK}/__w5social?mode=normal`);
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
