// Dev-only: one short laptop recording per wave 2 group c flow (same steps as tests/e2e/w2c.spec.ts), made by taking a
// screenshot after each step and joining them with ffmpeg (Playwright's own video wouldn't record in this sandbox).
//   BASE_URL=http://localhost:55801 MOCK_SUPABASE=http://localhost:55800 OUT=/path/videos [CHROME=...] node scripts/videos-w2c.mjs
import { chromium } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.BASE_URL ?? "http://localhost:55801";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55800";
const OUT = process.env.OUT ?? "videos";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const PEPPER = "/care/11111111-1111-4111-8111-000000000003";
let snapDir, n;
const snap = async (p, ms = 350) => { await p.waitForTimeout(ms); await p.screenshot({ path: join(snapDir, `f${String(n++).padStart(3, "0")}.png`) }); };
const dlg = (p) => p.getByRole("dialog");

const FLOWS = {
  vitals: { mode: "empty", run: async (p) => {
    await p.goto(`${PEPPER}#vitals`); await snap(p);
    for (const [t, pu, w] of [["100.2", "34", "1100"], ["103.4", "62", "1112"]]) {
      await p.getByRole("button", { name: "Log vitals or weight" }).first().click(); await snap(p);
      await dlg(p).getByLabel("Temperature", { exact: true }).fill(t); await dlg(p).getByLabel("Pulse", { exact: true }).fill(pu); await dlg(p).getByLabel("Weight", { exact: true }).fill(w); await snap(p);
      await dlg(p).getByRole("button", { name: "Save reading" }).click(); await dlg(p).getByText(/^Saved for/).waitFor(); await snap(p, 700);
      await p.keyboard.press("Escape");
    }
    await p.getByRole("img", { name: /^Temperature:/ }).scrollIntoViewIfNeeded(); await snap(p, 600);
  } },
  medicine: { mode: "empty", run: async (p) => {
    await p.goto(`${PEPPER}#medications`); await snap(p);
    await p.getByRole("button", { name: "Start a medicine plan" }).first().click();
    await dlg(p).getByLabel("Medicine").fill("Sample Bute paste"); await dlg(p).getByLabel("Number of doses").fill("3"); await dlg(p).getByLabel("Hours apart").fill("12"); await snap(p);
    await dlg(p).getByRole("button", { name: "Start plan" }).click(); await dlg(p).getByText(/^Started:/).waitFor(); await snap(p, 700); await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Given: dose 1 of Sample Bute paste" }).scrollIntoViewIfNeeded(); await snap(p);
    await p.getByRole("button", { name: "Given: dose 1 of Sample Bute paste" }).click(); await p.getByText("1 of 3 given").waitFor(); await snap(p, 800);
  } },
  laminitis: { mode: "empty", run: async (p) => {
    await p.goto("/health/laminitis"); await snap(p);
    await p.getByLabel("Cresty neck or fat pads").check(); await p.getByLabel("Overweight (body score 7 or more of 9)").check(); await snap(p, 600);
    await p.getByLabel("Strong, pounding pulse").check(); await snap(p, 800);
  } },
  "first-aid": { mode: "empty", run: async (p) => {
    await p.goto("/health"); await snap(p); await p.getByRole("link", { name: /Open first aid/ }).click(); await snap(p, 600);
    await p.getByRole("link", { name: "Read: Colic signs" }).click(); await snap(p, 700);
    await p.getByRole("heading", { name: "What to do" }).scrollIntoViewIfNeeded(); await snap(p, 700);
  } },
  alerts: { mode: "normal", admin: 1, run: async (p) => {
    await p.goto("/health/alerts"); await snap(p, 700);
    await p.getByLabel("State", { exact: true }).first().selectOption("OK"); await p.getByRole("button", { name: "Show alerts" }).click(); await snap(p, 700);
    const f = p.getByRole("form", { name: "Add an outbreak alert" }); await f.scrollIntoViewIfNeeded();
    await f.getByLabel("Disease").fill("Equine influenza"); await f.getByLabel("Headline").fill("Flu cases at a test arena (sample)"); await f.getByLabel("Reported by").fill("Sample State Veterinarian");
    await f.getByLabel("Link to the report").fill("https://example.test/alerts/flu-demo"); await snap(p);
    await f.getByRole("button", { name: "Add alert" }).click(); await p.getByText(/^Added:/).waitFor(); await snap(p, 800);
  } },
  money: { mode: "empty", run: async (p) => {
    await p.goto("/money"); await snap(p);
    await p.getByRole("button", { name: "Add an expense" }).first().click();
    const d = dlg(p); await d.getByLabel("Amount ($)").fill("120.50"); await d.getByLabel("Category").selectOption("vet"); await d.getByLabel("Paid to").fill("Sample Vet Clinic");
    await d.getByLabel("Sample Pepper").check(); await d.getByLabel("Sample Tuff").check(); await snap(p, 600);
    await d.getByRole("button", { name: "Save expense" }).click(); await d.getByText(/^Saved \$120/).waitFor(); await snap(p, 800); await p.keyboard.press("Escape");
    await snap(p, 800);
    await p.getByRole("link", { name: "Download for QuickBooks" }).scrollIntoViewIfNeeded(); await snap(p, 800);
  } },
  report: { mode: "normal", run: async (p) => {
    await p.goto(PEPPER); await p.getByRole("link", { name: "Printable report" }).scrollIntoViewIfNeeded(); await snap(p, 600);
    await p.getByRole("link", { name: "Printable report" }).click(); await p.getByRole("table").waitFor(); await snap(p, 900);
  } },
};

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const [name, f] of Object.entries(FLOWS)) {
  if (ONLY && !ONLY.test(name)) continue;
  await fetch(`${MOCK}/__w2c?mode=${f.mode}&admin=${f.admin ?? 0}`);
  snapDir = mkdtempSync(join(tmpdir(), "w2c-")); n = 0;
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, baseURL: APP, timezoneId: "America/Chicago" });
  await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
  const p = await ctx.newPage();
  await p.waitForTimeout(100);
  try { await f.run(p); } catch (e) { console.log(`FAIL ${name}: ${e.message.split("\n")[0]}`); }
  await ctx.close();
  const out = join(OUT, `w2c-${name}.webm`);
  // The ffmpeg we have (Playwright's) only reads JPEG frames from a pipe, so Python (Pillow) feeds it: 1 frame a second, VP8.
  execFileSync("python3", ["-I", "-c", `
import sys, glob, io, subprocess
from PIL import Image
d, out = sys.argv[1], sys.argv[2]
p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "1", "-c:v", "mjpeg", "-i", "pipe:0", "-c:v", "libvpx", "-b:v", "1M", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
for f in sorted(glob.glob(d + "/f*.png")):
    b = io.BytesIO(); Image.open(f).convert("RGB").save(b, "JPEG", quality=90); p.stdin.write(b.getvalue())
p.stdin.close(); sys.exit(p.wait())
`, snapDir, out]);
  console.log(`${out} (${n} frames)`);
  rmSync(snapDir, { recursive: true, force: true });
}
await browser.close();
await fetch(`${MOCK}/__w2c?mode=normal`);
