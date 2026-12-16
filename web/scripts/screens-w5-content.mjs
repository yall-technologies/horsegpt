// Dev-only: phone and laptop screenshots + axe for the Wave 5 content screens (news, sponsors, directory, jobs,
// coaching, services). Same setup as scripts/screens-r8.mjs (mock-supabase.mjs + mock-services.mjs, app built against them):
//   BASE_URL=http://localhost:3811 MOCK_SUPABASE=http://localhost:4812 OUT=/path PREFIX=w5content node scripts/screens-w5-content.mjs [name-filter]
// Sample data: scripts/mock-w5/content.mjs (GET /__w5content?mode=normal|empty|missing|fail&admin=1&teen=1).
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w5content";
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const id = (n) => `90000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SCREENS = [
  // news
  { name: "news", path: "/news" },
  { name: "news-following", path: "/news?show=following" },
  { name: "news-podcasts", path: "/news?show=podcasts" },
  { name: "news-topic", path: "/news?topic=health" },
  { name: "news-empty", path: "/news", mode: "empty" },
  { name: "news-following-empty", path: "/news?show=following", mode: "empty" },
  { name: "news-off", path: "/news", mode: "missing" },
  { name: "news-error", path: "/news", mode: "fail" },
  { name: "news-sources", path: "/news/sources" },
  { name: "news-sources-admin", path: "/news/sources", admin: true, full: true },
  { name: "news-sources-off", path: "/news/sources", mode: "missing" },
  // sponsors
  { name: "sponsors", path: "/sponsors" },
  { name: "sponsors-admin", path: "/sponsors", admin: true, full: true },
  { name: "sponsors-empty", path: "/sponsors", mode: "empty" },
  { name: "sponsors-error", path: "/sponsors", mode: "fail" },
  // directory
  { name: "directory", path: "/directory" },
  { name: "directory-near", path: "/directory?kind=&lat=32.76&lng=-97.80" },
  { name: "directory-farrier", path: "/directory?kind=farrier&state=TX" },
  { name: "directory-none", path: "/directory?q=zzzz" },
  { name: "directory-empty", path: "/directory", mode: "empty" },
  { name: "directory-off", path: "/directory", mode: "missing" },
  { name: "directory-error", path: "/directory", mode: "fail" },
  { name: "directory-saved", path: "/directory?kind=vet", run: async (page) => {
      await page.getByRole("button", { name: /^Save to my pros/ }).first().click();
      await page.getByRole("button", { name: /^Saved to my pros/ }).first().waitFor();
    } },
  { name: "directory-list", path: "/directory/list", full: true },
  { name: "directory-list-none", path: "/directory/list", mode: "empty" },
  // jobs
  { name: "jobs", path: "/jobs" },
  { name: "jobs-mine", path: "/jobs?show=mine" },
  { name: "jobs-none", path: "/jobs?q=zzzz" },
  { name: "jobs-empty", path: "/jobs", mode: "empty" },
  { name: "jobs-off", path: "/jobs", mode: "missing" },
  { name: "jobs-error", path: "/jobs", mode: "fail" },
  { name: "job", path: `/jobs/${id(401)}`, full: true },
  { name: "job-report", path: `/jobs/${id(402)}`, run: async (page) => {
      await page.locator("summary", { hasText: "Report this post" }).click();
      await page.getByLabel("Spam or a scam").check();
    } },
  { name: "job-teen", path: `/jobs/${id(401)}`, teen: true },
  { name: "job-contacted", path: `/jobs/${id(403)}` },
  { name: "job-mine", path: `/jobs/${id(411)}?posted=1` },
  { name: "job-new", path: "/jobs/new", full: true },
  { name: "job-new-error", path: "/jobs/new", run: async (page) => {
      await page.getByLabel("Job title").fill("Barn help");
      await page.getByLabel("Kind of job").selectOption("day_work");
      await page.getByLabel("What the job is").fill("Call 555-123-4567 for feeding and turnout work.");
      await page.getByLabel(/only for people 18 or older/).check();
      await page.getByRole("button", { name: "Post the job" }).click();
      await page.getByRole("alert").waitFor();
    } },
  { name: "job-new-teen", path: "/jobs/new", teen: true },
  // coaching
  { name: "coaching", path: "/coaching", full: true },
  { name: "coaching-empty", path: "/coaching", mode: "empty" },
  { name: "coaching-off", path: "/coaching", mode: "missing" },
  { name: "coaching-error", path: "/coaching", mode: "fail" },
  { name: "coaching-ride", path: `/coaching/${id(501)}?shared=1`, full: true },
  { name: "coaching-coach", path: `/coaching/${id(502)}`, full: true },
  // services
  { name: "services", path: "/services" },
  { name: "services-empty", path: "/services", mode: "empty" },
  { name: "services-error", path: "/services", mode: "fail" },
  { name: "services-entries", path: "/services/entries", full: true },
  { name: "services-entries-sent", path: "/services/entries", run: async (page) => {
      await page.getByLabel("Event", { exact: true }).fill("Sample Winter Series barrel race");
      await page.getByLabel("Horse or horses").fill("Sample horse two");
      await page.getByLabel("Classes or divisions").fill("Open 4D");
      await page.getByRole("button", { name: "Send request" }).click();
      await page.getByText(/request was sent/).waitFor();
    } },
  { name: "services-custom", path: "/services/custom", full: true },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await fetch(`${MOCK}/__w5content?mode=${s.mode ?? "normal"}${s.admin ? "&admin=1" : ""}${s.teen ? "&teen=1" : ""}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) { try { await s.run(page); } catch (e) { bad++; console.log(`STEP FAIL ${s.name}-${size}: ${String(e.message).split("\n")[0]}`); } }
    if (s.bottom) await page.evaluate(() => { const m = document.querySelector("main"); if (m) m.scrollTop = m.scrollHeight; });
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: Boolean(s.full) });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await fetch(`${MOCK}/__w5content?mode=normal`);
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
