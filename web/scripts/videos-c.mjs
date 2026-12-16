// Dev-only: one short laptop video per group c flow, against the mock (same setup as scripts/screens-c.mjs):
//   BASE_URL=http://localhost:3000 MOCK_SUPABASE=http://localhost:4011 OUT=/path PREFIX=mc node scripts/videos-c.mjs
// Writes <OUT>/<PREFIX>-visit.webm, -watch.webm, -timing.webm, -auction.webm.
import { chromium } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "videos";
const PREFIX = process.env.PREFIX ?? "mc";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const MINE = "44444444-4444-4444-8444-444444444444";
const OTHER = "55555555-5555-4555-8555-555555555555";
const LOT = "66666666-6666-4666-8666-000000000001";
const FIX = new URL("../tests/fixtures/timing/", import.meta.url).pathname;
const pause = (p, ms = 900) => p.waitForTimeout(ms);
const slowType = (loc, text) => loc.pressSequentially(text, { delay: 35 });

const FLOWS = {
  visit: async (p) => {
    await p.goto("/events", { waitUntil: "networkidle" }); await pause(p);
    await p.goto(`/events/${OTHER}?tab=visit`, { waitUntil: "networkidle" }); await pause(p, 1500);
    await p.mouse.wheel(0, 500); await pause(p, 1200);
    await p.mouse.wheel(0, -500);
    await p.getByRole("button", { name: /^Save/ }).first().click(); await pause(p, 1200);
    await p.goto(`/events/${MINE}/manage?tab=tickets`, { waitUntil: "networkidle" }); await pause(p);
    await slowType(p.getByLabel("Ticket name"), "Kids day pass");
    await slowType(p.getByLabel("Price in dollars"), "5");
    await p.getByLabel("How people buy it").selectOption("gate");
    await p.getByRole("button", { name: "Add ticket" }).click(); await pause(p, 1500);
    await p.goto(`/events/${MINE}/manage?tab=map`, { waitUntil: "networkidle" }); await pause(p);
    await slowType(p.getByLabel("Label", { exact: true }), "Warm-up pen");
    const img = p.locator("main img").first();
    const b = await img.boundingBox();
    if (b) { await p.mouse.click(b.x + b.width * 0.7, b.y + b.height * 0.6); }
    await pause(p, 1500);
    await p.goto(`/events/${MINE}?tab=visit`, { waitUntil: "networkidle" }); await pause(p, 2000);
  },
  watch: async (p) => {
    await p.goto("/events/live", { waitUntil: "networkidle" }); await pause(p, 1500);
    await p.goto(`/events/${MINE}?tab=watch`, { waitUntil: "networkidle" }); await pause(p, 2000);
    await p.goto(`/events/${MINE}/manage?tab=video`, { waitUntil: "networkidle" }); await pause(p);
    await slowType(p.getByLabel("Name", { exact: true }), "Warm-up pen cam");
    await slowType(p.getByLabel("Link", { exact: true }), "https://vimeo.com/76979871");
    await p.getByLabel("Kind", { exact: true }).selectOption("replay");
    await p.getByRole("button", { name: "Add video link" }).click(); await pause(p, 1500);
    await p.goto(`/events/${MINE}?tab=watch`, { waitUntil: "networkidle" }); await pause(p, 1000);
    await p.mouse.wheel(0, 700); await pause(p, 2000);
  },
  timing: async (p) => {
    await p.goto(`/events/${MINE}/manage?tab=timing`, { waitUntil: "networkidle" }); await pause(p);
    await p.getByLabel("Timing file").setInputFiles(path.join(FIX, "barrels-header.csv")); await pause(p, 2500);
    await p.getByRole("button", { name: "Save as draft results" }).click(); await pause(p, 2000);
    await p.getByRole("button", { name: /^Remove row/ }).first().click(); await pause(p, 1500);
    const name = p.getByLabel("Your name, to confirm you have the right to post these times").last();
    await name.scrollIntoViewIfNeeded();
    await slowType(name, "Sample Producer"); await pause(p, 600);
    await p.getByRole("button", { name: "Publish results" }).last().click(); await pause(p, 2000);
    await p.goto(`/events/${MINE}`, { waitUntil: "networkidle" }); await pause(p, 2000);
  },
  auction: async (p) => {
    await p.goto("/auctions", { waitUntil: "networkidle" }); await pause(p, 1200);
    await p.goto(`/auctions/${LOT}`, { waitUntil: "networkidle" }); await pause(p, 1200);
    await slowType(p.getByLabel("Your bid"), "100");
    await p.getByRole("button", { name: "Place bid" }).click(); await pause(p, 1800);
    await p.getByRole("group", { name: "Quick bids" }).getByRole("button").first().click(); await pause(p, 2500);
    await p.goto("/auctions?tab=bids", { waitUntil: "networkidle" }); await pause(p, 1500);
  },
};

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const [name, run] of Object.entries(FLOWS)) {
  if (ONLY && !ONLY.test(name)) continue;
  await fetch(`${MOCK}/__c?mode=normal`);
  const dir = mkdtempSync(path.join(tmpdir(), "vid-c-"));
  const ctx = await browser.newContext({ baseURL: APP, viewport: { width: 1280, height: 800 }, timezoneId: "America/Chicago",
    recordVideo: { dir, size: { width: 1280, height: 800 } } });
  await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
  const page = await ctx.newPage();
  await page.route(/youtube-nocookie\.com|player\.vimeo\.com|vimeo\.com\/event/, (r) => r.fulfill({ contentType: "text/html",
    body: "<body style='margin:0;background:#14201F;color:#fff;font:16px sans-serif;display:grid;place-items:center;height:100vh'>Video player</body>" }));
  const t0 = Date.now();
  await run(page);
  const video = page.video();
  await ctx.close();
  await video.saveAs(`${OUT}/${PREFIX}-${name}.webm`);
  rmSync(dir, { recursive: true, force: true });
  console.log(`${OUT}/${PREFIX}-${name}.webm  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
await browser.close();
