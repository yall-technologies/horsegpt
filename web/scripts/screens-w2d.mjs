// Dev-only: phone (390x844) and laptop (1366x900) screenshots of the wave 2 group d screens (vet practice tools, barn billing, Bills)
// with an accessibility check (axe) on each. Uses the stand-in in scripts/mock-w2d.mjs.
//   MOCK_SUPABASE_PORT=55800 MOCK_APP_URL=http://localhost:55801 STRIPE_WEBHOOK_SECRET=whsec_mock node scripts/mock-supabase.mjs &
//   build, then start the app: NEXT_PUBLIC_SUPABASE_URL=http://localhost:55800 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock SUPABASE_SECRET_KEY=mock
//     STRIPE_SECRET_KEY=sk_test_mock STRIPE_MODE=test STRIPE_API_BASE=http://localhost:55800/__stripe STRIPE_WEBHOOK_SECRET=whsec_mock PORT=55801 npm run start
//   BASE_URL=http://localhost:55801 MOCK_SUPABASE=http://localhost:55800 OUT=/path PREFIX=w2d [ONLY=regex] [CHROME=/path/to/chrome] node scripts/screens-w2d.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:55801";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55800";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w2d";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const PEPPER = "11111111-1111-4111-8111-000000000003";
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 },
};

const SCREENS = [
  { name: "vet-home", as: "vet", path: "/vet", full: true },
  { name: "vet-empty", as: "vet", mode: "empty", path: "/vet" },
  { name: "vet-patient", as: "vet", path: `/vet/${PEPPER}`, full: true },
  { name: "vet-visit-saved", as: "vet", path: `/vet/${PEPPER}`, full: true, run: async (p) => {
      await p.getByLabel("Short title").fill("lameness work-up");
      await p.getByLabel("What you found").fill("Mild off-and-on lameness behind, left hind. Flexion test positive.");
      await p.getByRole("button", { name: "Save visit" }).click(); await p.getByText(/^Saved for/).waitFor();
    } },
  { name: "vet-invite-owner", as: "vet", path: `/vet/${PEPPER}`, full: true, run: async (p) => {
      await p.getByLabel("Owner's email").fill("owner@example.test"); await p.getByRole("button", { name: "Make invite link" }).click(); await p.getByText(/^Invite made/).waitFor();
    } },
  { name: "vet-bill", as: "vet", path: `/vet/${PEPPER}`, full: true, run: async (p) => {
      await fetch(`${MOCK}/__w2d?accept=1`); await p.reload();
      await p.getByRole("checkbox", { name: /Exam: dental check/ }).check(); await p.getByLabel("Price for Exam: dental check, in dollars").fill("85");
    } },
  { name: "vet-bill-sent", as: "vet", path: `/vet/${PEPPER}`, full: true, run: async (p) => {
      await fetch(`${MOCK}/__w2d?accept=1`); await p.reload();
      await p.getByRole("checkbox", { name: /Exam: dental check/ }).check(); await p.getByLabel("Price for Exam: dental check, in dollars").fill("85");
      await p.getByRole("button", { name: "Bill owner" }).click(); await p.getByText(/^Bill for/).waitFor();
    } },
  { name: "vet-read-only", as: "vet", path: "/vet/11111111-1111-4111-8111-000000000004" },
  { name: "owner-care-vet-tab", as: "owner", path: `/care/${PEPPER}?tab=vet`, full: true },
  { name: "owner-bills-vet", as: "owner", path: "/money/bills", full: true },
  { name: "barn-billing", as: "barn", path: "/barn/billing", full: true },
  { name: "barn-billing-drafts", as: "barn", path: "/barn/billing", full: true, run: async (p) => {
      await p.getByRole("button", { name: "Make invoices" }).click(); await p.getByText(/^Made or updated/).waitFor(); await p.reload();
      await p.getByText("2 lines").first().click();
    } },
  { name: "barn-billing-sent", as: "barn", path: "/barn/billing", full: true, run: async (p) => {
      await p.getByRole("button", { name: "Make invoices" }).click(); await p.getByText(/^Made or updated/).waitFor(); await p.reload();
      await p.getByRole("button", { name: "Send to client" }).click(); await p.getByText(/^Sent\./).waitFor(); await p.reload();
    } },
  { name: "barn-billing-empty", as: "barn", mode: "empty", path: "/barn/billing", full: true },
  { name: "barn-billing-error", as: "barn", mode: "fail", path: "/barn/billing" },
  { name: "bills", as: "client", path: "/money/bills", full: true },
  { name: "bills-checkout", as: "client", path: "/money/bills", run: async (p) => {
      await p.getByRole("button", { name: /^Pay \$700\.00/ }).click(); await p.waitForURL(/__stripe\/pay/);
    } },
  { name: "bills-paid", as: "client", path: "/money/bills", full: true, run: async (p) => {
      await p.getByRole("button", { name: /^Pay \$700\.00/ }).click(); await p.waitForURL(/__stripe\/pay/);
      await p.getByRole("button", { name: "Pay $700.00" }).click(); await p.waitForURL(/money\/bills\?paid/);
    } },
  { name: "bills-empty", as: "client", mode: "empty", path: "/money/bills" },
  { name: "bills-error", as: "client", mode: "fail", path: "/money/bills" },
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await fetch(`${MOCK}/__w2d?as=${s.as}&mode=${s.mode ?? "normal"}`);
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
await fetch(`${MOCK}/__w2d?as=vet`);
await browser.close();
console.log(bad ? `${bad} problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
