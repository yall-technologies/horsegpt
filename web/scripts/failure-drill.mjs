// The failure drill: breaks a TEST COPY of HorseGPT on purpose and writes down what members would see.
// Needs the test copy's database stand-in (scripts/local-stack.mjs) and the built app pointed at the drill's address:
//   DRILL_DB=http://127.0.0.1:54321 DRILL_PORT=54329 BASE_URL=http://localhost:3000 node scripts/failure-drill.mjs
//   with the app built and started with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329
// Exits 1 when a member would be signed out, see a raw error, a blank page, or wait longer than the limit.
import { chromium, devices } from "@playwright/test";
import { faultProxy } from "./failure-drill/fault-proxy.mjs";
import { askWhileBroken } from "./failure-drill/ask.mjs";
import { saveWhileBroken } from "./failure-drill/save.mjs";
import { openScreen } from "./failure-drill/steps.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SLOW_MS = 1000; // a full second added to every single database call
const LIMIT_MS = 20_000; // nobody waits longer than this for a screen
const SCREENS = (process.env.DRILL_SCREENS ?? "/chat,/horses,/today,/feed,/market,/messages,/calendar,/settings").split(",");
const BAD = new Set(["signed-out", "raw-error", "blank", "never-opened", "never-answered", "never-told", "words-lost", "never-saved"]);

const db = await faultProxy({ port: Number(process.env.DRILL_PORT ?? 54329), target: process.env.DRILL_DB ?? "http://127.0.0.1:54321", slowMs: SLOW_MS });
if (process.argv.includes("--proxy-only")) await new Promise(() => undefined);

const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE_PATH });
const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined });
const page = await ctx.newPage();
await page.goto(`${BASE}/sign-in?next=%2Fchat&method=email`);
await page.getByLabel("Email").fill(process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test");
await page.getByLabel("Password").fill(process.env.E2E_MEMBER_PASSWORD ?? "");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/\/chat/, { timeout: LIMIT_MS }).catch(async (e) => { console.error(await openScreen(page, page.url(), LIMIT_MS)); throw e; });

const results = [];
const note = (fault, screen, r) => {
  const bad = BAD.has(r.sees) || r.ms > LIMIT_MS;
  results.push({ fault, screen, bad, ...r });
  console.log(`${bad ? "BAD " : "ok  "} ${fault.padEnd(12)} ${screen.padEnd(12)} ${r.sees.padEnd(12)} ${String(r.ms).padStart(6)} ms  ${r.text ?? ""}`);
};
for (const screen of SCREENS) note("ok", screen, await openScreen(page, BASE + screen, LIMIT_MS));
const KINDS = process.env.DRILL_KINDS?.split(",") ?? ["down", "errors", "slow", "stuck"];
const DATA_ONLY = /^\/rest\/v1\//; // the sign-in service still answers, the database behind it doesn't
for (const fault of KINDS) {
  for (const screen of SCREENS) {
    db.set(fault);
    note(fault, screen, await openScreen(page, BASE + screen, LIMIT_MS + SLOW_MS));
    db.set("ok");
  }
  note(`after ${fault}`, "/chat", await openScreen(page, `${BASE}/chat`, LIMIT_MS));
}
for (const fault of ["errors", "stuck"]) {
  db.set(fault, DATA_ONLY);
  note(`data ${fault}`, SCREENS[0], await openScreen(page, BASE + SCREENS[0], LIMIT_MS));
  db.set("ok");
}
if (process.env.DRILL_POST) await saveWhileBroken({ page, url: `${BASE}/feed/${process.env.DRILL_POST}`, db, only: DATA_ONLY, note, waitMs: LIMIT_MS });
if (process.env.DRILL_AI) await askWhileBroken({ page, base: BASE, note, slowMs: SLOW_MS, kinds: KINDS });

// The part that opens saved pages with no signal only runs in a built app, and the AI part only in `next dev`.
if (!process.env.DRILL_AI) {
  await ctx.setOffline(true);
  for (const screen of SCREENS) note("no signal", screen, await openScreen(page, BASE + screen, LIMIT_MS));
  await ctx.setOffline(false);
  note("signal back", "/chat", await openScreen(page, `${BASE}/chat`, LIMIT_MS));
}

await browser.close();
db.close();
const bad = results.filter((r) => r.bad);
console.log(`\n${results.length} steps, ${bad.length} bad`);
process.exit(bad.length ? 1 : 0);
