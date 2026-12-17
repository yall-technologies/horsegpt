// Dev-only, wave R7 screens (admin, support and safety): phone and laptop screenshots plus an axe check on each.
// Same setup as scripts/screens-r2.mjs (mock-supabase.mjs + mock-services.mjs, app built and started against them).
// Turns on the R7 sample data (scripts/mock-data-r7.mjs) and makes the sample member an admin.
//   OUT=/path/to/folder BASE_URL=http://localhost:3000 MOCK_SUPABASE=http://localhost:4011 node scripts/screens-r7.mjs [name-regex]
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "r7";
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
mkdirSync(OUT, { recursive: true });

const r7 = (q) => fetch(`${MOCK}/__r7?on=1&${q}`).then((r) => r.json());
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const TICKET = "50000000-0000-4000-8000-000000000002";
const RUN = "60000000-0000-4000-8000-000000000001";

const SCREENS = [
  { name: "admin-overview", path: "/admin" },
  { name: "admin-overview-today", path: "/admin", mode: "empty" },
  { name: "admin-members", path: "/admin/members" },
  { name: "admin-member", path: "/admin/members/1032", full: true },
  { name: "admin-invites", path: "/admin/invites#all", full: true },
  { name: "admin-reports", path: "/admin/reports", full: true },
  { name: "admin-reports-decided", path: "/admin/reports", run: async (p) => {
      const card = p.locator("li").filter({ hasText: "young rider" }).first();
      await card.getByLabel("Your reason (saved in the log)").fill("Shows a child's full name and school. Hidden until the owner fixes it.");
      await card.getByRole("button", { name: "Hide it from members" }).click();
      await card.getByRole("button", { name: "Tap again to hide it" }).click();
      await p.getByRole("status").filter({ hasText: "Hidden from members." }).waitFor();
    } },
  { name: "admin-reports-error", path: "/admin/reports", mode: "fail" },
  { name: "admin-support", path: "/admin/support?status=all" },
  { name: "admin-support-today", path: "/admin/support", mode: "empty" },
  { name: "admin-ticket", path: `/admin/support/${TICKET}`, full: true },
  { name: "admin-replies", path: "/admin/support-replies" },
  { name: "admin-data-requests", path: "/admin/data-requests?status=all", full: true },
  { name: "admin-answer-test", path: "/admin/answer-test", full: true },
  { name: "admin-answer-run", path: `/admin/answer-test/${RUN}` },
  { name: "admin-knowledge", path: "/admin/knowledge" },
  { name: "admin-ai", path: "/admin/ai", full: true },
  { name: "admin-ai-today", path: "/admin/ai", mode: "empty" },
  { name: "admin-audit", path: "/admin/audit" },
  { name: "admin-audit-today", path: "/admin/audit", mode: "empty" },
  { name: "admin-not-admin", path: "/admin", admin: "0" },
  { name: "help", path: "/help", signedOut: true },
  { name: "help-search", path: "/help", signedOut: true, run: async (p) => { await p.getByLabel("Search help").fill("delete"); } },
  { name: "support", path: "/support" },
  { name: "support-today", path: "/support", mode: "empty" },
  { name: "support-new", path: "/support/new?from=/horses/5447175", run: async (p) => {
      await p.getByText("Horses or pedigree").click();
      await p.getByLabel("Your message").fill("The dam on my mare's page doesn't match her papers.");
    } },
  { name: "support-sent", path: "/support/new", run: async (p) => {
      await p.getByText("Something isn't working").click();
      await p.getByLabel("Your message").fill("The calendar didn't save my farrier visit this morning.");
      await p.getByRole("button", { name: "Send to support" }).click();
      await p.getByText(/Sent\. We.ll answer within 2 business days/).waitFor();
    } },
  { name: "support-not-on", path: "/support/new", mode: "empty", run: async (p) => {
      await p.getByText("An invite").click();
      await p.getByLabel("Your message").fill("My invite link says it expired.");
      await p.getByRole("button", { name: "Send to support" }).click();
      await p.getByRole("alert").waitFor();
    } },
  { name: "support-ticket", path: `/support/${TICKET}` },
  { name: "support-data", path: "/support/data", full: true },
  { name: "safety", path: "/safety" },
  { name: "safety-today", path: "/safety", mode: "empty" },
  { name: "report-form", path: "/members/1031", run: async (p) => {
      const s = p.getByText("Report this member");
      await s.scrollIntoViewIfNeeded();
      await s.click();
      await p.getByText("Spam or a scam").click();
      await p.getByText("Spam or a scam").scrollIntoViewIfNeeded();
    } },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await r7(`reset=1&admin=${s.admin ?? "1"}&mode=${s.mode ?? "normal"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    if (!s.signedOut) await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page);
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    // The signed-in frame scrolls inside <main>; for long pages, grow the window so the whole page is in the shot.
    if (s.full) {
      const h = await page.evaluate(() => { const m = document.querySelector("main"); return m ? m.scrollHeight + 80 : document.body.scrollHeight; });
      await page.setViewportSize({ width: opts.viewport.width, height: Math.min(Math.max(h, opts.viewport.height), 5000) });
      await page.waitForTimeout(200);
    }
    await page.screenshot({ path: file, type: "jpeg", quality: 80, fullPage: Boolean(s.signedOut) });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await r7("reset=1&admin=1&mode=normal");
await fetch(`${MOCK}/__r7?on=0`);
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
