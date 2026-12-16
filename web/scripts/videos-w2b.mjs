// Dev-only: one short laptop screen recording per barn care flow (same steps as tests/e2e/w2b.spec.ts), against the dev
// stand-ins (see scripts/screens-w2b.mjs for the setup). Start the app with WEATHER_CACHE_SECONDS=0.
//   BASE_URL=http://localhost:55702 MOCK_SUPABASE=http://localhost:55701 OUT=/path/videos PREFIX=w2b [CHROME=...] node scripts/videos-w2b.mjs
import { chromium } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.BASE_URL ?? "http://localhost:55702";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55701";
const OUT = process.env.OUT ?? "videos";
const PREFIX = process.env.PREFIX ?? "w2b";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const pause = (p, ms = 700) => p.waitForTimeout(ms);
const type = (loc, text) => loc.pressSequentially(text, { delay: 35 });

const FLOWS = {
  rounds: async (p) => {
    await p.goto("/barn/checklists"); await pause(p);
    await p.getByRole("button", { name: "Make a checklist" }).first().click(); await pause(p, 400);
    const dlg = p.getByRole("dialog");
    await type(dlg.getByLabel("Name"), "Barn close-up");
    await dlg.getByLabel("Things to check, one per line").fill("Water\nFeed\nLock the gate"); await pause(p, 500);
    await dlg.getByRole("button", { name: "Save checklist" }).click(); await pause(p);
    const card = p.getByRole("listitem", { name: "Barn close-up" });
    for (const i of ["Water", "Feed", "Lock the gate"]) { await card.getByRole("checkbox", { name: i }).click(); await pause(p, 700); }
    await p.goto("/today"); await pause(p, 1800);
  },
  feeding: async (p) => {
    await p.goto("/barn/feed"); await pause(p, 1200);
    for (const n of [/^Rio, Morning/, /^Pepper, Morning/]) { await p.getByRole("checkbox", { name: n }).click(); await pause(p, 800); }
    await p.getByRole("checkbox", { name: /^Rio, Evening/ }).scrollIntoViewIfNeeded(); await p.getByRole("checkbox", { name: /^Rio, Evening/ }).click(); await pause(p, 1000);
    await p.getByRole("link", { name: "Feed plans" }).click(); await pause(p, 1500);
  },
  places: async (p) => {
    await p.goto("/barn/places"); await pause(p, 1000);
    await p.getByRole("button", { name: "Add a stall or pasture" }).first().click(); await pause(p, 400);
    const dlg = p.getByRole("dialog");
    await type(dlg.getByLabel("Name"), "South pasture"); await dlg.getByLabel("Kind").selectOption("pasture"); await pause(p, 400);
    await dlg.getByRole("button", { name: "Add place" }).click(); await pause(p, 900);
    await p.getByRole("button", { name: "Move Tuff", exact: true }).click(); await pause(p, 500);
    await dlg.getByLabel("Move to").selectOption({ label: "South pasture (Pasture)" }); await pause(p, 500);
    await dlg.getByRole("button", { name: "Move horse" }).click(); await pause(p, 1200);
    await p.getByRole("button", { name: "History for Tuff" }).click(); await pause(p, 1800);
  },
  stock: async (p) => {
    await p.goto("/barn/stock"); await pause(p, 1200);
    await p.getByRole("button", { name: "Add stock" }).first().click(); await pause(p, 400);
    const dlg = p.getByRole("dialog");
    await type(dlg.getByLabel("Name"), "Alfalfa cubes"); await dlg.getByLabel("Counted in").fill("bags");
    await dlg.getByLabel("On hand").fill("3"); await dlg.getByLabel("Use per day").fill("1"); await pause(p, 500);
    await dlg.getByRole("button", { name: "Add stock" }).click(); await pause(p, 1800);
  },
  tack: async (p) => {
    await p.goto("/barn/tack"); await pause(p, 1000);
    await p.getByRole("button", { name: "Add tack" }).first().click(); await pause(p, 400);
    const dlg = p.getByRole("dialog");
    await type(dlg.getByLabel("Name"), "English bridle"); await dlg.getByLabel("Kind").selectOption("bridle");
    await dlg.getByLabel("Fits horse").selectOption({ label: "Rio" });
    await type(dlg.getByLabel("Fit note (optional)"), "Cob size, wide noseband."); await pause(p, 500);
    await dlg.getByRole("button", { name: "Add tack" }).click(); await pause(p, 1800);
  },
  ration: async (p) => {
    await p.goto("/tools/ration"); await pause(p, 800);
    await type(p.getByLabel(/Body weight/), "1100"); await pause(p, 600);
    await p.getByLabel("How hard does the horse work?").selectOption("moderate"); await pause(p, 1000);
    await p.getByLabel("Hot weather (more water)").check(); await pause(p, 1200);
    await p.getByLabel("Horse", { exact: true }).selectOption({ label: "Lacey" }); await pause(p, 400);
    await p.getByRole("button", { name: "Save as feed plan" }).click(); await pause(p, 1800);
  },
  blanket: async (p) => {
    await p.goto("/weather"); await pause(p, 1000);
    const panel = p.getByRole("region", { name: "Blanket advice" });
    await panel.scrollIntoViewIfNeeded(); await pause(p, 800);
    await panel.getByLabel("Clipped?").selectOption("full"); await pause(p, 1200);
    await panel.getByLabel("Body condition").selectOption("thin"); await pause(p, 1200);
    await panel.getByLabel("Age").selectOption("senior"); await pause(p, 1500);
  },
};

// Frames come from the Chrome DevTools screencast and are joined with the system ffmpeg (VP8 webm), so this works even
// where Playwright's own video recorder isn't installed. FFMPEG overrides the ffmpeg path.
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
async function record(ctx, page, run) {
  const dir = mkdtempSync(join(tmpdir(), "videos-w2b-"));
  const frames = [];
  const cdp = await ctx.newCDPSession(page);
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const file = join(dir, `f${String(frames.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp ?? Date.now() / 1000 });
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, maxWidth: 1280, maxHeight: 800, everyNthFrame: 1 });
  let error = null;
  try { await run(page); } catch (e) { error = e; }
  await page.waitForTimeout(300);
  await cdp.send("Page.stopScreencast").catch(() => {});
  return { dir, frames, error, end: Date.now() / 1000 };
}
function assemble({ dir, frames, end }, out) {
  if (!frames.length) throw new Error("no frames captured");
  const lines = [];
  frames.forEach((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t : Math.max(end, f.t + 0.5);
    lines.push(`file '${f.file}'`, `duration ${Math.min(3, Math.max(0.02, next - f.t)).toFixed(3)}`);
  });
  lines.push(`file '${frames.at(-1).file}'`);
  writeFileSync(join(dir, "list.txt"), lines.join("\n"));
  execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"),
    "-vf", "scale=1280:800:force_original_aspect_ratio=decrease,pad=1280:800:(ow-iw)/2:(oh-ih)/2:white,fps=25",
    "-t", "29", "-c:v", "libvpx", "-b:v", "1500k", "-an", out]);
  rmSync(dir, { recursive: true, force: true });
}

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const [name, run] of Object.entries(FLOWS)) {
  if (ONLY && !ONLY.test(name)) continue;
  await fetch(`${MOCK}/__care?mode=normal`);
  await fetch(`${MOCK}/__w2b?missing=0`);
  await fetch(`${MOCK}/__weather?mode=normal`);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL: APP, timezoneId: "America/Chicago" });
  await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
  const page = await ctx.newPage();
  const t0 = Date.now();
  const rec = await record(ctx, page, run);
  if (rec.error) console.log(`FAIL ${name}: ${rec.error.message.split("\n")[0]}`);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  await ctx.close();
  const out = `${OUT}/${PREFIX}-${name}.webm`;
  assemble(rec, out);
  console.log(`${out} (${secs} s, ${rec.frames.length} frames)`);
}
await fetch(`${MOCK}/__care?mode=normal`);
await fetch(`${MOCK}/__weather?mode=normal`);
await browser.close();
