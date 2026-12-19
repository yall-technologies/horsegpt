// Dev-only: phone and laptop screenshots + axe for the stallion directory and incentive screens (wave 4).
// Sample data: scripts/mock-wave4/stallions.mjs (app side on mock-supabase, registry side on mock-services).
//   OUT=/mnt/project-files/wave4/screens PREFIX=w4-stallions BASE_URL=http://localhost:3600 MOCK_SUPABASE=http://localhost:4011 \
//   MOCK_REGISTRY=http://localhost:4010 node scripts/screens-w4-stallions.mjs [name-filter]
// Also makes two short phone screen recordings of the flows (find a stallion; check + nominate) as .mp4 in OUT (needs ffmpeg).
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const APP = process.env.BASE_URL ?? "http://localhost:3600";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const REG = process.env.MOCK_REGISTRY ?? "http://localhost:4010";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w4-stallions";
const ONLY = process.argv[2];
mkdirSync(OUT, { recursive: true });

const PEPPER = "11111111-1111-4111-8111-000000000003";

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
// The stand-ins may be restarted by other jobs while this runs: wait for them to come back.
async function call(url, init) {
  for (let i = 0; ; i++) {
    try { return await fetch(url, init); } catch (e) { if (i > 20) throw e; await new Promise((r) => setTimeout(r, 1000)); }
  }
}
async function mode(m = "normal", side = "both") {
  if (side !== "registry") await call(`${MOCK}/__w4stallions?mode=${m}&reset=1`);
  if (side !== "app") await call(`${REG}/rest/v1/rpc/__w4stallions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: m }) });
}
const cookie = await (await call(`${MOCK}/__cookie`)).json();
const scrollTo = (page, selector) => page.locator(selector).first().evaluate((el) => {
  let box = el.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  else el.scrollIntoView();
});

const SCREENS = [
  { name: "directory", path: "/stallions" },
  { name: "directory-program", path: "/stallions?program=Royal+Crown&year=2025" },
  { name: "directory-method", path: "/stallions?method=cooled&state=TX" },
  { name: "directory-page2", path: "/stallions?page=2" },
  { name: "directory-none", path: "/stallions?q=ZZZNOBODY" },
  { name: "directory-error", path: "/stallions", mode: "fail" },
  { name: "directory-missing", path: "/stallions", mode: "missing" },
  { name: "stallion", path: "/stallions/SAMPLE%20LONE%20CREEK" },
  { name: "stallion-sales", path: "/stallions/SAMPLE%20LONE%20CREEK", run: (p) => scrollTo(p, "#sale-h") },
  { name: "stallion-infoal", path: "/stallions/SAMPLE%20LONE%20CREEK", run: (p) => scrollTo(p, "#foal-h") },
  { name: "stallion-member", path: "/stallions/SAMPLE%20HIGH%20GROVE" },
  { name: "stallion-unknown", path: "/stallions/NOT%20A%20REAL%20STALLION" },
  { name: "stallion-error", path: "/stallions/SAMPLE%20LONE%20CREEK", mode: "fail" },
  { name: "incentives", path: "/incentives" },
  { name: "incentives-missing", path: "/incentives", mode: "missing" },
  { name: "incentives-error", path: "/incentives", mode: "fail" },
  { name: "program", path: "/incentives/royal-crown" },
  { name: "program-stallions", path: "/incentives/royal-crown", run: (p) => scrollTo(p, "#sta-h") },
  { name: "program-unknown", path: "/incentives/not-a-program" },
  { name: "check", path: "/incentives/check" },
  { name: "check-mine", path: `/incentives/check?horse=${PEPPER}` },
  { name: "check-typed", path: "/incentives/check?name=Sample+Filly&sire=SAMPLE+HIGH+DRIFTER&year=2025", run: (p) => scrollTo(p, "#res-h") },
  { name: "check-nominate", path: `/incentives/check?horse=${PEPPER}`, run: async (p) => {
      const card = p.locator("li", { has: p.getByRole("heading", { name: "Future Fortunes" }) });
      await card.getByText("Save a nomination record").click();
      await card.getByLabel("Paid").selectOption("paid");
      await scrollTo(p, "#res-h ~ ul > li:nth-child(2)");
    } },
  { name: "check-saved", path: `/incentives/check?horse=${PEPPER}`, run: async (p) => {
      const card = p.locator("li", { has: p.getByRole("heading", { name: /WPRA Pro Elite/ }) });
      await card.getByText("Save a nomination record").click();
      await card.getByRole("button", { name: "Save nomination" }).click();
      await card.getByRole("status").filter({ hasText: "saved" }).waitFor();
      await scrollTo(p, "#noms-h");
    } },
  { name: "check-error", path: "/incentives/check?name=Pepper&sire=SAMPLE+LONE+CREEK&year=2024", mode: "fail", side: "registry" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !s.name.includes(ONLY)) continue;
    await mode("normal");
    if (s.mode) await mode(s.mode, s.side);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    try {
      await page.goto(s.path, { waitUntil: "networkidle" });
      await page.waitForLoadState("networkidle");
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
await mode("normal");

// Short screen recordings of the two flows on a phone: a frame after each step, joined into an .mp4 with ffmpeg.
async function record(name, steps) {
  if (ONLY && !name.includes(ONLY)) return;
  const dir = mkdtempSync(join(tmpdir(), "w4-rec-"));
  const ctx = await browser.newContext({ ...SIZES.phone, baseURL: APP });
  await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
  const page = await ctx.newPage();
  let n = 0;
  const snap = async () => { await page.waitForTimeout(300); await page.screenshot({ path: join(dir, `f-${String(n++).padStart(3, "0")}.png`) }); };
  try { await steps(page, snap); } catch (e) { bad += 1; console.log(`FAIL recording ${name}: ${e.message.split("\n")[0]}`); }
  await ctx.close();
  const out = `${OUT}/${PREFIX}-${name}.mp4`;
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "0.8", "-i", join(dir, "f-%03d.png"), "-vf", "scale=780:-2,format=yuv420p", "-r", "24", out]);
  rmSync(dir, { recursive: true, force: true });
  console.log(r.status === 0 ? `ok   ${out} (${n} steps)` : `FAIL recording ${name}: ffmpeg ${String(r.stderr).slice(0, 200)}`);
}
await record("flow-find-stallion", async (p, snap) => {
  await p.goto("/stallions", { waitUntil: "networkidle" }); await snap();
  await p.getByLabel("Stallion name").fill("famous"); await snap();
  await p.getByRole("button", { name: "Find" }).click(); await p.waitForURL(/q=famous/); await snap();
  await p.getByRole("link", { name: /^SAMPLE LONE CREEK/ }).click(); await p.getByRole("heading", { level: 1, name: "SAMPLE LONE CREEK" }).waitFor(); await snap();
  await scrollTo(p, "#prog-h"); await snap();
  await scrollTo(p, "#sale-h"); await snap();
  await scrollTo(p, "#foal-h"); await snap();
  await scrollTo(p, "h1"); await snap();
  await p.getByRole("link", { name: "Request a breeding" }).filter({ visible: true }).click(); await p.waitForURL(/\/breeding\/new/); await snap();
});
await record("flow-check-nominate", async (p, snap) => {
  await p.goto("/incentives", { waitUntil: "networkidle" }); await snap();
  await p.getByRole("link", { name: /^Royal Crown/ }).click(); await p.getByRole("heading", { level: 1, name: "Royal Crown" }).waitFor(); await snap();
  await p.getByRole("link", { name: "Check a horse" }).filter({ visible: true }).click(); await p.waitForURL(/\/incentives\/check/); await snap();
  await p.getByLabel("One of my horses").selectOption(PEPPER); await snap();
  await p.getByRole("button", { name: "Check eligibility" }).click(); await p.getByRole("heading", { level: 3, name: "Royal Crown" }).waitFor();
  await scrollTo(p, "#res-h"); await snap();
  const card = p.locator("li", { has: p.getByRole("heading", { name: "Select Stallion Stakes" }) });
  await card.getByText("Save a nomination record").click(); await card.scrollIntoViewIfNeeded(); await snap();
  await card.getByRole("button", { name: "Save nomination" }).click();
  await card.getByRole("status").filter({ hasText: "saved" }).waitFor(); await snap();
  await scrollTo(p, "#noms-h"); await snap();
});
await browser.close();
process.exit(bad ? 1 : 0);
