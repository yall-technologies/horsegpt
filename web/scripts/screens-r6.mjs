// Dev-only: phone and laptop screenshots + axe for the community records screens (trust chips, This is
// wrong, audit queue, producer dashboard, add results, sire page, my claims). Same mock setup as
// scripts/screens.mjs (mock-supabase.mjs, whose sample data for these screens is in mock-data-r6.mjs), then:
//   BASE_URL=http://localhost:3611 MOCK_SUPABASE=http://localhost:4611 OUT=/path PREFIX=r6 node scripts/screens-r6.mjs [name-filter]
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "r6";
const ONLY = process.argv[2];
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const CSV = `Place,Horse Name,Rider,Owner,Time,Div,Payout,Class
1,Sample Fast Mare,Sample Rider A,Sample Ranch,15.234,1D,"$1,250.00",Open 4D
2,Sample Bay Gelding,Sample Rider B,,15.301,1D,$900,Open 4D
T-3,Sample Red Roan,Sample Rider C,,15.402,1D,450.50,Open 4D
T-3,Sample Star Mare,Sample Rider D,,15.402,1D,450.50,Open 4D
1,Sample Dashing Dun,Sample Rider E,,15.791,2D,$800,Open 4D
2,Sample Gray Mare,Sample Rider F,,15.9O2,2D,$600,Open 4D
NT,Sample Sorrel,Sample Rider G,,NT,,,Open 4D
`;
const scrollMain = (page, selector) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  let box = el?.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (el && box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  window.scrollTo(0, 0);
}, selector);

const scrollTo = (locator) => locator.evaluate((el) => {
  let box = el.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  window.scrollTo(0, 0);
});

async function openWrong(page) {
  await page.getByRole("button", { name: /^This is wrong/ }).first().click();
  await page.getByRole("dialog").waitFor();
}

const SCREENS = [
  { name: "trust-chip", path: "/trust" },
  { name: "results-chips", path: "/results" },
  { name: "record-trust", path: "/records/11111111-1111-4111-8111-111111111111", run: (page) => scrollMain(page, "#pedigree-h") },
  { name: "wrong-sheet", path: "/results", run: async (page) => {
      await openWrong(page);
      await page.getByRole("dialog").getByLabel("What it should be").fill("T-2nd");
    } },
  { name: "wrong-proof", path: "/results", run: async (page) => {
      await openWrong(page);
      const d = page.getByRole("dialog");
      await d.getByLabel("What it should be").fill("T-2nd");
      await d.locator('input[type="file"]').setInputFiles([{ name: "posted-results.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(2000, 1) }]);
      await d.getByLabel("Why (short)").fill("The posted results show a tie for 2nd with the 15.301.");
      await d.getByLabel("Why (short)").scrollIntoViewIfNeeded();
    } },
  { name: "wrong-sent", path: "/results", run: async (page) => {
      await openWrong(page);
      const d = page.getByRole("dialog");
      await d.getByLabel("What it should be").fill("T-2nd");
      await d.locator('input[type="file"]').setInputFiles([{ name: "posted-results.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(2000, 1) }]);
      await d.getByLabel(/This proof is mine/).check();
      await d.getByRole("button", { name: "Send claim" }).click();
      await d.getByText("Claim sent").waitFor();
    } },
  { name: "audit", path: "/audit" },
  { name: "audit-proof", path: "/audit", run: (page) => scrollMain(page, "article h3") },
  { name: "audit-not-yet", path: "/audit", mode: "new" },
  { name: "audit-error", path: "/audit", mode: "fail" },
  { name: "producer", path: "/producer" },
  { name: "producer-disputes", path: "/producer", run: (page) => scrollMain(page, "#dis-h") },
  { name: "producer-claim", path: "/producer?q=Sample", run: (page) => scrollMain(page, "#find-h") },
  { name: "producer-new", path: "/producer", mode: "new" },
  { name: "add-photo", path: "/add-results" },
  { name: "add-pdf", path: "/add-results?how=pdf" },
  { name: "add-photo-review", path: "/add-results", run: async (page) => {
      await fetch(`${MOCK}/__reset`);
      await fetch(`${MOCK}/__fresh?on=1`);
      await page.locator('input[type="file"]').setInputFiles([{ name: "IMG_9074.HEIC", mimeType: "application/octet-stream", buffer: Buffer.concat([Buffer.alloc(300_000, 7), Buffer.from(String(Math.random()))]) }]);
      await page.getByRole("button", { name: "Read the photo" }).click();
      await page.getByRole("heading", { name: "1. Is this the horse?" }).waitFor({ timeout: 90_000 });
      await fetch(`${MOCK}/__fresh?on=0`);
    } },
  { name: "add-csv", path: "/add-results?how=csv", run: async (page) => {
      await page.locator('input[type="file"]').setInputFiles([{ name: "winter-series-round3.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) }]);
      await page.getByLabel("Event name").fill("Sample: Winter Series Round 3");
      await page.getByLabel("Event date").fill("2026-12-13");
      await scrollTo(page.getByRole("heading", { name: "1. Which column is which?" }));
    } },
  { name: "add-csv-preview", path: "/add-results?how=csv", run: async (page) => {
      await page.locator('input[type="file"]').setInputFiles([{ name: "winter-series-round3.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) }]);
      await page.getByLabel("Event name").fill("Sample: Winter Series Round 3");
      await page.getByLabel("Event date").fill("2026-12-13");
      await scrollTo(page.getByRole("heading", { name: "2. Check the preview" }));
    } },
  { name: "add-csv-done", path: "/add-results?how=csv", run: async (page) => {
      await page.locator('input[type="file"]').setInputFiles([{ name: "winter-series-round3.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) }]);
      await page.getByLabel("Event name").fill("Sample: Winter Series Round 3");
      await page.getByLabel("Event date").fill("2026-12-13");
      await page.getByLabel(/This sheet is mine/).check();
      await page.getByRole("button", { name: /^Add \d+ results/ }).click();
      await page.getByText(/^Added \d+ results/).waitFor();
    } },
  { name: "add-typed", path: "/add-results?how=typed" },
  { name: "sires", path: "/sires" },
  { name: "sire", path: "/sires/sample-fame-guy" },
  { name: "sire-offspring", path: "/sires/sample-fame-guy", run: (page) => scrollMain(page, "#top-h") },
  { name: "sire-filtered", path: "/sires/sample-fame-guy?discipline=Barrels&year=2025" },
  { name: "sire-missing", path: "/sires/sample-fame-guy", mode: "missing" },
  { name: "claims", path: "/claims" },
  { name: "claims-added", path: "/claims?tab=added" },
  { name: "claim-detail", path: "/claims/c0000000-0000-4000-8000-000000000001" },
  { name: "claim-decided", path: "/claims/c0000000-0000-4000-8000-000000000003" },
  { name: "claims-empty", path: "/claims", mode: "empty" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !s.name.includes(ONLY)) continue;
    await fetch(`${MOCK}/__r6?mode=${s.mode ?? "normal"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    try {
      await page.goto(s.path, { waitUntil: "networkidle" });
      if (s.run) await s.run(page);
      await page.waitForTimeout(400);
      const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
      await page.screenshot({ path: file, type: "jpeg", quality: 82 });
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
      const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
      bad += serious;
      console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    } catch (e) {
      bad += 1;
      console.log(`FAIL ${s.name}-${size}: ${e.message.split("\n")[0]}`);
      await page.screenshot({ path: `${OUT}/${PREFIX}-${s.name}-${size}-FAILED.jpg`, type: "jpeg", quality: 60 }).catch(() => {});
    }
    await ctx.close();
  }
}
await fetch(`${MOCK}/__r6?mode=normal`);
await browser.close();
process.exit(bad ? 1 : 0);
