// Dev-only: phone and laptop screenshots of the community screens (fundraisers, jobs, rescue, meet, games), with an
// accessibility check (axe) on each. Same setup as scripts/screens-care.mjs:
//   MOCK_SUPABASE_PORT=4011 node scripts/mock-supabase.mjs &   (sample community in scripts/mock-b.mjs)
//   build and start the app against it (STRIPE_SECRET_KEY=sk_test_mock STRIPE_API_BASE=<mock url> to show giving), then:
//   BASE_URL=http://localhost:3000 MOCK_SUPABASE=http://localhost:4011 OUT=/path/to/folder PREFIX=mb ONLY=jobs node scripts/screens-b.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "mb";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const mode = (m) => fetch(`${MOCK}/__community?mode=${m}`);
const F_MINE = "55555555-0000-4000-8000-000000000001";
const F_OTHER = "55555555-0000-4000-8000-000000000002";
const J_OTHER = "66666666-0000-4000-8000-000000000001";
const J_MINE = "66666666-0000-4000-8000-000000000006";
const L_MINE = "77777777-0000-4000-8000-000000000001";
const L_OTHER = "77777777-0000-4000-8000-000000000002";
const EV_SOON = "33333333-0000-4000-8000-000000000001";
const EV_NOW = "33333333-0000-4000-8000-000000000002";
const CLS_NOW = "44444444-0000-4000-8000-000000000003";

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const SCREENS = [
  { name: "hub", path: "/community" },
  { name: "fundraisers", path: "/community/fundraisers" },
  { name: "fundraisers-mine", path: "/community/fundraisers?tab=mine" },
  { name: "fundraisers-empty", path: "/community/fundraisers", mode: "empty" },
  { name: "fundraisers-error", path: "/community/fundraisers", mode: "fail" },
  { name: "fundraiser", path: `/community/fundraisers/${F_OTHER}`, full: true },
  { name: "fundraiser-owner", path: `/community/fundraisers/${F_MINE}`, full: true },
  { name: "fundraiser-new", path: "/community/fundraisers/new", full: true },
  { name: "fundraiser-edit", path: `/community/fundraisers/${F_MINE}/edit` },
  { name: "fundraiser-checkout", path: `/community/fundraisers/${F_OTHER}`, only: "laptop", axe: false, run: async (p) => {
      await p.getByRole("button", { name: "Give now" }).click();
      await p.waitForURL(/__stripe/);
    } },
  { name: "fundraiser-thanks", path: `/community/fundraisers/${F_OTHER}`, run: async (p) => {
      await p.getByRole("button", { name: "Give now" }).click();
      await p.waitForURL(/__stripe/);
      await p.getByRole("button", { name: /^Pay/ }).click();
      await p.getByRole("heading", { name: "Thank you!" }).waitFor();
    } },
  { name: "jobs", path: "/community/jobs" },
  { name: "jobs-filtered", path: "/community/jobs?housing=yes&kind=working_student" },
  { name: "jobs-saved", path: "/community/jobs?tab=saved" },
  { name: "jobs-mine", path: "/community/jobs?tab=mine" },
  { name: "jobs-empty", path: "/community/jobs", mode: "empty" },
  { name: "jobs-error", path: "/community/jobs", mode: "fail" },
  { name: "job", path: `/community/jobs/${J_OTHER}`, full: true },
  { name: "job-applied", path: `/community/jobs/${J_OTHER}`, run: async (p) => {
      await p.getByLabel("Your note to the poster").fill("I have three years of barn work and can start next month.");
      await p.getByRole("button", { name: "Send reply" }).click();
      await p.getByText("Sent. The poster can see your note").waitFor();
    } },
  { name: "job-poster", path: `/community/jobs/${J_MINE}`, full: true },
  { name: "job-new", path: "/community/jobs/new", full: true },
  { name: "rescue", path: "/community/rescue" },
  { name: "rescue-mine", path: "/community/rescue?show=mine" },
  { name: "rescue-empty", path: "/community/rescue", mode: "empty" },
  { name: "rescue-error", path: "/community/rescue", mode: "fail" },
  { name: "rescue-horse", path: `/community/rescue/${L_OTHER}`, full: true },
  { name: "rescue-owner", path: `/community/rescue/${L_MINE}`, full: true },
  { name: "rescue-new", path: "/community/rescue/new", full: true },
  { name: "meet", path: "/community/meet" },
  { name: "meet-full", path: "/community/meet", full: true, only: "laptop" },
  { name: "meet-waved", path: "/community/meet", run: async (p) => {
      await p.getByRole("button", { name: /^Wave back/ }).first().click();
      await p.getByText("You both waved.").first().waitFor();
    } },
  { name: "meet-waves", path: "/community/meet?tab=waves" },
  { name: "meet-connected", path: "/community/meet?tab=connections" },
  { name: "meet-dating", path: "/community/meet?mode=dating" },
  { name: "meet-card", path: "/community/meet/card?kind=buddy", full: true },
  { name: "meet-card-dating", path: "/community/meet/card?kind=dating" },
  { name: "meet-under-18", path: "/community/meet", mode: "minor" },
  { name: "meet-under-18-dating", path: "/community/meet/card?kind=dating", mode: "minor" },
  { name: "meet-empty", path: "/community/meet", mode: "empty" },
  { name: "meet-error", path: "/community/meet", mode: "fail" },
  { name: "games", path: "/community/games" },
  { name: "games-empty", path: "/community/games", mode: "empty" },
  { name: "games-error", path: "/community/games", mode: "fail" },
  { name: "fantasy", path: `/community/games/${EV_SOON}` },
  { name: "fantasy-picked", path: `/community/games/${EV_SOON}`, run: async (p) => {
      for (const n of ["SAMPLE GUNNER JR", "SAMPLE WHIZ", "SAMPLE SPOOK"]) await p.getByRole("checkbox", { name: new RegExp(n) }).first().check();
      await p.getByRole("button", { name: "Save my stable" }).click();
      await p.getByText("Saved your stable").waitFor();
    } },
  { name: "leaderboard", path: `/community/games/${EV_NOW}?tab=board` },
  { name: "judge-classes", path: `/community/games/${EV_NOW}?tab=judge` },
  { name: "judge-class", path: `/community/games/${EV_NOW}/judge/${CLS_NOW}`, full: true },
  { name: "judge-open", path: `/community/games/${EV_SOON}/judge/44444444-0000-4000-8000-000000000001` },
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
    page.on("dialog", (d) => d.accept());
    await page.goto(s.path, { waitUntil: "load" });
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    if (s.run) await s.run(page);
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    if (s.full) {
      await page.addStyleTag({ content: "body, body > div, .h-dvh { height: auto !important; overflow: visible !important; } main { overflow: visible !important; }" });
    }
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: Boolean(s.full) });
    if (s.axe === false) { console.log(`skip ${file} (Stripe test page stand-in)`); await ctx.close(); continue; }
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
