// Dev-only: one short laptop screen recording per group E flow, against the mock (scripts/mock-supabase.mjs).
// The same steps as tests/e2e/e.spec.ts (which runs them against a real test database in CI).
// Frames come from Chrome's screencast and are joined into a .webm with ffmpeg (FFMPEG=/usr/bin/ffmpeg), because
// Playwright's own recordVideo needs a newer ffmpeg build than this machine has.
//   BASE_URL=http://localhost:55452 MOCK_SUPABASE=http://localhost:55451 OUT=/path/videos PREFIX=me node scripts/videos-e.mjs
import { chromium } from "@playwright/test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "videos";
const PREFIX = process.env.PREFIX ?? "me";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const TMP = `/tmp/videos-tmp-${PREFIX}`;
mkdirSync(TMP, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const pause = (p, ms = 700) => p.waitForTimeout(ms);

const FLOWS = {
  "race-picks": async (p) => {
    await p.goto("/racing"); await pause(p, 1200);
    await p.getByRole("link", { name: "Add a race" }).first().click();
    await p.getByLabel("Track").fill("Sample Meadows");
    await p.getByLabel("Race number").fill("4");
    await p.getByLabel("Distance").fill("6 f");
    await p.getByLabel("Horses in the race").fill("1, Sample Dancer, Sample Jockey, Sample Trainer, 5-2\n2, Sample Comet, , , 3/1\n3, Sample Dust, , , 8-1");
    await pause(p);
    await p.getByRole("button", { name: "Save race" }).click();
    await p.getByText("Race saved.").waitFor(); await pause(p);
    await p.getByLabel("Win", { exact: true }).selectOption({ label: "1 Sample Dancer" });
    await p.getByLabel("Exacta: first").selectOption({ label: "1 Sample Dancer" });
    await p.getByLabel("Exacta: second").selectOption({ label: "2 Sample Comet" });
    await p.getByLabel("Why (optional)").fill("Sharp works");
    await p.getByRole("button", { name: "Save my pick" }).click();
    await p.getByText("Your pick is saved.").waitFor(); await pause(p);
    await p.getByLabel("Finish for 1 Sample Dancer").fill("1");
    await p.getByLabel("Finish for 2 Sample Comet").fill("2");
    await p.getByLabel("Finish for 3 Sample Dust").fill("3");
    await p.getByRole("button", { name: "Save results" }).click();
    await p.getByText("15 points").first().waitFor();
    await p.getByText("15 points").first().scrollIntoViewIfNeeded(); await pause(p, 1200);
    await p.goto("/racing?tab=leaders"); await pause(p, 1500);
  },
  stock: async (p) => {
    await p.goto("/stock"); await pause(p, 1200);
    await p.getByRole("link", { name: "Add an animal" }).first().click();
    await p.getByLabel("Tag or ear tag").fill("C21");
    await p.getByLabel("Used for").selectOption("team_roping");
    await p.getByLabel("Sex").selectOption("steer");
    await p.getByLabel("Color", { exact: true }).fill("Brindle");
    await p.getByRole("button", { name: "Add animal" }).click();
    await p.getByRole("heading", { level: 1, name: "Tag C21" }).waitFor(); await pause(p);
    await p.getByLabel("Runs", { exact: true }).fill("9");
    await p.getByRole("button", { name: "Log use" }).click();
    await p.getByText("over its limit of 8").waitFor(); await pause(p, 1200);
    await p.getByRole("link", { name: "Health" }).click();
    await p.getByLabel("Note", { exact: true }).fill("Horn wraps replaced");
    await p.getByRole("button", { name: "Add health note" }).click();
    await p.getByText("Health note saved.").waitFor(); await pause(p);
    await p.getByRole("link", { name: "Details" }).click();
    await p.getByLabel("Status", { exact: true }).selectOption("sold");
    await p.getByRole("button", { name: "Save status" }).click();
    await p.getByText("Status saved.").waitFor(); await pause(p);
    await p.getByRole("button", { name: "Delete this animal" }).click();
    await p.getByText("Deleted.").waitFor(); await pause(p, 1000);
  },
  "featured-ads": async (p) => {
    await p.goto("/featured"); await pause(p, 1200);
    await p.getByLabel("Horse", { exact: true }).selectOption({ label: "Rio" });
    await p.getByLabel("Listing", { exact: true }).selectOption("for_sale");
    await p.getByRole("button", { name: "Save", exact: true }).click();
    await p.getByText("Listed. It shows in the for-sale list now.").waitFor(); await pause(p, 1500);
    await p.getByText("All listings").scrollIntoViewIfNeeded(); await pause(p, 1500);
    await p.getByLabel("Listing", { exact: true }).selectOption("not_for_sale");
    await p.getByRole("button", { name: "Save", exact: true }).click();
    await p.getByText("Taken off the for-sale list.").waitFor(); await pause(p, 1000);
  },
  "business-enquiry": async (p) => {
    await p.goto("/business"); await pause(p, 1200);
    await p.getByLabel("Name of your group or business").fill("Sample Breed Registry");
    await p.getByLabel("You are a").selectOption("breed_registry");
    await p.getByLabel("Registry or pedigree lookup").check();
    await p.getByLabel("Tell us what you need").fill("Members want to look up horses and pedigrees from their phones.");
    await p.getByRole("button", { name: "Send enquiry" }).click();
    await p.getByText("Thanks. We got it").waitFor(); await pause(p);
    await fetch(`${MOCK}/__e_admin?on=1`);
    await p.goto("/admin/business"); await pause(p);
    const row = p.getByRole("listitem").filter({ has: p.getByRole("heading", { name: "Sample Breed Registry" }) });
    await row.getByLabel("Status").selectOption("talking");
    await row.getByRole("button", { name: "Save" }).click();
    await row.getByText("Saved.").waitFor(); await pause(p, 1000);
    await fetch(`${MOCK}/__e_admin?on=0`);
  },
};

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let failed = 0;
for (const [name, run] of Object.entries(FLOWS)) {
  if (ONLY && !ONLY.test(name)) continue;
  await fetch(`${MOCK}/__e?mode=normal`);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: APP, timezoneId: "America/Chicago" });
  await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
  const page = await ctx.newPage();
  const dir = `${TMP}/${name}`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const frames = [];
  const cdp = await ctx.newCDPSession(page);
  cdp.on("Page.screencastFrame", async (f) => {
    const file = `${dir}/f${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 });
  const t0 = Date.now();
  try { await run(page); console.log(`ok   ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch (e) { failed++; console.log(`FAIL ${name}: ${e.message.split("\n")[0]} at ${page.url()}`); await page.screenshot({ path: `/tmp/${PREFIX}-${name}-fail.png` }).catch(() => {}); }
  await page.waitForTimeout(500);
  await cdp.send("Page.stopScreencast").catch(() => {});
  await ctx.close();
  if (frames.length) {
    const end = Date.now() / 1000;
    const list = frames.map((fr, i) => `file '${fr.file}'\nduration ${Math.max(0.04, ((frames[i + 1]?.t ?? end) - fr.t)).toFixed(3)}`).join("\n") + `\nfile '${frames.at(-1).file}'\n`;
    writeFileSync(`${dir}/list.txt`, list);
    execFileSync(process.env.FFMPEG ?? "ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`, "-vf", "fps=25,scale=1440:900:force_original_aspect_ratio=decrease,pad=1440:900:(ow-iw)/2:(oh-ih)/2:white",
      "-c:v", "libvpx", "-b:v", "1500k", "-pix_fmt", "yuv420p", `${OUT}/${PREFIX}-${name}.webm`]);
  }
}
await browser.close();
rmSync(TMP, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
