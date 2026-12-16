// Dev-only: phone and laptop screenshots of the group c screens (event Visit and Watch tabs, venue map editor, live
// video, timing-file import, auctions) with an accessibility check (axe) on each. Same setup as scripts/screens-care.mjs:
//   MOCK_SUPABASE_PORT=4011 node scripts/mock-supabase.mjs &   (sample data from scripts/mock-c.mjs)
//   build and start the app against it, then:
//   BASE_URL=http://localhost:3000 MOCK_SUPABASE=http://localhost:4011 OUT=/path PREFIX=mc ONLY=visit node scripts/screens-c.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "mc";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const mode = (m) => fetch(`${MOCK}/__c?mode=${m}`);
const MINE = "44444444-4444-4444-8444-444444444444";
const OTHER = "55555555-5555-4555-8555-555555555555";
const FIX = new URL("../tests/fixtures/timing/", import.meta.url).pathname;

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const SCREENS = [
  { name: "events", path: "/event" },
  { name: "event-about", path: `/event/${MINE}`, full: true },
  { name: "event-visit", path: `/event/${MINE}?tab=visit`, full: true },
  { name: "event-visit-other", path: `/event/${OTHER}?tab=visit` },
  { name: "event-visit-empty", path: `/event/${MINE}?tab=visit`, mode: "empty" },
  { name: "event-visit-error", path: `/event/${MINE}?tab=visit`, mode: "fail" },
  { name: "event-watch", path: `/event/${OTHER}?tab=watch` },
  { name: "event-watch-mine", path: `/event/${MINE}?tab=watch`, full: true },
  { name: "event-watch-empty", path: `/event/${MINE}?tab=watch`, mode: "empty" },
  { name: "live", path: "/event/live" },
  { name: "live-empty", path: "/event/live", mode: "empty" },
  { name: "event-new", path: "/event/new" },
  { name: "manage-details", path: `/event/${MINE}/manage` },
  { name: "manage-tickets", path: `/event/${MINE}/manage?tab=tickets`, full: true },
  { name: "manage-map", path: `/event/${MINE}/manage?tab=map`, full: true },
  { name: "manage-video", path: `/event/${MINE}/manage?tab=video`, full: true },
  { name: "manage-timing", path: `/event/${MINE}/manage?tab=timing` },
  { name: "timing-preview", path: `/event/${MINE}/manage?tab=timing`, full: true, run: async (p) => {
      await p.getByLabel("Timing file").setInputFiles(`${FIX}timer-printout.txt`);
      await p.getByText("Preview: 4 rows").waitFor();
    } },
  { name: "timing-draft", path: `/event/${MINE}/manage?tab=timing`, full: true, run: async (p) => {
      await p.getByLabel("Timing file").setInputFiles(`${FIX}barrels-header.csv`);
      await p.getByRole("button", { name: "Save as draft results" }).click();
      await p.getByText(/Saved 5 rows as a draft/).waitFor();
      await p.getByRole("heading", { name: /^Draft:/ }).first().waitFor();
    } },
  { name: "auctions", path: "/event-auctions" },
  { name: "auctions-empty", path: "/event-auctions", mode: "empty" },
  { name: "auctions-error", path: "/event-auctions", mode: "fail" },
  { name: "auctions-bids", path: "/event-auctions?tab=bids" },
  { name: "lot-open", path: "/event-auctions/66666666-6666-4666-8666-000000000001", full: true },
  { name: "lot-bid-error", path: "/event-auctions/66666666-6666-4666-8666-000000000001", run: async (p) => {
      await p.getByLabel("Your bid").fill("100");
      await p.getByRole("button", { name: "Place bid" }).click();
      const note = p.getByText(/lowest bid now is/i).first();
      await note.waitFor();
      await note.evaluate((el) => el.scrollIntoView({ block: "nearest" }));
    } },
  { name: "lot-won", path: "/event-auctions/66666666-6666-4666-8666-000000000002", full: true },
  { name: "lot-mine", path: "/event-auctions/66666666-6666-4666-8666-000000000003", full: true },
  { name: "lot-new", path: "/event-auctions/new", full: true },
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (s.only && s.only !== size) continue;
    if (ONLY && !ONLY.test(s.name)) continue;
    await mode(s.mode ?? "normal");
    const ctx = await browser.newContext({ ...opts, baseURL: APP, timezoneId: "America/Chicago" });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
    const page = await ctx.newPage();
    // Video players come from YouTube / Vimeo; offline here, so stand in a plain frame.
    await page.route(/youtube-nocookie\.com|player\.vimeo\.com|vimeo\.com\/event/, (r) => r.fulfill({ contentType: "text/html",
      body: "<body style='margin:0;background:#14201F;color:#fff;font:16px sans-serif;display:grid;place-items:center;height:100vh'>Video player</body>" }));
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page);
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    if (s.full) await page.addStyleTag({ content: "body, body > div, .h-dvh { height: auto !important; overflow: visible !important; } main { overflow: visible !important; }" });
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: Boolean(s.full) });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude("iframe").analyze();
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
