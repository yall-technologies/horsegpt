// Dev-only, wave R2 screens (scripts/screens.mjs has the wave R1 screens): phone and laptop screenshots, plus an accessibility check (axe) on each.
// Needs the app running against scripts/mock-supabase.mjs (and scripts/mock-services.mjs for chat answers):
//   node scripts/mock-services.mjs & node scripts/mock-supabase.mjs &
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:4011 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock OLLAMA_BASE_URL=http://127.0.0.1:4010/v1 \
//     OLLAMA_API_KEY=test OLLAMA_MODEL=mock REGISTRY_SUPABASE_URL=http://127.0.0.1:4010 REGISTRY_PUBLISHABLE_KEY=test \
//     HORSE_LOOKUP_KEY=test-lookup-key npm run build && npm run start
//   OUT=/path/to/folder CHROME=/usr/bin/google-chrome node scripts/screens-r2.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "r2";
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();

const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

// Wave R2 screens: horses, profiles, invite sign-up, profile setup, invite page, plans.
const ACRES = "/horses/5447175?name=ACRES%20OF%20DOCSANNA";
async function chatStart(page) {
  await page.getByRole("button", { name: "I'm signing up for myself" }).click();
  await page.getByRole("button", { name: "It has its own name" }).click();
  await page.getByLabel("Or type your answer").fill("Cedar Draw Performance Horses");
  await page.getByRole("button", { name: "Send answer" }).click();
  await page.getByRole("button", { name: "My own name" }).click();
  await page.getByRole("button", { name: "NBHA" }).click();
}
const SCREENS = [
  { name: "horses", path: "/horses" },
  { name: "horses-search", path: "/horses?q=acres" },
  { name: "horses-none", path: "/horses?q=zzzz" },
  { name: "horse", path: ACRES },
  { name: "horse-people", path: `${ACRES}&tab=people` },
  { name: "horse-health", path: `${ACRES}&tab=health` },
  { name: "horse-member", path: "/horses/a-20000000-0000-4000-8000-000000000006" },
  { name: "horse-add-person", path: "/horses/5447175/people/new?name=ACRES%20OF%20DOCSANNA" },
  { name: "farm", path: "/profiles/cedar-draw-performance-horses" },
  { name: "farm-follow", path: "/profiles/cedar-draw-performance-horses", run: async (page) => {
      await page.getByRole("button", { name: "Follow farm" }).click();
      await page.getByText("Following opens soon").waitFor();
    } },
  { name: "profiles", path: "/profiles" },
  { name: "join", path: "/join/sampleInviteCode", signedOut: true },
  { name: "join-invalid", path: "/join/notARealCode1234", signedOut: true },
  { name: "setup", path: "/setup" },
  { name: "setup-chat", path: "/setup/chat?events=Barrels|Poles", run: chatStart },
  { name: "setup-done", path: "/setup/chat?events=Barrels|Poles", run: async (page) => {
      await chatStart(page);
      await page.getByRole("button", { name: "WPRA" }).click();
      await page.getByRole("button", { name: /^Next/ }).click();
      await page.getByRole("button", { name: "3D" }).click();
      await page.getByRole("button", { name: "Breed my mares" }).click();
      await page.getByRole("button", { name: "Mine: add one now" }).click();
      await page.getByLabel("Or type your answer").fill("Rio");
      await page.getByRole("button", { name: "Send answer" }).click();
      await page.getByRole("button", { name: "Barn name" }).click();
      await page.getByRole("button", { name: /Finish later/ }).filter({ visible: true }).first().click();
      await page.getByRole("heading", { name: "Here’s your profile" }).waitFor();
    } },
  { name: "invite", path: "/invite" },
  { name: "plans", path: "/plans" },
  { name: "plans-chosen", path: "/plans", run: async (page) => {
      await page.getByRole("button", { name: "Choose Plus" }).filter({ visible: true }).first().click();
      await page.getByRole("status").filter({ hasText: "Plans open soon" }).waitFor();
    } },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (s.only && s.only !== size) continue;
    if (ONLY && !ONLY.test(s.name)) continue;
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    if (!s.signedOut) await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page);
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    await page.screenshot({ path: file, type: "jpeg", quality: 82 });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
