// Dev-only: phone and laptop screenshots of the signed-in screens, plus an accessibility check (axe) on each.
// Needs the app running against scripts/mock-supabase.mjs (and scripts/mock-services.mjs for chat answers):
//   node scripts/mock-services.mjs & node scripts/mock-supabase.mjs &
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:4011 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock OLLAMA_BASE_URL=http://127.0.0.1:4010/v1 \
//     OLLAMA_API_KEY=test OLLAMA_MODEL=mock REGISTRY_SUPABASE_URL=http://127.0.0.1:4010 REGISTRY_PUBLISHABLE_KEY=test \
//     HORSE_LOOKUP_KEY=test-lookup-key npm run build && npm run start
//   OUT=/path/to/folder PREFIX=r1 CHROME=/usr/bin/google-chrome node scripts/screens.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "r1";
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const chats = await (await fetch(`${MOCK}/rest/v1/rpc/chat_list`, { method: "POST", body: "{}" })).json();
const answered = chats.find((c) => c.title === "Early signs of colic")?.id;

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const SCREENS = [
  { name: "chat-empty", path: "/chat" },
  { name: "chat-answer", path: `/chat/${answered}` },
  { name: "chat-streamed", path: "/chat", run: async (page) => {
      await page.getByLabel("Your question").fill("Tell me about Guns R For Thunder");
      await page.getByRole("button", { name: "Send message" }).click();
      await page.getByRole("link", { name: /Source 1: GUNS R FOR THUNDER/ }).first().waitFor({ timeout: 30_000 });
      await page.waitForURL(/\/chat\/[0-9a-f-]{36}/);
      await page.getByRole("button", { name: "Copy answer" }).last().waitFor();
    } },
  { name: "chat-model-menu", path: `/chat/${answered}`, run: async (page) => {
      await page.getByRole("button", { name: /change model/ }).click();
    } },
  { name: "drawer", path: "/today", only: "phone", run: async (page) => { await page.getByRole("button", { name: "Open menu" }).click(); } },
  { name: "chat-item-menu", path: `/chat/${answered}`, only: "laptop", run: async (page) => {
      await page.getByRole("button", { name: "Options for Feeding a senior gelding" }).click();
    } },
  { name: "sidebar-closed", path: "/today", only: "laptop", run: async (page) => { await page.getByRole("button", { name: "Close sidebar" }).click(); } },
  { name: "drawer-chat-menu", path: `/chat/${answered}`, only: "phone", run: async (page) => {
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.getByRole("button", { name: "Options for Early signs of colic" }).click();
    } },
  { name: "today", path: "/today" },
  { name: "calendar", path: "/calendar" },
  { name: "areas", path: "/areas" },
  { name: "horses", path: "/horses" },
  { name: "profiles", path: "/profiles" },
  { name: "account", path: "/account" },
  { name: "sign-in", path: "/sign-in", signedOut: true },
  { name: "join", path: "/join/sampleInviteCode", signedOut: true },
  { name: "join-invalid", path: "/join/notARealCode1234", signedOut: true },
  { name: "home", path: "/", signedOut: true },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (s.only && s.only !== size) continue;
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
