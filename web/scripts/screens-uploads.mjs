// Dev-only: phone and laptop screenshots + axe for smart uploads, horse records, results and events.
// Same setup as scripts/screens.mjs (mock-supabase.mjs + mock-services.mjs, app built against them), then:
//   BASE_URL=http://localhost:3400 OUT=/path PREFIX=r4 node scripts/screens-uploads.mjs [name-filter]
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "r4";
const ONLY = process.argv[2];
mkdirSync(OUT, { recursive: true });

// Stand-ins named like the worked example's files (contents don't matter: the mock model returns the example).
const dir = join(tmpdir(), "r4-upload-files");
mkdirSync(dir, { recursive: true });
const PAPER = join(dir, "IMG_9074.HEIC");
const PDF = join(dir, "Morning_mesa_equistat.pdf");
writeFileSync(PAPER, Buffer.alloc(1_540_000, 7));
writeFileSync(PDF, "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const RECORD = "/records/11111111-1111-4111-8111-111111111111";
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const toggle = (name, on) => fetch(`${MOCK}/__${name}?on=${on ? 1 : 0}`);

async function startUpload(page) {
  await fetch(`${MOCK}/__reset`);
  await toggle("fresh", true);
  // Fresh bytes each time, so the "you added this before" check stays quiet.
  const salt = randomBytes(16).toString("hex");
  await page.locator('[data-testid="attach-files"]').setInputFiles([
    { name: "IMG_9074.HEIC", mimeType: "application/octet-stream", buffer: Buffer.concat([Buffer.alloc(1_540_000, 7), Buffer.from(salt)]) },
    { name: "Morning_mesa_equistat.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4\n%${salt}\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`) },
  ]);
  await page.getByLabel("Your question").fill("Here are his papers and an Equistat report");
  await page.getByRole("button", { name: "Send message" }).click();
}
const scrollMain = (page, selector) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  // The app scrolls inside its own scroller (#main, or the chat list); move that, never the window,
  // so the shot has no blank band.
  let box = el?.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (el && box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  window.scrollTo(0, 0);
}, selector);

const SCREENS = [
  { name: "composer-files", path: "/chat", run: async (page) => {
      await page.locator('[data-testid="attach-files"]').setInputFiles([PAPER, PDF]);
      await page.getByRole("button", { name: "Add photos, papers or videos" }).click();
    } },
  { name: "upload-reading", path: "/chat", run: async (page) => { await startUpload(page); await page.getByText(/Reading 2 files/).waitFor(); } },
  { name: "upload-check1", path: "/chat", run: async (page) => {
      await startUpload(page);
      await page.getByRole("heading", { name: "1. Is this the horse?" }).waitFor({ timeout: 90_000 });
    } },
  { name: "upload-check3", path: "/chat", run: async (page) => {
      await startUpload(page);
      await page.getByRole("button", { name: "Yes, that's him" }).click({ timeout: 90_000 });
      await page.getByRole("button", { name: "Link", exact: true }).click();
      await page.getByRole("heading", { name: "3. Sire has no page yet" }).waitFor();
    } },
  { name: "upload-earnings", path: "/chat", run: async (page) => {
      await startUpload(page);
      await page.getByRole("button", { name: "Yes, that's him" }).click({ timeout: 90_000 });
      await page.getByRole("button", { name: "Link", exact: true }).click();
      await page.getByRole("button", { name: "Create", exact: true }).click();
      await page.getByRole("button", { name: "Link", exact: true }).click();
      await page.getByRole("button", { name: "Show me each one" }).click();
      await scrollMain(page, "#step-results");
    } },
  { name: "upload-saved", path: "/chat", run: async (page) => {
      await startUpload(page);
      await page.getByRole("button", { name: "Yes, that's him" }).click({ timeout: 90_000 });
      await page.getByRole("button", { name: "Link", exact: true }).click();
      await page.getByRole("button", { name: "Create", exact: true }).click();
      await page.getByRole("button", { name: "Link", exact: true }).click();
      await page.getByRole("button", { name: "Add all" }).click();
      const possible = page.getByRole("button", { name: "Yes, that's him" });
      if (await possible.count()) await possible.click();
      await page.getByRole("button", { name: /^Save to SAMPLE NOBLE GROVE/ }).first().click();
      await page.getByRole("link", { name: "Open SAMPLE NOBLE GROVE" }).waitFor();
    } },
  { name: "upload-no-storage", path: "/chat", run: async (page) => {
      await toggle("nobucket", true);
      await startUpload(page);
      await page.getByText("Uploads aren't switched on yet").waitFor({ timeout: 30_000 });
      await toggle("nobucket", false);
    } },
  { name: "upload-resume", path: "/uploads/33333333-3333-4333-8333-333333333333" },
  { name: "uploads", path: "/uploads" },
  { name: "record", path: RECORD },
  { name: "record-pedigree", path: RECORD, run: (page) => scrollMain(page, "#pedigree-h") },
  { name: "record-earnings", path: RECORD, run: (page) => scrollMain(page, "#earnings-h") },
  { name: "record-later", path: RECORD, run: (page) => scrollMain(page, "#later-h") },
  { name: "record-media", path: `${RECORD}?tab=media`, run: (page) => scrollMain(page, "#media-h") },
  { name: "record-missing", path: "/records/99999999-9999-4999-8999-999999999999" },
  { name: "results", path: "/results" },
  { name: "results-more", path: "/results", run: (page) => page.locator("#main").evaluate((el) => { el.scrollTop = 1400; }) },
  { name: "events", path: "/events" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !s.name.includes(ONLY)) continue;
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
    await toggle("fresh", false);
    await ctx.close();
  }
}
await browser.close();
process.exit(bad ? 1 : 0);
