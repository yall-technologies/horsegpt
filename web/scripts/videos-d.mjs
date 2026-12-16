// Dev-only: one short laptop screen recording per riding-tools flow (same steps as tests/e2e/d.spec.ts), against the
// dev stand-ins (see scripts/screens-d.mjs for the setup). Start the app with WEATHER_CACHE_SECONDS=0.
//   BASE_URL=http://localhost:55412 MOCK_SUPABASE=http://localhost:55411 OUT=/path/videos PREFIX=md [CHROME=...] node scripts/videos-d.mjs
import { chromium } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.BASE_URL ?? "http://localhost:55412";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55411";
const OUT = process.env.OUT ?? "videos";
const PREFIX = process.env.PREFIX ?? "md";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const pause = (p, ms = 700) => p.waitForTimeout(ms);

const FLOWS = {
  goals: async (p) => {
    await p.goto("/goals"); await pause(p);
    await p.getByRole("button", { name: "Add a goal" }).click(); await pause(p, 400);
    await p.getByLabel("Goal", { exact: true }).pressSequentially("Ride 5 days a week", { delay: 30 });
    await p.getByLabel("Counting").selectOption("days"); await p.getByLabel("Per").selectOption("week"); await pause(p, 400);
    await p.getByRole("button", { name: "Add goal" }).click(); await pause(p);
    await p.getByRole("button", { name: "Log today" }).click(); await pause(p, 1200);
    await p.getByRole("button", { name: "Edit" }).click(); await pause(p, 400);
    await p.getByLabel("Target").fill("4"); await p.getByRole("button", { name: "Save changes" }).click(); await pause(p, 1200);
    await p.goto("/today"); await pause(p, 1500);
  },
  arena: async (p) => {
    await p.goto("/arena"); await pause(p);
    await p.getByRole("button", { name: /Cloverleaf barrels/ }).click(); await p.waitForURL(/\/arena\/[0-9a-f-]{36}$/); await pause(p);
    const b3 = p.getByRole("button", { name: /^Barrel 3,/ });
    const box = await b3.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down();
    for (let i = 1; i <= 15; i++) { await p.mouse.move(box.x + box.width / 2 + i * 4, box.y + box.height / 2 - i * 6); await p.waitForTimeout(40); }
    await p.mouse.up(); await pause(p);
    await p.getByRole("button", { name: "Cone" }).click(); await pause(p, 400);
    for (let i = 0; i < 6; i++) { await p.keyboard.press("Shift+ArrowDown"); await p.waitForTimeout(80); }
    await pause(p);
    await p.getByRole("button", { name: "Save", exact: true }).click(); await pause(p);
    await p.getByRole("link", { name: "Print" }).click(); await p.waitForURL(/print$/); await pause(p, 1500);
  },
  units: async (p) => {
    await p.goto("/weather"); await pause(p);
    await p.goto("/settings"); await pause(p, 500);
    await p.getByRole("button", { name: "All metric" }).click(); await pause(p, 400);
    await p.getByRole("button", { name: "Save units" }).click(); await p.getByText("Units saved").waitFor(); await pause(p);
    await p.goto("/weather"); await pause(p, 1200);
    await p.goto("/care/11111111-1111-4111-8111-000000000001?tab=vet"); await pause(p, 1500);
  },
  lessons: async (p) => {
    await p.goto("/lesson-horses"); await pause(p);
    await p.getByRole("button", { name: "Add a lesson horse" }).click(); await pause(p, 400);
    await p.getByLabel("Horse", { exact: true }).selectOption({ label: "Dash" });
    await p.getByLabel("Rides a day").fill("1"); await pause(p, 300);
    await p.getByRole("button", { name: "Save limits" }).click(); await pause(p);
    const card = p.getByRole("listitem").filter({ has: p.getByRole("heading", { name: "Dash" }) });
    await card.scrollIntoViewIfNeeded();
    await card.getByRole("button", { name: "Log a lesson" }).click(); await pause(p, 400);
    await p.getByRole("button", { name: "Log it" }).click(); await pause(p);
    await card.getByRole("button", { name: "Log a lesson" }).click(); await pause(p, 600);
    await p.getByRole("button", { name: "Log it" }).click(); await pause(p, 900);
    await p.getByRole("button", { name: "Log anyway" }).click(); await pause(p, 1500);
  },
  weather: async (p) => {
    await p.goto("/settings#barn"); await pause(p, 500);
    await p.getByRole("button", { name: "Remove location" }).click(); await pause(p, 600);
    await p.getByLabel("US ZIP code or town").pressSequentially("76086", { delay: 60 });
    await p.getByRole("button", { name: "Save barn location" }).click(); await p.getByText(/Barn location saved/).waitFor(); await pause(p);
    await fetch(`${MOCK}/__weather?mode=hot`);
    await p.goto("/weather"); await pause(p, 1800);
    await p.goto("/today"); await pause(p, 1500);
  },
  genetics: async (p) => {
    await p.goto("/genetics"); await pause(p);
    const sire = p.getByRole("group", { name: "Sire" }), dam = p.getByRole("group", { name: "Dam" });
    await sire.getByLabel("Start from a color").selectOption("Palomino"); await pause(p, 500);
    await dam.getByLabel("Start from a color").selectOption("Palomino"); await pause(p, 500);
    await p.getByRole("heading", { name: "Foal colors" }).scrollIntoViewIfNeeded(); await pause(p, 1200);
    await sire.getByLabel("Start from a color").selectOption("Bay frame overo");
    await dam.getByLabel("Start from a color").selectOption("Chestnut frame overo");
    await p.getByRole("heading", { name: "Foal colors" }).scrollIntoViewIfNeeded(); await pause(p, 1500);
    await dam.getByLabel("From your horses").selectOption({ label: "Pepper (Palomino)" });
    await p.getByRole("heading", { name: "Foal colors" }).scrollIntoViewIfNeeded(); await pause(p, 1500);
  },
};

// Frames come from the Chrome DevTools screencast and are joined with the system ffmpeg (VP8 webm), so this works even
// where Playwright's own video recorder isn't installed. FFMPEG overrides the ffmpeg path.
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
async function record(ctx, page, run) {
  const dir = mkdtempSync(join(tmpdir(), "videos-d-"));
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
  if (name !== "units" && name !== "weather") await fetch(`${MOCK}/__riding?empty=${name === "goals" || name === "arena" ? 1 : 0}`);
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
