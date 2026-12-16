// Dev-only: one short laptop screen recording per flow (same steps as tests/e2e/w2a.spec.ts), against the dev stand-in
// (see scripts/screens-w2a.mjs for the setup).
//   BASE_URL=http://localhost:55601 MOCK_SUPABASE=http://localhost:55600 OUT=/path/videos PREFIX=w2a [CHROME=...] node scripts/videos-w2a.mjs
import { chromium } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.BASE_URL ?? "http://localhost:55601";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55600";
const OUT = process.env.OUT ?? "videos";
const PREFIX = process.env.PREFIX ?? "w2a";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const pause = (p, ms = 700) => p.waitForTimeout(ms);

const FLOWS = {
  team: async (p) => {
    await p.goto("/barn/team"); await pause(p);
    await p.getByLabel("Their email").pressSequentially("sample.helper@example.test", { delay: 25 });
    await p.getByLabel("Role").selectOption("staff"); await pause(p, 400);
    await p.getByRole("button", { name: "Make invite link" }).click(); await p.getByLabel("Invite link").waitFor(); await pause(p, 1200);
    const url = new URL(await p.getByLabel("Invite link").inputValue()).pathname;
    await p.goto(url); await pause(p, 1000);
    await p.getByRole("button", { name: "Join the team" }).click(); await p.getByText("You're on the team.").waitFor(); await pause(p, 1000);
    await p.goto("/barn/team"); await pause(p, 1000);
    await p.getByRole("button", { name: /^Change Sample N/ }).click(); await pause(p, 500);
    const edit = p.locator("form", { has: p.getByRole("button", { name: "Save changes" }) });
    await edit.getByLabel("Role").selectOption("trainer"); await edit.getByRole("button", { name: "Save changes" }).click(); await pause(p, 1200);
  },
  chores: async (p) => {
    await p.goto("/barn/team?tab=chores"); await pause(p);
    await p.getByLabel("Chore", { exact: true }).pressSequentially("Sample evening feed", { delay: 30 });
    await p.getByRole("checkbox", { name: /\(you\)/ }).check(); await pause(p, 400);
    await p.getByRole("button", { name: "Add chore" }).click(); await p.getByText(/^Added "Sample evening feed"/).waitFor(); await pause(p, 1000);
    await p.getByRole("link", { name: "Assigned to me" }).click(); await p.waitForURL(/tab=mine/); await pause(p, 1200);
    await p.getByRole("button", { name: "Mark done: Sample evening feed" }).click(); await pause(p, 1500);
  },
  reminders: async (p) => {
    await p.goto("/reminders"); await pause(p, 900);
    await p.getByLabel("Which date").selectOption({ index: 1 }); await p.getByLabel("Remind me", { exact: true }).selectOption("hour"); await pause(p, 500);
    await p.getByRole("button", { name: "Set reminder" }).click(); await p.getByText("Reminder set.").waitFor(); await pause(p, 900);
    await p.reload(); await pause(p, 900);
    await p.getByRole("button", { name: /^Dismiss:/ }).first().click(); await pause(p, 1500);
  },
  "calendar-link": async (p) => {
    await p.goto("/settings#calendar-link"); await pause(p, 900);
    await p.getByRole("button", { name: "Turn on calendar link" }).click(); await p.getByLabel("Your calendar link", { exact: true }).waitFor(); await pause(p, 900);
    await p.getByText("How to add it to Google Calendar").click(); await pause(p, 1200);
    await p.getByText("How to add it to Apple Calendar").click(); await pause(p, 1200);
    await p.reload(); await pause(p, 900);
    await p.getByRole("button", { name: /^Turn off/ }).first().click(); await p.getByText(/Calendar link turned off/).waitFor(); await pause(p, 1500);
  },
};

// Frames come from the Chrome DevTools screencast and are joined with the system ffmpeg (VP8 webm), so this works even
// where Playwright's own video recorder isn't installed. FFMPEG overrides the ffmpeg path.
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
async function record(ctx, page, run) {
  const dir = mkdtempSync(join(tmpdir(), "videos-w2a-"));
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

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
for (const [name, run] of Object.entries(FLOWS)) {
  if (ONLY && !ONLY.test(name)) continue;
  await fetch(`${MOCK}/__w2a?mode=normal&as=owner`);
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
  console.log(`${rec.error ? "FAIL" : "ok  "} ${out} (${secs}s)`);
}
await browser.close();
